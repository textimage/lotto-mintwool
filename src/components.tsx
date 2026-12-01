import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  X,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  CircleAlert,
  Dices,
  Grid3X3,
  Target,
} from "lucide-react";
import { dateLabel, money } from "./lib";
import {
  gameLabel,
  type GameResult,
  type PurchaseGame,
  type TicketView,
} from "../shared/domain";

export function Ball({
  number,
  dim = false,
  small = false,
  marked = false,
}: {
  number: number;
  dim?: boolean;
  small?: boolean;
  marked?: boolean;
}) {
  return (
    <span
      className={`ball ball-${Math.ceil(number / 10)}${dim ? " dim" : ""}${small ? " small" : ""}${marked ? " marked" : ""}`}
      aria-label={`${number}${marked ? " 일치" : ""}`}
    >
      {number}
    </span>
  );
}
export function Numbers({
  numbers,
  bonus,
  matched,
  small = false,
}: {
  numbers: number[];
  bonus?: number;
  matched?: number[];
  small?: boolean;
}) {
  return (
    <div className={"numbers" + (small ? " compact" : "")}>
      {numbers.map((n) => (
        <Ball
          key={n}
          number={n}
          dim={matched !== undefined && !matched.includes(n)}
          marked={matched?.includes(n)}
          small={small}
        />
      ))}
      {bonus !== undefined && (
        <>
          <span
            className="bonus-plus"
            aria-label="보너스 번호"
            title="보너스 번호"
          >
            +
          </span>
          <Ball number={bonus} small={small} />
        </>
      )}
    </div>
  );
}
export function PageTitle({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        <h1>{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </div>
  );
}
export function Empty({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Dices size={28} />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
      {children}
    </div>
  );
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <LoaderCircle className="spin" size={22} /> 기록을 불러오는 중입니다.
    </div>
  );
}
export function ErrorBox({ error }: { error: string }) {
  return (
    <div className="error-box" role="alert">
      <CircleAlert size={18} />
      {error}
    </div>
  );
}
export function Dialog({
  title,
  description,
  children,
  close,
  className = "",
}: {
  title: string;
  description?: string;
  children: ReactNode;
  close: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected)
        previousFocus.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={"dialog " + className}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target !== ref.current || !ref.current) return;
        const bounds = ref.current.getBoundingClientRect();
        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        )
          close();
      }}
    >
      <div className="dialog-inner">
        <div className="dialog-heading">
          <div>
            <h2 id={id}>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <button className="icon-button" aria-label="닫기" onClick={close}>
            <X size={22} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function NumberInput({
  value,
  onChange,
  showHint = true,
}: {
  value: string;
  onChange: (value: string) => void;
  showHint?: boolean;
}) {
  const [grid, setGrid] = useState(false);
  const id = useId();
  const selected = value
    .split(/[\s,;]+/)
    .filter((v) => /^\d+$/.test(v))
    .map(Number);
  function toggle(n: number) {
    const next = selected.includes(n)
      ? selected.filter((v) => v !== n)
      : selected.length < 6
        ? [...selected, n]
        : selected;
    onChange(next.sort((a, b) => a - b).join(", "));
  }
  return (
    <div className="number-input">
      <label htmlFor={id} className="number-input-label">
        <span>번호 6개</span>{" "}
        <span className="field-hint">1~45 · 중복 없이</span>
      </label>
      <div className="input-with-button">
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="4 5 25 28 32 42"
          inputMode="text"
          aria-describedby={showHint ? id + "-hint" : undefined}
          autoComplete="off"
        />
        <button
          type="button"
          className="button subtle"
          aria-expanded={grid}
          onClick={() => setGrid(!grid)}
        >
          <Grid3X3 size={17} />
          <span>번호판</span>
        </button>
      </div>
      {showHint && (
        <p id={id + "-hint"} className="field-hint number-input-hint">
          공백 또는 쉼표로 구분해 입력하세요.
        </p>
      )}
      {grid && <NumberGrid selected={selected} toggle={toggle} />}
    </div>
  );
}
export function NumberGrid({
  selected,
  toggle,
}: {
  selected: number[];
  toggle: (n: number) => void;
}) {
  return (
    <div className="number-grid">
      {Array.from({ length: 45 }, (_, i) => i + 1).map((n) => (
        <button
          type="button"
          key={n}
          aria-label={`${n}번 ${selected.includes(n) ? "선택 해제" : "선택"}`}
          aria-pressed={selected.includes(n)}
          disabled={!selected.includes(n) && selected.length >= 6}
          className={selected.includes(n) ? "selected" : ""}
          onClick={() => toggle(n)}
        >
          {n}
        </button>
      ))}
    </div>
  );
}
export function Badge({ result }: { result: GameResult }) {
  return (
    <span className={"badge status-" + result.status}>{result.label}</span>
  );
}
export function HistoryButton({
  label,
  onOpen,
}: {
  label: string;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className="button subtle history-button"
      aria-label={label + " 당첨이력"}
      aria-haspopup="dialog"
      onClick={(event) => {
        event.currentTarget.focus({ preventScroll: true });
        onOpen();
      }}
    >
      <Target size={15} aria-hidden="true" />
      당첨이력
    </button>
  );
}
export function TicketCard({
  ticket,
  actions,
  showRound = true,
  renderGameActions,
  onHistory,
}: {
  ticket: TicketView;
  actions?: ReactNode;
  showRound?: boolean;
  renderGameActions?: (game: PurchaseGame, index: number) => ReactNode;
  onHistory: (numbers: number[], label: string) => void;
}) {
  const [manage, setManage] = useState(false);
  const visible = ticket.matchingIndexes ?? ticket.games.map((_, i) => i);
  const [chosen, setChosen] = useState(visible[0]);
  const gameIndex = visible.includes(chosen) ? chosen : visible[0];
  return (
    <article
      className="card ticket-card"
      id={"ticket-" + ticket.id}
      tabIndex={-1}
    >
      <div className="ticket-heading">
        <div className="ticket-title">
          {showRound && (
            <>
              <span className="ticket-round">제 {ticket.drawNo}회</span>
              <span className="muted">{dateLabel(ticket.drawDate)}</span>
            </>
          )}
          {ticket.roundTicketIndex !== undefined && (
            <strong className="ticket-position">
              복권 {ticket.roundTicketIndex} ·{" "}
              {ticket.games.reduce((sum, g) => sum + g.quantity, 0)}게임
            </strong>
          )}
          <span className="source-pill">
            {ticket.source === "qr"
              ? "QR 등록"
              : ticket.source === "favorite"
                ? "보관 번호"
                : "직접 입력"}
          </span>
        </div>
        <button
          className="text-link manage-toggle"
          aria-expanded={manage}
          onClick={() => setManage(!manage)}
        >
          관리
        </button>
      </div>
      {manage && (
        <div className="ticket-management">
          <div className="management-buttons">{actions}</div>
          {renderGameActions && gameIndex !== undefined && (
            <div className="management-games">
              <select
                aria-label="관리할 게임"
                value={gameIndex}
                onChange={(e) => setChosen(Number(e.target.value))}
              >
                {visible.map((i) => (
                  <option value={i} key={i}>
                    {gameLabel(i)}게임 · {ticket.games[i].numbers.join(" ")}
                  </option>
                ))}
              </select>
              <div className="management-buttons">
                {renderGameActions(ticket.games[gameIndex], gameIndex)}
              </div>
            </div>
          )}
        </div>
      )}
      <div className="ticket-games">
        {visible.map((i) => {
          const game = ticket.games[i],
            result = ticket.results[i],
            known = result.status !== "pending" && result.status !== "missing";
          const label = [
            `제${ticket.drawNo}회`,
            ticket.roundTicketIndex !== undefined
              ? `복권 ${ticket.roundTicketIndex}`
              : "",
            gameLabel(i) + "게임",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <div className="ticket-game-entry" key={game.id ?? i}>
              <div className="ticket-game scan-row">
                <span className="game-index">{gameLabel(i)}</span>
                <Numbers
                  numbers={game.numbers}
                  matched={known ? result.matchedNumbers : undefined}
                  small
                />
                <div className="game-outcome">
                  <Badge result={result} />
                  {result.prizeTotal !== null && (
                    <strong>{money(result.prizeTotal)}</strong>
                  )}
                </div>
                {(known || game.quantity > 1) && (
                  <small className="match-note">
                    {game.quantity > 1 && (
                      <span>
                        ×{game.quantity}
                        {known && " · "}
                      </span>
                    )}
                    {known && `본번호 ${result.matchedNumbers.length}개 일치`}
                    {result.bonusMatched ? " · 보너스 일치" : ""}
                    {result.rank && result.status !== "won"
                      ? " · " + result.rank + "등 조건 일치"
                      : ""}
                  </small>
                )}
                <HistoryButton
                  label={label}
                  onOpen={() => onHistory(game.numbers, label)}
                />
              </div>
            </div>
          );
        })}
      </div>
      {ticket.memo && (
        <div className="ticket-footer">
          <span className="ticket-memo">{ticket.memo}</span>
        </div>
      )}
    </article>
  );
}
export function Pagination({
  page,
  total,
  pageSize,
  onChange,
  unit = "건",
}: {
  page: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
  unit?: string;
}) {
  if (total <= pageSize) return null;
  const last = Math.ceil(total / pageSize);
  return (
    <div className="pagination">
      <button
        className="button subtle"
        aria-label="이전 페이지"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        <ChevronLeft size={17} />
      </button>
      <span>
        {page} / {last} 페이지 · {total.toLocaleString()}
        {unit}
      </span>
      <button
        className="button subtle"
        aria-label="다음 페이지"
        disabled={page >= last}
        onClick={() => onChange(page + 1)}
      >
        <ChevronRight size={17} />
      </button>
    </div>
  );
}
