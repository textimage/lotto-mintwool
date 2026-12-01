import { createHash } from "node:crypto";
import { z } from "zod";
import { Store } from "./db.js";
import {
  drawDateFor,
  evaluateGame,
  parseLottoQr,
  validateNumbers,
  type PurchaseTicket,
  type TicketView,
  type Draw,
  type GameResult,
  type PurchaseRoundGroup,
  type GroupedPurchases,
  type RoundSummary,
} from "../shared/domain.js";

export const numbersSchema = z
  .array(z.number().int().min(1).max(45))
  .length(6)
  .transform(validateNumbers);
export const gameSchema = z.object({
  numbers: numbersSchema,
  quantity: z.number().int().min(1).max(1000).default(1),
});
export const ticketSchema = z.object({
  drawNo: z.number().int().min(1).max(10000),
  drawDate: z.string(),
  memo: z.string().max(2000).default(""),
  games: z.array(gameSchema).min(1).max(100),
  source: z.enum(["manual", "favorite", "qr"]).default("manual"),
  favoriteId: z.string().uuid().nullable().optional(),
  qrRaw: z.string().max(2048).optional(),
});

export function qrPurchaseInput(store: Store, raw: string) {
  const qr = parseLottoQr(raw);
  return {
    drawNo: qr.drawNo,
    payload: qr.payload,
    drawDate: store.draw(qr.drawNo)?.drawDate ?? drawDateFor(qr.drawNo),
    games: qr.games,
    qrFingerprint: createHash("sha256").update(qr.payload).digest("hex"),
  };
}

export function purchaseInput(
  store: Store,
  raw: unknown,
  userId: string,
  originalFavoriteId?: string | null,
): Omit<PurchaseTicket, "id" | "createdAt" | "updatedAt"> {
  const input = ticketSchema.parse(raw);
  let games = input.games;
  let qrFingerprint: string | null = null;
  if (input.source === "qr") {
    if (!input.qrRaw) throw new Error("QR 원본 내용이 필요합니다.");
    const qr = qrPurchaseInput(store, input.qrRaw);
    games = qr.games;
    qrFingerprint = qr.qrFingerprint;
    if (qr.drawNo !== input.drawNo)
      throw new Error("QR 회차와 입력 회차가 다릅니다.");
  }
  const drawDate =
    store.draw(input.drawNo)?.drawDate ?? drawDateFor(input.drawNo);
  if (input.drawDate !== drawDate)
    throw new Error(`제${input.drawNo}회 추첨일은 ${drawDate}입니다.`);
  if (
    input.favoriteId &&
    input.favoriteId !== originalFavoriteId &&
    !store.favorite(input.favoriteId, userId)
  )
    throw new Error("원본 고정 조합을 찾지 못했습니다.");
  return {
    drawNo: input.drawNo,
    drawDate,
    memo: input.memo,
    games,
    source: input.source,
    favoriteId: input.favoriteId ?? null,
    qrFingerprint,
  };
}

export function ticketView(
  store: Store,
  ticket: PurchaseTicket,
  now = new Date(),
): TicketView {
  return evaluatedTicket(ticket, store.draw(ticket.drawNo), now);
}

function evaluatedTicket(
  ticket: PurchaseTicket,
  draw: Draw | undefined,
  now = new Date(),
): TicketView {
  const results = ticket.games.map((g) =>
    evaluateGame(g.numbers, draw, ticket.drawNo, g.quantity, now),
  );
  return {
    ...ticket,
    results,
    confirmedPrize: results.reduce((sum, r) => sum + (r.prizeTotal ?? 0), 0),
    unsettledGames: results.reduce(
      (sum, r, i) =>
        sum + (r.prizeTotal === null ? ticket.games[i].quantity : 0),
      0,
    ),
  };
}

