import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  Plus,
  Heart,
  Ticket,
  Pencil,
  Trash2,
  Copy,
  Coins,
  Target,
  ArrowRight,
  LoaderCircle,
} from "lucide-react";
import {
  parseNumbers,
  favoriteLabel,
  type Favorite,
  type Draw,
  type TicketView,
  type RoundSummary,
} from "../../shared/domain";
import {
  api,
  dateLabel,
  money,
  useApi,
  useApp,
  useAction,
  syncPollingInterval,
  type Meta,
} from "../lib";
import {
  PageTitle,
  Numbers,
  Empty,
  Loading,
  ErrorBox,
  Dialog,
  NumberInput,
} from "../components";
import { HistoryDialog } from "../history";
import { roundOutcome } from "./purchases";

interface DashboardData {
  month: string;
  latest: Draw | null;
  currentPurchase: RoundSummary | null;
  lastPurchase: RoundSummary | null;
  nextRound: number;
  nextDate: string;
  confirmedPrize: number;
  totalGames: number;
  unsettledGames: number;
  wonGames: number;
  settledGames: number;
  recent: TicketView[];
  favoriteCount: number;
  coverage: Meta["coverage"];
  latestJob: Meta["latestJob"];
}
export function Dashboard() {
  const [month, setMonth] = useState(
    new Date().toLocaleDateString("en-CA", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
    }),
  );
  const { data, loading, error } = useApi<DashboardData>(
    "/dashboard?month=" + month,
    syncPollingInterval,
  );
  return (
    <>
      <PageTitle title="홈">
        <Link to="/purchases?entry=1" className="button primary">
          <Plus size={18} />
          복권 등록
        </Link>
      </PageTitle>
      {error && <ErrorBox error={error} />}
      {!data && loading ? (
        <Loading />
      ) : (
        data && (
          <>
            <section className="home-personal" aria-label="내 복권 현황">
              <div className="card home-current">
                <span className="home-label">이번 구매 회차</span>
                <h2>제{data.nextRound}회</h2>
                <p>
                  {dateLabel(data.nextDate)} 추첨
                  {!data.currentPurchase ? " · 0장" : ""}
                </p>
                {data.currentPurchase ? (
                  <Link
                    className="text-link"
                    to={"/purchases?drawNo=" + data.nextRound}
                  >
                    복권 {data.currentPurchase.ticketCount}장 · 구매{" "}
                    {data.currentPurchase.purchasedGames}게임{" "}
                    <ArrowRight size={15} />
                  </Link>
                ) : (
                  <Link className="text-link" to="/purchases?entry=1">
                    {data.lastPurchase ? "이번 회차 복권 등록" : "첫 복권 등록"}{" "}
                    <ArrowRight size={15} />
                  </Link>
                )}
              </div>
              <div className="card home-last">
                <span className="home-label">
                  최근 내 결과
                  {data.lastPurchase &&
                    " · 제" + data.lastPurchase.drawNo + "회"}
                </span>
                {data.lastPurchase ? (
                  <>
                    <h2>{roundOutcome(data.lastPurchase)}</h2>
                    <p>
                      {data.lastPurchase.unsettledGames <
                      data.lastPurchase.purchasedGames
                        ? "확정 " +
                          money(data.lastPurchase.confirmedPrize) +
                          " · "
                        : ""}
                      구매 {data.lastPurchase.purchasedGames}게임
                      {data.lastPurchase.unsettledGames > 0
                        ? " · 미확정 " +
                          data.lastPurchase.unsettledGames +
                          "게임"
                        : ""}
                    </p>
                    <Link
                      className="text-link"
                      to={"/purchases?drawNo=" + data.lastPurchase.drawNo}
                    >
                      내 결과 보기 <ArrowRight size={15} />
                    </Link>
                  </>
                ) : (
                  <>
                    <h2>아직 추첨 결과가 없어요</h2>
                    <p>등록한 복권은 추첨 후 여기서 확인할 수 있어요.</p>
                    <Link className="text-link" to="/purchases">
                      내 복권 보기 <ArrowRight size={15} />
                    </Link>
                  </>
                )}
              </div>
            </section>
            <section className="card latest-card">
              <div className="section-top">
                <div className="inline">
                  <span className="live-dot" />
                  최근 공식 추첨 결과
                </div>
                {data.latest && (
                  <Link className="text-link" to="/draws">
                    전체 회차 <ArrowUpRight size={15} />
                  </Link>
                )}
              </div>
              {data.latest ? (
                <div className="latest-body">
                  <div className="latest-draw">
                    <div className="draw-heading">
                      <div>
                        <span className="draw-round">
                          제 {data.latest.drawNo}회
                        </span>
                        <span className="muted">
                          {dateLabel(data.latest.drawDate)} 추첨
                        </span>
                      </div>
                      <span className="badge neutral">
                        {data.latest.status === "complete"
                          ? "집계 완료"
                          : "당첨금 집계 중"}
                      </span>
                    </div>
                    <Numbers
                      numbers={data.latest.numbers}
                      bonus={data.latest.bonusNumber}
                    />
                  </div>
                  <div className="latest-prize">
                    <div>
                      <span className="muted">1등 게임당 당첨금</span>
                      <strong>
                        {data.latest.status !== "complete"
                          ? "집계 중"
                          : data.latest.ranks[0].numWinners === 0
                            ? "당첨자 없음"
                            : money(data.latest.ranks[0].prizePerGame)}
                      </strong>
                    </div>
                    <div>
                      <span className="muted">1등 당첨 게임</span>
                      <strong>
                        {data.latest.ranks[0].numWinners ?? "—"}
                        <small>게임</small>
                      </strong>
                    </div>
                  </div>
                </div>
              ) : (
                <Empty
                  title="첫 회차를 가져오는 중이에요"
                  text="설정에서 수집 진행 상황을 확인할 수 있습니다."
                >
                  <Link className="button subtle" to="/settings">
                    데이터 수집 확인 <ArrowRight size={16} />
                  </Link>
                </Empty>
              )}
            </section>
            <div className="section-heading month-heading">
              <div>
                <h2>이번 달의 기록</h2>
                <p>추첨일 기준 · 당첨금은 세전 금액입니다.</p>
              </div>
              <label className="month-control">
                <span className="sr-only">집계 월</span>
                <input
                  type="month"
                  value={month}
                  onChange={(e) => {
                    if (e.target.value) setMonth(e.target.value);
                  }}
                />
              </label>
            </div>
            <div className="summary-grid">
              <Summary
                label="구매 게임"
                value={`${data.totalGames.toLocaleString()}게임`}
                sub="같은 조합의 구매 수량 포함"
                icon={<Ticket size={20} />}
              />
              <Summary
                label="확정 당첨금"
                value={
                  data.totalGames > 0 && data.unsettledGames === data.totalGames
                    ? "미확정"
                    : money(data.confirmedPrize)
                }
                sub={`당첨 ${data.wonGames}개 · 미확정 ${data.unsettledGames}개`}
                icon={<Coins size={20} />}
                accent
              />
              <Summary
                label="당첨 게임"
                value={`${data.wonGames.toLocaleString()}게임`}
                sub="금액이 확정된 당첨 게임"
                icon={<Heart size={20} />}
              />
              <Summary
                label="당첨 비율"
                value={
                  data.settledGames
                    ? ((data.wonGames / data.settledGames) * 100).toFixed(1) +
                      "%"
                    : "—"
                }
                sub={`결과 확정 ${data.settledGames}개 기준`}
                icon={<Target size={20} />}
              />
            </div>
          </>
        )
      )}
    </>
  );
}
function Summary({
  label,
  value,
  sub,
  icon,
  accent = false,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <div className={"card summary-card" + (accent ? " accent" : "")}>
      <div className="summary-label">
        {label}
        <span>{icon}</span>
      </div>
      <strong>{value}</strong>
      <p>{sub}</p>
    </div>
  );
}

