import {
  drawDateFor,
  gameLabel,
  nextPurchaseRound,
  parseLottoQr,
  parseNumbers,
  parsePurchasePaste,
  type PurchaseGame,
  type PurchaseTicket,
} from "../shared/domain.js";

export interface DraftRow {
  key: string;
  value: string;
  quantity: string;
}
export interface ImportBatch {
  games: number[][];
  drawNo?: number;
  qrRaw?: string;
  favoriteId?: string;
  fromFavorites?: boolean;
}
export interface PurchaseDraft {
  round: string;
  rows: DraftRow[];
  memo: string;
  raw: string;
  qrRaw: string;
  pendingBatch?: ImportBatch;
  source: PurchaseTicket["source"];
  favoriteId: string | null;
  requestKey: string;
}
export function draftKey() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}
export function draftRow(value = "", quantity = 1): DraftRow {
  return { key: draftKey(), value, quantity: String(quantity) };
}
export function freshDraft(ticket?: PurchaseTicket): PurchaseDraft {
  return {
    round: String(ticket?.drawNo ?? nextPurchaseRound()),
    rows:
      ticket?.games.map((g) => draftRow(g.numbers.join(" "), g.quantity)) ?? [],
    memo: ticket?.memo ?? "",
    raw: "",
    qrRaw: "",
    source: ticket?.source ?? "manual",
    favoriteId: ticket?.favoriteId ?? null,
    requestKey: draftKey(),
  };
}
export function rowNumbers(value: string) {
  const clean = value.normalize("NFKC").trim();
  return parseNumbers(
    /^\d{12}$/.test(clean) ? clean.match(/\d{2}/g)!.join(" ") : clean,
  );
}
export function checkRow(row: DraftRow) {
  let numbers: number[] = [];
  let error = "";
  try {
    numbers = rowNumbers(row.value);
  } catch (e) {
    const parts = row.value
      .trim()
      .split(/[\s,;]+/)
      .filter(Boolean);
    const values = parts.map(Number);
    const duplicate = values.find(
      (n, i) => Number.isInteger(n) && values.indexOf(n) !== i,
    );
    if (duplicate !== undefined) error = duplicate + "번이 두 번 입력됐습니다.";
    else if (
      parts.length < 6 &&
      parts.every((n) => /^\d{1,2}$/.test(n) && +n >= 1 && +n <= 45)
    )
      error = parts.length + "/6개 입력";
    else error = (e as Error).message;
  }
  const quantity = Number(row.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000)
    error = "수량은 1~1,000 사이로 입력하세요.";
  return { numbers, quantity, error };
}
export function readPurchaseText(raw: string): ImportBatch {
  const text = raw.trim().normalize("NFKC");
  if (!text) throw new Error("구매내역이나 번호를 입력하세요.");
  if (/^(?:https?:\/\/|\d{1,5}[mqs])/i.test(text)) {
    const qr = parseLottoQr(text);
    return {
      drawNo: qr.drawNo,
      games: qr.games.map((g) => g.numbers),
      qrRaw: text,
    };
  }
  const receipt = parsePurchasePaste(text);
  if (receipt) return receipt;
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length > 100)
    throw new Error("한 복권에 최대 100줄을 등록할 수 있습니다.");
  return {
    games: lines.map((value, i) => {
      const { numbers, error } = checkRow({ value, key: "", quantity: "1" });
      if (error) throw new Error(gameLabel(i) + "게임 · " + error);
      return numbers;
    }),
  };
}
export function batchDraft(
  draft: PurchaseDraft,
  batch: ImportBatch,
  append = false,
): PurchaseDraft {
  const rows = batch.games.map((nums) => draftRow(nums.join(" ")));
  const keep = append ? draft.rows.filter((r) => r.value.trim()) : [];
  if (keep.length + rows.length > 100)
    throw new Error("한 복권에 최대 100줄을 등록할 수 있습니다.");
  return {
    ...draft,
    pendingBatch: undefined,
    round: String(batch.drawNo ?? draft.round),
    rows: [...keep, ...rows],
    raw: "",
    qrRaw: batch.qrRaw ?? "",
    source: batch.qrRaw
      ? "qr"
      : batch.fromFavorites && !append
        ? "favorite"
        : "manual",
    favoriteId: !append ? (batch.favoriteId ?? null) : null,
    requestKey: draftKey(),
  };
}
export function draftGames(draft: PurchaseDraft): PurchaseGame[] {
  drawDateFor(Number(draft.round));
  return draft.rows
    .filter((r) => r.value.trim())
    .map((row) => {
      const { numbers, quantity, error } = checkRow(row);
      if (error) throw new Error(error);
      return { numbers, quantity };
    });
}
export function loadDraft(key: string, ticket?: PurchaseTicket): PurchaseDraft {
  try {
    const value = JSON.parse(
      sessionStorage.getItem(key) ?? "null",
    ) as PurchaseDraft | null;
    if (
      value &&
      typeof value.round === "string" &&
      typeof value.raw === "string" &&
      typeof value.memo === "string" &&
      typeof value.requestKey === "string" &&
      Array.isArray(value.rows) &&
      value.rows.length <= 100 &&
      value.rows.every(
        (r) =>
          r &&
          typeof r.key === "string" &&
          typeof r.quantity === "string" &&
          typeof r.value === "string",
      ) &&
      ["manual", "qr", "favorite"].includes(value.source)
    )
      return value;
  } catch {
    /* Storage may be unavailable in private browsing. */
  }
  return freshDraft(ticket);
}
export function rememberDraft(key: string, value: PurchaseDraft | null) {
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
  } catch {
    /* Editing remains available without storage. */
  }
}