export function resultMatches(result: GameResult, status?: string) {
  return (
    !status ||
    (status === "unsettled"
      ? result.prizeTotal === null
      : result.status === status)
  );
}
export function purchaseRound(
  store: Store,
  tickets: PurchaseTicket[],
  status?: string,
): PurchaseRoundGroup {
  const { drawNo, drawDate } = tickets[0];
  const draw = store.draw(drawNo);
  const group: PurchaseRoundGroup = {
    drawNo,
    drawDate,
    draw: draw ?? null,
    purchasedGames: 0,
    totalGames: 0,
    ticketCount: tickets.length,
    wonGames: 0,
    confirmedPrize: 0,
    unsettledGames: 0,
    bestRank: null,
    tickets: [],
  };
  for (const [index, original] of tickets.entries()) {
    const ticket = evaluatedTicket(original, draw);
    ticket.roundTicketIndex = index + 1;
    const indexes: number[] = [];
    ticket.results.forEach((r, i) => {
      const quantity = ticket.games[i].quantity;
      group.purchasedGames += quantity;
      if (r.status === "won") {
        group.wonGames += quantity;
        if (r.rank && (!group.bestRank || r.rank < group.bestRank))
          group.bestRank = r.rank;
      }
      if (resultMatches(r, status)) {
        indexes.push(i);
        group.totalGames += quantity;
      }
    });
    group.confirmedPrize += ticket.confirmedPrize;
    group.unsettledGames += ticket.unsettledGames;
    if (indexes.length)
      group.tickets.push(
        status ? { ...ticket, matchingIndexes: indexes } : ticket,
      );
  }
  return group;
}
export function roundSummary(
  store: Store,
  userId: string,
  drawNo: number,
): RoundSummary | null {
  const tickets = store.tickets(userId, { drawNo });
  if (!tickets.length) return null;
  const {
    tickets: _tickets,
    totalGames: _matches,
    ...summary
  } = purchaseRound(store, tickets);
  return summary;
}
export function groupedPurchases(
  store: Store,
  userId: string,
  filters: { month?: string; drawNo?: number },
  status: string | undefined,
  page: number,
): GroupedPurchases {
  const pageSize = 12;
  const counts = store.roundCounts(userId, filters);
  const offset = (page - 1) * pageSize;
  const selected = status ? counts : counts.slice(offset, offset + pageSize);
  const groups: PurchaseRoundGroup[] = [];
  if (selected.length) {
    const byRound = new Map<number, PurchaseTicket[]>();
    for (const t of store.tickets(
      userId,
      status ? filters : { ...filters, rounds: selected.map((r) => r.drawNo) },
    )) {
      const existing = byRound.get(t.drawNo);
      if (existing) existing.push(t);
      else byRound.set(t.drawNo, [t]);
    }
    for (const tickets of byRound.values()) {
      const group = purchaseRound(store, tickets, status);
      if (group.totalGames) groups.push(group);
    }
  }
  const totals = counts.reduce((n, r) => n + r.games, 0);
  return {
    groups: status ? groups.slice(offset, offset + pageSize) : groups,
    total: status ? groups.length : counts.length,
    totalGames: status ? groups.reduce((n, g) => n + g.totalGames, 0) : totals,
    purchasedGames: status
      ? groups.reduce((n, g) => n + g.purchasedGames, 0)
      : totals,
    latestRounds: (status ? groups : counts).slice(0, 2).map((r) => r.drawNo),
    page,
    pageSize,
  };
}

export interface HistoryQuery {
  numbers: number[];
  from?: number;
  to?: number;
  dateFrom?: string;
  dateTo?: string;
  rank?: number;
  page?: number;
}
export function history(store: Store, input: HistoryQuery) {
  const numbers = validateNumbers(input.numbers);
  if (
    (input.from && input.to && input.from > input.to) ||
    (input.dateFrom && input.dateTo && input.dateFrom > input.dateTo)
  )
    throw new Error("조회 시작 범위가 종료 범위보다 클 수 없습니다.");
  const draws = store
    .draws()
    .filter(
      (d) =>
        (!input.from || d.drawNo >= input.from) &&
        (!input.to || d.drawNo <= input.to) &&
        (!input.dateFrom || d.drawDate >= input.dateFrom) &&
        (!input.dateTo || d.drawDate <= input.dateTo),
    );
  const hits = draws
    .map((draw) => ({ draw, result: evaluateGame(numbers, draw, draw.drawNo) }))
    .filter((r) => r.result.rank !== null);
  const rows = hits.filter((r) => !input.rank || r.result.rank === input.rank);
  const page = input.page ?? 1;
  const pageSize = 25;
  return {
    label: "과거 대조 결과",
    numbers,
    compared: draws.length,
    hits: hits.length,
    bestRank: hits.length ? Math.min(...hits.map((r) => r.result.rank!)) : null,
    counts: [1, 2, 3, 4, 5].map((rank) => ({
      rank,
      count: hits.filter((r) => r.result.rank === rank).length,
    })),
    rows: rows.slice((page - 1) * pageSize, page * pageSize),
    total: rows.length,
    page,
    pageSize,
  };
}
