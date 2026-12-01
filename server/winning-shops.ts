import type { Draw, WinningShop, WinningShops } from "../shared/domain.js";
import type { Store } from "./db.js";
import type { Sources } from "./sources.js";

type Snapshot = Partial<Record<1 | 2, WinningShop[]>>;
interface CacheRow {
  payload: string;
  checked_at: number;
  retry_at: number;
  failed: number;
}
const ranks = [1, 2] as const;
const games = (shops: WinningShop[]) =>
  shops.reduce((sum, shop) => sum + shop.games, 0);
function expectedGames(draw: Draw, rank: 1 | 2) {
  const count = draw.ranks.find((r) => r.rank === rank)?.numWinners ?? null;
  return count === 0 && draw.status !== "complete" ? null : count;
}

export class WinningShopService {
  private pending = new Map<number, Promise<WinningShops>>();
  constructor(
    private store: Store,
    private sources: Sources,
    private now: () => Date,
  ) {}
  get(draw: Draw): Promise<WinningShops> {
    const active = this.pending.get(draw.drawNo);
    if (active) return active;
    const task = this.load(draw).finally(() =>
      this.pending.delete(draw.drawNo),
    );
    this.pending.set(draw.drawNo, task);
    return task;
  }
  private async load(draw: Draw): Promise<WinningShops> {
    const cached = this.store.sql
      .prepare("SELECT * FROM winning_shops WHERE draw_no=?")
      .get(draw.drawNo) as CacheRow | undefined;
    const snapshot: Snapshot = cached ? JSON.parse(cached.payload) : {};
    const rankViews = () =>
      ranks.map((rank) => {
        const expected = expectedGames(draw, rank);
        const shops = snapshot[rank] ?? [];
        return {
          rank,
          expected,
          complete: !!snapshot[rank] && games(shops) === expected,
          shops,
        };
      });
    const now = this.now().getTime();
    let failed = !!cached?.failed;
    let checkedAt = cached?.checked_at ?? 0;
    if (
      !rankViews().every((r) => r.complete) &&
      now >= (cached?.retry_at ?? 0)
    ) {
      try {
        const response = await this.sources.winningShops(draw.drawNo);
        for (const rank of ranks) {
          if (expectedGames(draw, rank) === games(response[rank]))
            snapshot[rank] = response[rank];
        }
        failed = false;
      } catch {
        failed = true;
      }
      checkedAt = now;
      const recent =
        now - Date.parse(draw.drawDate + "T20:45:00+09:00") < 2 * 86400000;
      const retryAt = rankViews().every((r) => r.complete)
        ? 0
        : now + (recent ? 12 * 60000 : 86400000);
      this.store.sql
        .prepare(
          `INSERT INTO winning_shops (draw_no,payload,checked_at,retry_at,failed) VALUES(?,?,?,?,?)
        ON CONFLICT(draw_no) DO UPDATE SET payload=excluded.payload,checked_at=excluded.checked_at,retry_at=excluded.retry_at,failed=excluded.failed`,
        )
        .run(
          draw.drawNo,
          JSON.stringify(snapshot),
          now,
          retryAt,
          Number(failed),
        );
    }
    return { ranks: rankViews(), checkedAt, failed };
  }
  async refreshRecent() {
    const latest = this.store.sql
      .prepare("SELECT MAX(draw_no) AS round FROM draws")
      .get() as { round: number | null };
    if (!latest.round) return;
    const due = this.store.sql
      .prepare(
        `SELECT draw_no FROM winning_shops WHERE draw_no>=? AND retry_at>0 AND retry_at<=? ORDER BY draw_no DESC`,
      )
      .all(latest.round - 8, this.now().getTime()) as { draw_no: number }[];
    for (const round of new Set([
      latest.round,
      latest.round - 1,
      ...due.map((r) => r.draw_no),
    ])) {
      const draw = this.store.draw(round);
      if (draw) await this.get(draw);
    }
  }
}
