import { WinningShopPanel } from "../winning-shops";
import { useEffect, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { ChevronDown, Download, Heart, Plus, Target } from "lucide-react";
import {
  publishedCandidate,
  numberCombinationKey,
  gameLabel,
  type EnsureFavoriteResponse,
  type Favorite,
  type Draw,
  type GroupedPurchases,
  type RoundSummary,
  type TicketView,
} from "../../shared/domain";
import {
  api,
  dateLabel,
  download,
  money,
  useAction,
  useApi,
  useApp,
  type Meta,
} from "../lib";
import {
  Dialog,
  Empty,
  ErrorBox,
  Loading,
  Numbers,
  PageTitle,
  Pagination,
  TicketCard,
} from "../components";
import { HistoryDialog } from "../history";
import { PurchaseEntry } from "../purchase-entry";
import type { ImportBatch } from "../purchase-draft";

export function roundOutcome(round: RoundSummary) {
  if (round.wonGames)
    return (
      (round.bestRank ? round.bestRank + "등 · " : "") +
      "당첨 " +
      round.wonGames +
      "게임"
    );
  if (!round.draw)
    return round.drawNo > publishedCandidate() ? "추첨 대기" : "결과 미수집";
  if (round.unsettledGames)
    return round.draw.status === "complete"
      ? "배당 산정 불가"
      : "당첨금 집계 중";
  return "낙첨";
}
const statuses = [
  ["", "전체"],
  ["won", "당첨 확정"],
  ["unsettled", "미확정"],
  ["lost", "낙첨"],
  ["pending", "추첨 대기"],
  ["missing", "결과 미수집"],
  ["tallying", "집계 중"],
  ["unpriced", "배당 산정 불가"],
];
const polling = (d: { latestJob?: Meta["latestJob"] } | null) =>
  d?.latestJob && ["running", "queued"].includes(d.latestJob.status)
    ? 3000
    : 60000;
type Detail = {
  ticket: TicketView;
  draw: Draw | null;
  latestJob: Meta["latestJob"];
};

function RoundRefresh({ round }: { round: number }) {
  const { refresh, toast } = useApp();
  const [job, setJob] = useState("");
  const action = useAction();
  useEffect(() => {
    if (!job) return;
    let disposed = false,
      timer: ReturnType<typeof setTimeout>;
    async function check() {
      try {
        const data = await api<NonNullable<Meta["latestJob"]>>("/sync/" + job);
        if (disposed) return;
        if (["running", "queued"].includes(data.status)) {
          timer = setTimeout(check, 2500);
          return;
        }
        refresh();
        setJob("");
        toast(
          data.status === "completed"
            ? "회차 조회를 마쳤습니다."
            : "수집 내역을 확인하세요.",
          data.status !== "completed",
        );
      } catch (e) {
        if (!disposed) {
          setJob("");
          toast((e as Error).message, true);
        }
      }
    }
    timer = setTimeout(check, 1200);
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [job]);
  return (
    <>
      <button
        className="text-link"
        disabled={action.busy || !!job}
        onClick={() =>
          void action.run(async () => {
            const result = await api<{ id: string }>("/sync", "POST", {
              mode: "range",
              from: round,
              to: round,
            });
            setJob(result.id);
            refresh();
            toast("제" + round + "회 갱신을 요청했습니다.");
          })
        }
      >
        {job ? "갱신 중…" : "이 회차 갱신"}
      </button>
      {action.error && <ErrorBox error={action.error} />}
    </>
  );
}
function OfficialNumbers({
  draw,
  round,
}: {
  draw: Draw | null;
  round: number;
}) {
  return (
    <>
      <div className="official-numbers">
        <span>공식 당첨번호</span>
        {draw ? (
          <>
            <Numbers small numbers={draw.numbers} bonus={draw.bonusNumber} />
            <Link
              className="text-link"
              to={`/draws?round=${round}&detail=${round}`}
            >
              회차 결과
            </Link>
            {draw.status === "numbers_only" && <RoundRefresh round={round} />}
          </>
        ) : round <= publishedCandidate() ? (
          <>
            <span>결과 미수집</span>
            <RoundRefresh round={round} />
          </>
        ) : (
          <span>추첨 대기</span>
        )}
      </div>
      {draw && <WinningShopPanel key={round} round={round} />}
    </>
  );
}
export function Purchases() {
  const [params, setParams] = useSearchParams();
  const location = useLocation(),
    navigate = useNavigate();
  const { refresh, toast } = useApp();
  const month = params.get("month") ?? "",
    round = params.get("drawNo") ?? "",
    status = params.get("status") ?? "",
    page = Math.max(1, Math.floor(Number(params.get("page"))) || 1);
  const ticketId = params.get("ticket"),
    editing = params.get("edit") === "1",
    entry = params.get("entry") === "1";
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  const [receiptFilter, setReceiptFilter] = useState("");
  useEffect(() => setReceiptFilter(""), [ticketId]);
  const [history, setHistory] = useState<{
    numbers: number[];
    description: string;
  } | null>(null);
  const [detailFilters, setDetailFilters] = useState(
    !!month || !!round || (!!status && !["won", "unsettled"].includes(status)),
  );
  const action = useAction(),
    saveAction = useAction(),
    favorites = useApi<{ favorites: Favorite[] }>("/favorites");
  const [justSaved, setJustSaved] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (favorites.data) setJustSaved(new Set());
  }, [favorites.data]);
  const saved = new Set([
    ...(favorites.data?.favorites ?? []).map((f) =>
      numberCombinationKey(f.numbers),
    ),
    ...justSaved,
  ]);
  const query = new URLSearchParams({
    groupBy: "draw",
    page: String(page),
    ...(month ? { month } : {}),
    ...(round ? { drawNo: round } : {}),
    ...(status ? { status } : {}),
  });
  const list = useApi<GroupedPurchases>("/purchases?" + query, 60000);
  const selection = useApi<Detail>(
    ticketId ? "/purchases/" + encodeURIComponent(ticketId) : null,
    polling,
  );
  const selected = selection.data?.ticket;
  const state = location.state as {
    seed?: ImportBatch;
    saved?: string;
    returnList?: boolean;
  } | null;
  useEffect(() => {
    if (entry && state?.seed)
      setParams(params, {
        replace: true,
        state: null,
        preventScrollReset: true,
      });
  }, [entry, state?.seed]);
  const detailTotal = selected?.games.reduce((n, g) => n + g.quantity, 0) ?? 0;
  const detailWon =
    selected?.results.reduce(
      (n, r, i) => n + (r.status === "won" ? selected.games[i].quantity : 0),
      0,
    ) ?? 0;
  const detailIndexes =
    selected?.results.flatMap((r, i) =>
      !receiptFilter ||
      (receiptFilter === "won" ? r.status === "won" : r.prizeTotal === null)
        ? [i]
        : [],
    ) ?? [];
  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    setExpanded({});
    setParams(next, { replace: true });
  }
  function overlay(
    kind: "entry" | "ticket" | "edit" | null,
    id?: string,
    replace = false,
    saved = false,
  ) {
    if (kind === null && state?.returnList) {
      navigate(-1);
      return;
    }
    const next = new URLSearchParams(params);
    ["entry", "ticket", "edit"].forEach((k) => next.delete(k));
    if (kind === "entry") next.set("entry", "1");
    if (id) next.set("ticket", id);
    if (kind === "edit") next.set("edit", "1");
    setParams(next, {
      replace,
      state: kind
        ? {
            returnList: !replace || !!state?.returnList,
            ...(saved ? { saved: id } : {}),
          }
        : null,
      preventScrollReset: true,
    });
  }
  function games(ticket: TicketView, detail = false) {
    return (
      <TicketCard
        key={ticket.id}
        ticket={ticket}
        showRound={false}
        actions={
          !detail && (
            <button
              className="text-link"
              onClick={() => overlay("ticket", ticket.id)}
            >
              복권 전체 보기
            </button>
          )
        }
        renderGameActions={(game, i) => {
          const key = numberCombinationKey(game.numbers),
            label = "제" + ticket.drawNo + "회 " + gameLabel(i) + "게임";
          return (
            <>
              <button
                className="button subtle"
                aria-label={label + " 과거 대조"}
                onClick={(e) => {
                  e.currentTarget.focus();
                  setHistory({ numbers: game.numbers, description: label });
                }}
              >
                <Target size={15} />
                과거 대조
              </button>
              <button
                className="button subtle"
                disabled={saved.has(key) || saveAction.busy}
                aria-label={label + " 보관"}
                onClick={() =>
                  void saveAction.run(async () => {
                    const result = await api<EnsureFavoriteResponse>(
                      "/favorites/ensure",
                      "POST",
                      { numbers: game.numbers },
                    );
                    setJustSaved((prev) => new Set(prev).add(key));
                    refresh();
                    toast(
                      result.created
                        ? "보관 번호에 저장했습니다."
                        : "이미 보관한 번호입니다.",
                    );
                  })
                }
              >
                <Heart size={15} />
                {saved.has(key) ? "보관됨" : "번호 보관"}
              </button>
            </>
          );
        }}
      />
    );
  }
  return (
    <>
      <PageTitle
        title="내 복권"
        description="회차별로 내가 산 번호와 당첨 결과를 확인하세요."
      >
        <Link className="button subtle" to="/favorites">
          보관 번호
        </Link>
        <button className="button primary" onClick={() => overlay("entry")}>
          <Plus size={17} />
          복권 등록
        </button>
      </PageTitle>
      <section className="card purchase-controls" aria-label="구매 기록 필터">
        <div className="list-filter-head">
          <div className="filter-chips" role="group" aria-label="결과">
            {statuses.slice(0, 3).map(([value, label]) => (
              <button
                key={label}
                className="filter-chip"
                aria-pressed={status === value}
                onClick={() => setFilter("status", value)}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            className="text-link"
            aria-expanded={detailFilters}
            onClick={() => setDetailFilters(!detailFilters)}
          >
            상세 필터 <ChevronDown size={15} />
          </button>
        </div>
        {detailFilters && (
          <div className="purchase-search">
            <label>
              추첨 월
              <input
                type="month"
                value={month}
                onChange={(e) => setFilter("month", e.target.value)}
              />
            </label>
            <label>
              회차
              <input
                type="number"
                min="1"
                max="10000"
                placeholder="전체 회차"
                value={round}
                onChange={(e) => setFilter("drawNo", e.target.value)}
              />
            </label>
            <label>
              상세 결과
              <select
                value={status}
                onChange={(e) => setFilter("status", e.target.value)}
              >
                {statuses.map(([v, l]) => (
                  <option key={l} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="button subtle"
              onClick={() => void action.run(() => download("/purchases.csv"))}
            >
              <Download size={15} />
              전체 CSV
            </button>
          </div>
        )}
        <div className="list-summary">
          <span>
            {list.data
              ? list.data.total +
                "회차 · " +
                (status
                  ? "일치 " +
                    list.data.totalGames +
                    "게임 / 해당 회차 전체 " +
                    list.data.purchasedGames +
                    "게임"
                  : "구매 " + list.data.totalGames + "게임")
              : "기록 조회 중"}
          </span>
          {(month || round || status) && (
            <button
              className="text-link"
              onClick={() => {
                setParams({}, { replace: true });
                setExpanded({});
              }}
            >
              필터 초기화
            </button>
          )}
        </div>
      </section>
      {list.error && <ErrorBox error={list.error} />}
      {favorites.error && (
        <button className="text-link" onClick={refresh}>
          보관 상태 다시 확인
        </button>
      )}
      {saveAction.error && <ErrorBox error={saveAction.error} />}
      {!list.data && !list.error ? (
        <Loading />
      ) : (
        list.data &&
        (!list.data.groups.length ? (
          <section className="card">
            <Empty
              title={
                month || round || status
                  ? "조건에 맞는 복권이 없습니다"
                  : "아직 등록한 복권이 없습니다"
              }
              text={
                month || round || status
                  ? "선택한 월·회차·결과를 변경해 보세요."
                  : "종이 복권의 QR이나 온라인 구매내역으로 시작하세요."
              }
            >
              {month || round || status ? (
                <button
                  className="button subtle"
                  onClick={() => setParams({}, { replace: true })}
                >
                  전체 복권 보기
                </button>
              ) : (
                <button
                  className="button primary"
                  onClick={() => overlay("entry")}
                >
                  첫 복권 등록
                </button>
              )}
            </Empty>
          </section>
        ) : (
          <div className="ticket-list">
            {list.data.groups.map((g) => {
              const open =
                expanded[g.drawNo] ??
                list.data!.latestRounds.includes(g.drawNo);
              return (
                <section
                  key={g.drawNo}
                  className="card purchase-round-group"
                  aria-label={"제 " + g.drawNo + "회 구매 기록"}
                >
                  <button
                    className="round-toggle"
                    aria-expanded={open}
                    aria-controls={"round-" + g.drawNo}
                    onClick={() =>
                      setExpanded((prev) => ({ ...prev, [g.drawNo]: !open }))
                    }
                  >
                    <span>
                      <strong>제{g.drawNo}회</strong>{" "}
                      <small>{dateLabel(g.drawDate)}</small>
                      <br />
                      <small>
                        복권 {g.ticketCount}장 · 구매 {g.purchasedGames}게임
                        {status ? " · 일치 " + g.totalGames + "게임" : ""}
                      </small>
                    </span>
                    <span className="round-amount">
                      <b>{roundOutcome(g)}</b>
                      {g.unsettledGames < g.purchasedGames && (
                        <span>확정 {money(g.confirmedPrize)}</span>
                      )}
                      {g.wonGames > 0 && g.unsettledGames > 0 && (
                        <small>미확정 {g.unsettledGames}게임</small>
                      )}
                    </span>
                    <ChevronDown size={18} />
                  </button>
                  <div id={"round-" + g.drawNo} hidden={!open}>
                    {open && (
                      <>
                        <OfficialNumbers draw={g.draw} round={g.drawNo} />
                        <div className="purchase-round-tickets">
                          {g.tickets.map((t) => games(t))}
                        </div>
                      </>
                    )}
                  </div>
                </section>
              );
            })}
            <Pagination
              {...list.data}
              unit="회차"
              onChange={(n) => setFilter("page", String(n))}
            />
          </div>
        ))
      )}
      {entry && (
        <PurchaseEntry
          key="new"
          seed={state?.seed}
          close={() => overlay(null, undefined, true)}
          openTicket={(id, saved) => overlay("ticket", id, true, saved)}
        />
      )}
      {ticketId && (!selected || !editing) && (
        <Dialog
          title={selected ? "제" + selected.drawNo + "회 내 복권" : "내 복권"}
          close={() => overlay(null, undefined, true)}
          className="purchase-detail"
        >
          {selection.error ? (
            <ErrorBox error={selection.error} />
          ) : !selected ? (
            <Loading />
          ) : (
            <>
              <p className="datechip">
                {dateLabel(selected.drawDate)} 추첨{" "}
                {state?.saved === ticketId && (
                  <span role="status" className="receipt-saved">
                    저장 완료
                  </span>
                )}
              </p>
              <div className="receipt-total">
                <strong>
                  구매 {detailTotal}게임
                  {detailWon > 0 ? " · 당첨 " + detailWon + "게임" : ""}
                </strong>
                <span>
                  {selected.unsettledGames === detailTotal
                    ? selected.results[0].label
                    : "확정 " + money(selected.confirmedPrize)}
                  {selected.unsettledGames > 0
                    ? " · 미확정 " + selected.unsettledGames + "게임"
                    : ""}
                </span>
              </div>
              <OfficialNumbers
                draw={selection.data!.draw}
                round={selected.drawNo}
              />
              <div
                className="filter-chips receipt-chips"
                role="group"
                aria-label="이 복권 결과"
              >
                {[
                  ["", "전체 " + detailTotal],
                  ["won", "당첨 확정 " + detailWon],
                  ["unsettled", "미확정 " + selected.unsettledGames],
                ].map(([v, l]) => (
                  <button
                    key={v}
                    className="filter-chip"
                    aria-pressed={receiptFilter === v}
                    onClick={() => setReceiptFilter(v)}
                  >
                    {l}
                  </button>
                ))}
              </div>
              {detailIndexes.length ? (
                games({ ...selected, matchingIndexes: detailIndexes }, true)
              ) : (
                <p className="receipt-empty">이 조건에 맞는 게임이 없습니다.</p>
              )}
              <details className="ticket-manage">
                <summary>복권 관리</summary>
                <div className="inline">
                  <button
                    className="button subtle"
                    onClick={() => overlay("edit", selected.id, true)}
                  >
                    복권 수정
                  </button>
                  <button
                    className="button subtle danger"
                    disabled={action.busy}
                    onClick={() => {
                      if (confirm("이 복권과 게임 기록을 삭제할까요?"))
                        void action.run(async () => {
                          await api("/purchases/" + selected.id, "DELETE");
                          refresh();
                          if (
                            list.data?.groups.length === 1 &&
                            list.data.groups[0].tickets.length === 1 &&
                            page > 1
                          ) {
                            const p = new URLSearchParams(params);
                            p.delete("ticket");
                            p.set("page", String(page - 1));
                            setParams(p, { replace: true });
                          } else overlay(null, undefined, true);
                          toast("복권을 삭제했습니다.");
                        });
                    }}
                  >
                    복권 삭제
                  </button>
                </div>
              </details>
              <div className="form-footer receipt-footer">
                <button
                  className="button subtle"
                  onClick={() => overlay(null, undefined, true)}
                >
                  목록으로
                </button>
                <button
                  className="button primary"
                  onClick={() => overlay("entry", undefined, true)}
                >
                  한 장 더 등록
                </button>
              </div>
            </>
          )}
        </Dialog>
      )}
      {ticketId && selected && editing && (
        <PurchaseEntry
          key={selected.id}
          ticket={selected}
          close={() => overlay("ticket", selected.id, true)}
          openTicket={(id, saved) => overlay("ticket", id, true, saved)}
        />
      )}
      {history && (
        <HistoryDialog
          numbers={history.numbers}
          description={history.description}
          close={() => setHistory(null)}
        />
      )}
    </>
  );
}
