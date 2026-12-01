import { useEffect, useRef, useState, type FormEvent } from "react";
import { ChevronDown, Grid3X3, LoaderCircle, Plus } from "lucide-react";
import {
  drawDateFor,
  roundForDate,
  gameLabel,
  parseLottoQr,
  type TicketView,
} from "../shared/domain";
import { api, ApiError, dateLabel, useApp } from "./lib";
import { Dialog, ErrorBox, Numbers, NumberGrid } from "./components";
import { QrCapture } from "./qr-capture";
import {
  batchDraft,
  checkRow,
  draftKey,
  draftGames,
  draftRow,
  freshDraft,
  loadDraft,
  readPurchaseText,
  rememberDraft,
  type DraftRow,
  type ImportBatch,
  type PurchaseDraft,
} from "./purchase-draft";

type Props = {
  ticket?: TicketView;
  seed?: ImportBatch;
  close: () => void;
  openTicket: (id: string, savedDrawNo?: number) => void;
};
const meaningful = (d: PurchaseDraft) =>
  !!(
    d.rows.some((r) => r.value.trim()) ||
    d.memo.trim() ||
    d.raw.trim() ||
    d.qrRaw
  );
export function PurchaseEntry({ ticket, seed, close, openTicket }: Props) {
  const { username, refresh } = useApp();
  const slot =
    "lotto.purchase.v1." +
    encodeURIComponent(username) +
    "." +
    (ticket ? ticket.id + "." + ticket.updatedAt : "new");
  const [initial] = useState(() => {
    const saved = loadDraft(slot, ticket);
    const incoming = seed && !ticket;
    if (incoming && !meaningful(saved))
      return { draft: batchDraft(saved, seed), pending: null };
    return {
      draft: saved,
      pending: incoming ? seed : (saved.pendingBatch ?? null),
    };
  });
  const [draft, setDraft] = useState(initial.draft);
  const [pending, setPending] = useState<ImportBatch | null>(initial.pending);
  const [parked, setParked] = useState<PurchaseDraft[]>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(slot + ".parked") ?? "[]");
    } catch {
      return [];
    }
  });
  const [undo, setUndo] = useState<PurchaseDraft | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [roundOpen, setRoundOpen] = useState(false);
  const [editDate, setEditDate] = useState("");
  const [dateError, setDateError] = useState("");
  const [error, setError] = useState("");
  const [duplicate, setDuplicate] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const locked = draft.source === "qr";
  let roundDate = "";
  try {
    roundDate = drawDateFor(Number(draft.round));
  } catch {
    /* Partial round input. */
  }
  const typed = draft.raw.trim();
  let typedBatch: ImportBatch | undefined,
    typedError = "";
  if (typed)
    try {
      typedBatch = readPurchaseText(typed);
    } catch (e) {
      typedError = (e as Error).message;
    }
  const partial =
    typedError && /^(?:[\d\s,;]+)$/.test(typed)
      ? typed
          .split(/\r?\n/)
          .filter((v) => v.trim())
          .slice(0, 100)
          .map((value) => checkRow({ key: "", quantity: "1", value }))
      : [];
  const checked = draft.rows.map((row) => checkRow(row));
  const rowCount = draft.rows.filter((r) => r.value.trim()).length;
  const rowProblem = draft.rows.some(
    (r, i) => r.value.trim() && checked[i].error,
  );
  const count = draft.rows.reduce(
    (n, r, i) =>
      n + (r.value.trim() && !checked[i].error ? checked[i].quantity : 0),
    0,
  );
  const direct = !!typedBatch && !rowCount && !locked;
  const valid =
    !dateError &&
    !!roundDate &&
    !pending &&
    !duplicate &&
    (typed ? direct : !rowProblem && count > 0);
  const total = direct
    ? typedBatch!.games.length
    : !rowCount && partial.length
      ? partial.filter((r) => !r.error).length
      : count;
  useEffect(() => {
    rememberDraft(
      slot,
      meaningful(draft) || pending
        ? { ...draft, pendingBatch: pending ?? undefined }
        : null,
    );
  }, [slot, draft, pending]);
  useEffect(() => {
    if (ticket || !draft.qrRaw) return;
    let current = true;
    const controller = new AbortController();
    void api<{ existingTicketId: string | null }>(
      "/qr/parse",
      "POST",
      { raw: draft.qrRaw },
      { signal: controller.signal },
    )
      .then((r) => {
        if (current && r.existingTicketId) {
          setDuplicate(r.existingTicketId);
          setError("이미 등록한 복권 QR입니다.");
        }
      })
      .catch(() => {
        /* Saving also checks for an existing QR atomically. */
      });
    return () => {
      current = false;
      controller.abort();
    };
  }, [draft.qrRaw, ticket?.id]);
  function update(patch: Partial<PurchaseDraft>) {
    setError("");
    setDuplicate(null);
    setDraft((d) => ({ ...d, ...patch, requestKey: draftKey() }));
  }
  function editRow(key: string, patch: Partial<DraftRow>) {
    update({
      rows: draft.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)),
    });
  }
  function addRow() {
    const blank = draft.rows.find((r) => !r.value.trim());
    if (blank) {
      setActive(blank.key);
      return;
    }
    if (draft.rows.length >= 100) {
      setError("복권 한 장에 최대 100줄을 입력할 수 있습니다.");
      return;
    }
    const row = draftRow();
    update({ rows: [...draft.rows, row] });
    setActive(row.key);
  }
  function moveRow(index: number, direction: number) {
    const rows = [...draft.rows];
    const target = index + direction;
    if (target < 0 || target >= rows.length) return;
    [rows[index], rows[target]] = [rows[target], rows[index]];
    update({ rows });
  }
  function apply(batch: ImportBatch, append = false, guard = false) {
    try {
      if (ticket && batch.qrRaw) {
        setError("QR 복권은 새 복권으로 등록하세요.");
        return;
      }
      const next = batchDraft(draft, batch, append);
      if (guard) setUndo({ ...draft, pendingBatch: undefined });
      setDraft(next);
      setPending(null);
      setError("");
      setDateError("");
      setEditDate("");
      setActive(null);
      setDuplicate(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function receive(batch: ImportBatch) {
    if (rowCount || draft.qrRaw || (batch.qrRaw && draft.raw.trim())) {
      setPending(batch);
      setError("");
      return;
    }
    apply(batch);
  }
  function acceptText(value: string) {
    try {
      receive(readPurchaseText(value));
    } catch (e) {
      update({ raw: value });
    }
  }
  const separate =
    !!pending &&
    (!!pending.qrRaw ||
      locked ||
      (pending.drawNo !== undefined && String(pending.drawNo) !== draft.round));
  function parkAndImport() {
    if (!pending) return;
    if (ticket) {
      setError("다른 회차의 복권은 새 복권으로 등록하세요.");
      return;
    }
    try {
      const next = batchDraft(freshDraft(), pending);
      const stack = [...parked, { ...draft, pendingBatch: undefined }];
      sessionStorage.setItem(slot + ".parked", JSON.stringify(stack));
      setParked(stack);
      setDraft(next);
      setPending(null);
      setUndo(null);
      setActive(null);
      setError("");
      setEditDate("");
      setDateError("");
    } catch {
      setError(
        "현재 초안을 보관하지 못했습니다. 먼저 저장한 뒤 다음 복권을 등록하세요.",
      );
    }
  }
  function returnToDraft() {
    if (!parked.length) return;
    const stack = [...parked],
      previous = stack.pop()!;
    try {
      sessionStorage.setItem(slot + ".parked", JSON.stringify(stack));
    } catch {
      setError("초안을 복원하지 못했습니다.");
      return;
    }
    setUndo(draft);
    setDraft(previous);
    setParked(stack);
    setPending(null);
    setDuplicate(null);
    setActive(null);
    setError("");
    setDateError("");
    setEditDate("");
  }
  function finish() {
    rememberDraft(slot, null);
    try {
      const parked = JSON.parse(
        sessionStorage.getItem(slot + ".parked") ?? "[]",
      ) as PurchaseDraft[];
      const previous = parked.pop();
      if (previous) rememberDraft(slot, previous);
      if (parked.length)
        sessionStorage.setItem(slot + ".parked", JSON.stringify(parked));
      else sessionStorage.removeItem(slot + ".parked");
    } catch {
      /* Saved ticket remains available. */
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const final = direct ? batchDraft(draft, typedBatch!) : draft;
      const body =
        ticket?.source === "qr"
          ? { memo: final.memo }
          : {
              drawNo: Number(final.round),
              drawDate: drawDateFor(Number(final.round)),
              games: draftGames(final),
              memo: final.memo,
              source: final.source,
              favoriteId: final.favoriteId,
              qrRaw: final.qrRaw || undefined,
              requestKey: ticket ? undefined : draft.requestKey,
            };
      const saved = await api<TicketView>(
        ticket ? "/purchases/" + ticket.id : "/purchases",
        ticket ? "PUT" : "POST",
        body,
      );
      finish();
      refresh();
      openTicket(saved.id, saved.drawNo);
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof ApiError && e.ticketId) setDuplicate(e.ticketId);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  const dismiss = () => {
    if (!submitting.current) close();
  };
  const shownRound =
    direct && typedBatch?.drawNo ? String(typedBatch.drawNo) : draft.round;
  return (
    <Dialog
      title={ticket ? "복권 수정" : "복권 등록"}
      className="entry-dialog"
      close={dismiss}
    >
      <form onSubmit={submit} className="entry-form">
        <fieldset disabled={busy} className="entry-fields">
          <div className="entry-round">
            <div>
              <strong>제{shownRound}회</strong>{" "}
              <span>
                {dateLabel(
                  direct && typedBatch?.drawNo
                    ? drawDateFor(typedBatch.drawNo)
                    : roundDate,
                )}{" "}
                추첨
              </span>
            </div>
            {!locked && (
              <button
                type="button"
                className="text-link"
                aria-expanded={roundOpen}
                onClick={() => setRoundOpen(!roundOpen)}
              >
                회차 변경 <ChevronDown size={14} />
              </button>
            )}
          </div>
          {roundOpen && !locked && (
            <div className="form-row">
              <label>
                회차
                <input
                  type="number"
                  min="1"
                  max="10000"
                  value={draft.round}
                  onChange={(e) => {
                    update({ round: e.target.value });
                    setDateError("");
                    setEditDate("");
                  }}
                />
              </label>
              <label>
                추첨일
                <input
                  type="date"
                  value={dateError ? editDate : roundDate}
                  onChange={(e) => {
                    setEditDate(e.target.value);
                    try {
                      update({ round: String(roundForDate(e.target.value)) });
                      setDateError("");
                    } catch (e) {
                      setDateError((e as Error).message);
                    }
                  }}
                />
              </label>
            </div>
          )}
          {(!roundDate || dateError) && (
            <ErrorBox
              error={dateError || "1~10000 사이의 회차를 입력하세요."}
            />
          )}
          {!locked && (
            <>
              {!ticket && (
                <QrCapture
                  onRead={(value) => {
                    try {
                      const qr = parseLottoQr(value);
                      receive({
                        games: qr.games.map((g) => g.numbers),
                        drawNo: qr.drawNo,
                        qrRaw: value,
                      });
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                />
              )}
              <label className="paste-label">
                구매내역 · QR 주소 · 번호 붙여넣기
                <textarea
                  ref={area}
                  value={draft.raw}
                  rows={2}
                  maxLength={20000}
                  placeholder="구매내역 전체 또는 한 줄에 번호 6개"
                  onChange={(e) => {
                    update({ raw: e.target.value });
                    setPending(null);
                  }}
                  onPaste={(e) => {
                    const field = e.currentTarget;
                    if (
                      field.value &&
                      field.selectionEnd! - field.selectionStart! !==
                        field.value.length
                    )
                      return;
                    const raw = e.clipboardData.getData("text/plain");
                    if (raw.trim()) {
                      e.preventDefault();
                      acceptText(raw);
                    }
                  }}
                />
              </label>
              {typed && (
                <>
                  {typedError && (
                    <p className="row-error" role="status">
                      {typedError}
                    </p>
                  )}
                  {typedBatch && !direct && !pending && (
                    <button
                      type="button"
                      className="button subtle"
                      onClick={() => receive(typedBatch!)}
                    >
                      입력 내용 적용
                    </button>
                  )}
                </>
              )}
            </>
          )}
          {locked && (
            <p className="field-hint">
              QR 원본의 회차와 번호입니다. 메모를 추가할 수 있습니다.
            </p>
          )}
          {pending && (
            <div
              className="import-choice"
              role="group"
              aria-label="가져온 번호 확인"
            >
              <strong>
                {pending.drawNo ? "제" + pending.drawNo + "회 · " : ""}
                {pending.games.length}게임을 가져왔습니다.
              </strong>
              <p>
                {separate
                  ? "기존 초안을 보관하고 별도 복권으로 열 수 있습니다."
                  : "입력 중인 복권에 추가하거나 기존 줄을 교체하세요."}
              </p>
              <div className="inline">
                {separate ? (
                  !ticket && (
                    <button
                      type="button"
                      className="button primary"
                      onClick={parkAndImport}
                    >
                      별도 복권으로 열기
                    </button>
                  )
                ) : (
                  <>
                    <button
                      type="button"
                      className="button primary"
                      onClick={() => apply(pending, true, true)}
                    >
                      현재 복권에 추가
                    </button>
                    <button
                      type="button"
                      className="button subtle"
                      onClick={() => apply(pending, false, true)}
                    >
                      기존 줄 교체
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="button subtle"
                  onClick={() => {
                    setPending(null);
                    setError("");
                  }}
                >
                  취소
                </button>
              </div>
            </div>
          )}
          {parked.length > 0 && (
            <button type="button" className="text-link" onClick={returnToDraft}>
              보관한 이전 초안 열기
            </button>
          )}
          {undo && (
            <button
              type="button"
              className="text-link"
              onClick={() => {
                setDraft(undo);
                setUndo(null);
                setPending(null);
                setError("");
                setDuplicate(null);
              }}
            >
              이전 입력으로 되돌리기
            </button>
          )}
          <div className="entry-rows">
            {draft.rows.map((row, i) => {
              const item = checked[i],
                open = active === row.key;
              const picked = row.value
                .split(/[\s,;]+/)
                .filter((n) => /^\d{1,2}$/.test(n))
                .map(Number);
              return (
                <div className="entry-game" key={row.key}>
                  <div className="entry-game-line">
                    <strong>{gameLabel(i)}</strong>
                    {item.numbers.length ? (
                      <Numbers small numbers={item.numbers} />
                    ) : (
                      <span className="muted">
                        {row.value.trim() ? item.error : "번호를 선택하세요"}
                      </span>
                    )}
                    {Number(row.quantity) > 1 && <small>×{row.quantity}</small>}
                    {!locked && (
                      <button
                        type="button"
                        className="text-link row-edit"
                        aria-expanded={open}
                        aria-label={
                          gameLabel(i) + "게임 " + (open ? "접기" : "수정")
                        }
                        onClick={() => setActive(open ? null : row.key)}
                      >
                        {open ? "접기" : "수정"}
                      </button>
                    )}
                  </div>
                  {open && !locked && (
                    <div className="row-editor">
                      <label>
                        {gameLabel(i)}게임 번호
                        <input
                          id={"game-input-" + row.key}
                          inputMode="numeric"
                          value={row.value}
                          placeholder="01 08 13 22 31 45"
                          onChange={(e) =>
                            editRow(row.key, { value: e.target.value })
                          }
                        />
                      </label>
                      <NumberGrid
                        selected={item.numbers.length ? item.numbers : picked}
                        toggle={(n) => {
                          const values = item.numbers.length
                            ? item.numbers
                            : picked;
                          editRow(row.key, {
                            value: (values.includes(n)
                              ? values.filter((v) => n !== v)
                              : [...values, n]
                            )
                              .sort((a, b) => a - b)
                              .join(" "),
                          });
                        }}
                      />
                      <div className="row-options">
                        <label>
                          수량
                          <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={1000}
                            value={row.quantity}
                            onChange={(e) =>
                              editRow(row.key, { quantity: e.target.value })
                            }
                          />
                        </label>
                        <button
                          type="button"
                          className="button subtle"
                          disabled={i === 0}
                          aria-label={gameLabel(i) + "게임 위로"}
                          onClick={() => moveRow(i, -1)}
                        >
                          위로
                        </button>
                        <button
                          type="button"
                          className="button subtle"
                          disabled={i === draft.rows.length - 1}
                          aria-label={gameLabel(i) + "게임 아래로"}
                          onClick={() => moveRow(i, 1)}
                        >
                          아래로
                        </button>
                        <button
                          type="button"
                          className="button subtle"
                          onClick={() => {
                            update({
                              rows: draft.rows.filter((r) => r.key !== row.key),
                            });
                            setActive(null);
                          }}
                        >
                          이 줄 삭제
                        </button>
                      </div>
                      {item.error && (
                        <p className="row-error">
                          {gameLabel(i)}게임 · {item.error}
                        </p>
                      )}
                    </div>
                  )}
                  {!open && item.error && row.value.trim() && (
                    <p className="row-error">
                      {gameLabel(i)}게임 · {item.error}
                    </p>
                  )}
                </div>
              );
            })}
            {partial.length > 1 &&
              partial.map((r, i) => (
                <div className="entry-game-line" key={"partial-" + i}>
                  <strong>{gameLabel(i)}</strong>
                  {r.error ? (
                    <span className="row-error">{r.error}</span>
                  ) : (
                    <Numbers small numbers={r.numbers} />
                  )}
                </div>
              ))}
            {direct &&
              typedBatch!.games.map((numbers, i) => (
                <div className="entry-game-line" key={i}>
                  <strong>{gameLabel(i)}</strong>
                  <Numbers small numbers={numbers} />
                </div>
              ))}
          </div>
          {!locked && (
            <button
              type="button"
              className="button subtle grid-entry"
              onClick={addRow}
            >
              {draft.rows.length ? <Plus size={17} /> : <Grid3X3 size={17} />}{" "}
              {draft.rows.length ? "게임 추가" : "번호판으로 입력"}
            </button>
          )}
          {!ticket && meaningful(draft) && (
            <button
              type="button"
              className="draft-clear text-link"
              onClick={() => {
                setUndo(draft);
                setDraft(freshDraft());
                setPending(null);
                setActive(null);
                setError("");
                setDuplicate(null);
                setDateError("");
                setEditDate("");
              }}
            >
              초안 비우기
            </button>
          )}
          <details className="entry-memo" open={draft.memo ? true : undefined}>
            <summary>메모 {draft.memo ? "" : "추가"}</summary>
            <label>
              <span className="sr-only">복권 메모</span>
              <input
                maxLength={2000}
                value={draft.memo}
                placeholder="구매처나 기억할 내용"
                onChange={(e) => update({ memo: e.target.value })}
              />
            </label>
          </details>
          {error && <ErrorBox error={error} />}
          {duplicate && (
            <button
              type="button"
              className="button primary-soft"
              onClick={() => {
                finish();
                openTicket(duplicate);
              }}
            >
              기존 복권 보기
            </button>
          )}
        </fieldset>
        <div className="entry-footer">
          <span aria-live="polite">
            완성 <b>{total.toLocaleString()}게임</b>
          </span>
          {(rowProblem || typedError) && (
            <button
              type="button"
              className="text-link"
              onClick={() => {
                if (typedError) {
                  area.current?.focus();
                  return;
                }
                const i = draft.rows.findIndex(
                  (r, i) => r.value.trim() && checked[i].error,
                );
                if (i >= 0) {
                  setActive(draft.rows[i].key);
                  requestAnimationFrame(() =>
                    document
                      .getElementById("game-input-" + draft.rows[i].key)
                      ?.focus(),
                  );
                }
              }}
            >
              오류 위치
            </button>
          )}
          <button className="button primary" disabled={!valid || busy}>
            {busy && <LoaderCircle size={16} className="spin" />}
            {ticket ? "수정 저장" : total ? total + "게임 등록" : "복권 등록"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