export function Favorites() {
  const navigate = useNavigate();
  const [selected, setSelected] = useState<string[]>([]);
  function register(items: Favorite[]) {
    if (items.length > 100) {
      toast("복권 한 장에 최대 100줄을 선택할 수 있습니다.", true);
      return;
    }
    navigate("/purchases?entry=1", {
      state: {
        seed: {
          games: items.map((f) => f.numbers),
          fromFavorites: true,
          favoriteId: items.length === 1 ? items[0].id : undefined,
        },
      },
    });
  }
  const { data, loading, error } = useApi<{ favorites: Favorite[] }>(
    "/favorites",
  );
  const [edit, setEdit] = useState<Favorite | "new" | null>(null);
  const [history, setHistory] = useState<Favorite | null>(null);
  const { refresh, toast } = useApp();
  const action = useAction();
  return (
    <>
      <PageTitle
        eyebrow="MY NUMBERS"
        title="보관 번호"
        description="마음에 드는 조합을 보관하고, 필요할 때 구매 기록에 담으세요."
      >
        {!!data?.favorites.length && (
          <button
            className="button subtle"
            disabled={!data.favorites.some((f) => selected.includes(f.id))}
            onClick={() =>
              register(data.favorites.filter((f) => selected.includes(f.id)))
            }
          >
            선택한 조합 등록
            {selected.length ? " (" + selected.length + ")" : ""}
          </button>
        )}
        <button className="button primary" onClick={() => setEdit("new")}>
          <Plus size={18} />
          번호 추가
        </button>
      </PageTitle>
      {error && <ErrorBox error={error} />}
      {loading && !data ? (
        <Loading />
      ) : (
        data &&
        (data.favorites.length ? (
          <div className="favorite-list">
            {data.favorites.map((favorite) => (
              <article className="card favorite-card" key={favorite.id}>
                <div className="favorite-pick">
                  <input
                    type="checkbox"
                    aria-label={favoriteLabel(favorite) + " 선택"}
                    checked={selected.includes(favorite.id)}
                    onChange={(e) =>
                      setSelected((prev) =>
                        e.target.checked
                          ? [...prev, favorite.id]
                          : prev.filter((id) => id !== favorite.id),
                      )
                    }
                  />
                  <Numbers numbers={favorite.numbers} small />
                </div>
                {favorite.name && (
                  <div className="favorite-heading">
                    <h2 title={favorite.name}>{favorite.name}</h2>
                  </div>
                )}
                {favorite.memo && (
                  <p className="favorite-memo">{favorite.memo}</p>
                )}
                <div className="favorite-actions">
                  <button
                    className="button subtle"
                    aria-label={favoriteLabel(favorite) + " 당첨이력"}
                    onClick={(event) => {
                      event.currentTarget.focus({ preventScroll: true });
                      setHistory(favorite);
                    }}
                  >
                    <Target size={16} />
                    당첨이력
                  </button>
                  <button
                    className="button primary-soft"
                    disabled={action.busy}
                    aria-label={favoriteLabel(favorite) + " 복권 등록"}
                    onClick={() => register([favorite])}
                  >
                    <Copy size={16} />
                    복권 등록
                  </button>
                  <button
                    className="icon-button"
                    aria-label={favoriteLabel(favorite) + " 수정"}
                    onClick={() => setEdit(favorite)}
                  >
                    <Pencil size={17} />
                  </button>
                  <button
                    className="icon-button danger"
                    disabled={action.busy}
                    aria-label={favoriteLabel(favorite) + " 삭제"}
                    onClick={() => {
                      if (
                        confirm(
                          "이 고정 조합을 삭제할까요? 기존 구매 기록은 유지됩니다.",
                        )
                      )
                        void action.run(async () => {
                          await api("/favorites/" + favorite.id, "DELETE");
                          setSelected((prev) =>
                            prev.filter((id) => id !== favorite.id),
                          );
                          refresh();
                          toast("조합을 삭제했습니다.");
                        });
                    }}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <section className="card">
            <Empty
              title="아직 보관한 조합이 없어요"
              text="번호만 입력해도 저장할 수 있어요. 이름과 메모는 선택입니다."
            >
              <button className="button primary" onClick={() => setEdit("new")}>
                <Plus size={17} />
                번호 추가
              </button>
            </Empty>
          </section>
        ))
      )}
      {edit && (
        <FavoriteForm
          favorite={edit === "new" ? undefined : edit}
          close={() => setEdit(null)}
        />
      )}
      {history && (
        <HistoryDialog
          key={history.id}
          numbers={history.numbers}
          description={favoriteLabel(history)}
          close={() => setHistory(null)}
        />
      )}
    </>
  );
}
export function FavoriteForm({
  favorite,
  numbers,
  close,
}: {
  favorite?: Favorite;
  numbers?: number[];
  close: () => void;
}) {
  const [name, setName] = useState(favorite?.name ?? "");
  const [chosen, setChosen] = useState(
    (favorite?.numbers ?? numbers ?? []).join(", "),
  );
  const [memo, setMemo] = useState(favorite?.memo ?? "");
  const { refresh, toast } = useApp();
  const action = useAction();
  function submit(e: FormEvent) {
    e.preventDefault();
    void action.run(async () => {
      await api(
        "/favorites" + (favorite ? "/" + favorite.id : ""),
        favorite ? "PUT" : "POST",
        { name, numbers: parseNumbers(chosen), memo },
      );
      refresh();
      toast("나의 번호에 저장했습니다.");
      close();
    });
  }
  return (
    <Dialog
      title={favorite ? "번호 수정" : "번호 추가"}
      description="회차 없이 보관하는 고정 번호입니다."
      close={close}
    >
      <form onSubmit={submit} className="form-stack">
        <NumberInput value={chosen} onChange={setChosen} />
        <label>
          조합 이름 <span className="field-hint">선택</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            placeholder="예: 매주 함께하는 번호"
          />
        </label>
        <label>
          메모 <span className="field-hint">선택</span>
          <textarea
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            rows={3}
            maxLength={2000}
            placeholder="이 조합을 고른 이유를 적어보세요."
          />
        </label>
        {action.error && <ErrorBox error={action.error} />}
        <div className="form-footer">
          <button className="button subtle" type="button" onClick={close}>
            취소
          </button>
          <button className="button primary" disabled={action.busy}>
            {action.busy && <LoaderCircle className="spin" size={16} />}조합
            저장
          </button>
        </div>
      </form>
    </Dialog>
  );
}
