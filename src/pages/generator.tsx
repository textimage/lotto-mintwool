import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Copy, Dices, Heart, LoaderCircle } from "lucide-react";
import {
  GENERATION_RANGES,
  type GenerationResult,
} from "../../shared/generator";
import { api, useAction, useApp } from "../lib";
import {
  Empty,
  ErrorBox,
  HistoryButton,
  Numbers,
  PageTitle,
} from "../components";
import { FavoriteForm } from "./records";
import { HistoryDialog } from "../history";

function optionalNumbers(value: string): number[] {
  if (!value.trim()) return [];
  const pieces = value.trim().split(/[\s,;]+/);
  if (!pieces.every((p) => /^\d{1,2}$/.test(p)))
    throw new Error("포함·제외 번호는 공백 또는 쉼표로 구분해 주세요.");
  return pieces.map(Number);
}
export function GeneratorPage() {
  const navigate = useNavigate();
  const [selected, setSelected] = useState<number[]>([]);
  const [count, setCount] = useState(5);
  const [included, setIncluded] = useState("");
  const [excluded, setExcluded] = useState("");
  const [result, setResult] = useState<GenerationResult | null>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (result && resultHeading.current) {
      resultHeading.current.focus({ preventScroll: true });
      resultHeading.current.scrollIntoView({
        block: window.matchMedia("(max-width: 960px)").matches
          ? "start"
          : "nearest",
      });
    }
  }, [result]);
  const [save, setSave] = useState<number[] | null>(null);
  const [history, setHistory] = useState<{
    numbers: number[];
    index: number;
  } | null>(null);
  const action = useAction();
  const { toast } = useApp();
  const games = result?.games ?? [];
  function generate(event: FormEvent) {
    event.preventDefault();
    void action.run(async () => {
      const data = await api<GenerationResult>("/generate", "POST", {
        count,
        included: optionalNumbers(included),
        excluded: optionalNumbers(excluded),
      });
      setResult(data);
      setSelected(data.games.map((_, i) => i));
    });
  }
  return (
    <>
      <PageTitle
        title="번호 생성"
        description="1부터 45까지의 번호 중 여섯 개를 무작위로 뽑습니다."
      />
      <div className="generator-layout">
        <section className="card generator-form">
          <h2>무작위 생성</h2>
          <form onSubmit={generate} noValidate>
            <fieldset
              className="form-stack generator-fields"
              disabled={action.busy}
            >
              <label>
                생성할 게임 수
                <select
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                >
                  {[1, 3, 5, 10, 20].map((n) => (
                    <option key={n} value={n}>
                      {n}게임
                    </option>
                  ))}
                </select>
              </label>
              <details className="generation-settings">
                <summary>
                  포함·제외 번호 설정
                  {(included.trim() || excluded.trim()) && " · 입력됨"}
                </summary>
                <div className="generation-settings-body">
                  <label>
                    꼭 포함할 번호{" "}
                    <span className="field-hint">선택 · 최대 6개</span>
                    <input
                      value={included}
                      onChange={(e) => setIncluded(e.target.value)}
                      placeholder="예: 7, 21"
                    />
                  </label>
                  <label>
                    제외할 번호 <span className="field-hint">선택</span>
                    <input
                      value={excluded}
                      onChange={(e) => setExcluded(e.target.value)}
                      placeholder="예: 1, 2, 3"
                    />
                  </label>
                </div>
              </details>
              {action.error && <ErrorBox error={action.error} />}
              <button className="button primary full" disabled={action.busy}>
                {action.busy ? (
                  <LoaderCircle className="spin" size={18} />
                ) : (
                  <Dices size={18} />
                )}
                {games.length ? "새 조합 생성" : "번호 생성하기"}
              </button>
            </fieldset>
          </form>
        </section>
        <section className="card generated-results" aria-busy={action.busy}>
          <div className="section-top">
            <h2 ref={resultHeading} tabIndex={-1}>
              생성된 조합
            </h2>
            {!!games.length && (
              <button
                className="button primary-soft"
                disabled={!selected.length}
                onClick={() =>
                  navigate("/purchases?entry=1", {
                    state: {
                      seed: {
                        games: games.filter((_, i) => selected.includes(i)),
                      },
                    },
                  })
                }
              >
                선택 {selected.length}게임 복권 등록
              </button>
            )}
            {games.length > 0 && (
              <button
                className="text-link"
                disabled={action.busy}
                onClick={() =>
                  void action.run(async () => {
                    await navigator.clipboard.writeText(
                      games.map((g) => g.join(", ")).join("\n"),
                    );
                    toast(
                      "번호를 복사했습니다. 구매 기록에 붙여넣을 수 있어요.",
                    );
                  })
                }
              >
                <Copy size={15} />
                전체 복사
              </button>
            )}
          </div>
          {result ? (
            <>
              <p className="generation-context">
                가능한 조합{" "}
                {result.metadata.possibleCombinations.toLocaleString("ko-KR")}개
                중 {games.length}게임
                {result.metadata.options.included.length > 0 &&
                  " · 포함 " + result.metadata.options.included.join(", ")}
                {result.metadata.options.excluded.length > 0 &&
                  " · 제외 " + result.metadata.options.excluded.join(", ")}
              </p>
              <div className="generated-list">
                {games.map((numbers, i) => (
                  <article className="generated-game" key={numbers.join(",")}>
                    <div className="generated-row">
                      <label className="generated-pick">
                        <input
                          className="selection-box"
                          type="checkbox"
                          aria-label={i + 1 + "번째 조합 선택"}
                          checked={selected.includes(i)}
                          onChange={(e) =>
                            setSelected((prev) =>
                              e.target.checked
                                ? [...prev, i]
                                : prev.filter((v) => v !== i),
                            )
                          }
                        />
                        <span className="generated-index">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                      </label>
                      <Numbers numbers={numbers} />
                      <HistoryButton
                        label={`${i + 1}번째 조합`}
                        onOpen={() => setHistory({ numbers, index: i + 1 })}
                      />
                    </div>
                    <div className="generated-options">
                      <details className="generated-details">
                        <summary>
                          조합 정보 · 홀수 {result.details[i].oddCount} / 짝수{" "}
                          {6 - result.details[i].oddCount}
                        </summary>
                        <div className="generation-distribution">
                          {result.details[i].rangeCounts.map((value, range) => (
                            <span key={range}>
                              {GENERATION_RANGES[range]}{" "}
                              <strong>{value}개</strong>
                            </span>
                          ))}
                        </div>
                      </details>
                      <button
                        className="text-link"
                        aria-label={`${i + 1}번째 조합 보관 번호에 저장`}
                        onClick={() => setSave(numbers)}
                      >
                        <Heart size={15} aria-hidden="true" /> 번호 보관
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </>
          ) : (
            <Empty
              title="아직 생성한 조합이 없습니다"
              text="게임 수를 고른 뒤 번호 생성하기를 눌러 주세요."
            />
          )}
        </section>
      </div>
      {save && <FavoriteForm numbers={save} close={() => setSave(null)} />}
      {history && (
        <HistoryDialog
          numbers={history.numbers}
          description={`생성 조합 ${String(history.index).padStart(2, "0")}`}
          close={() => setHistory(null)}
        />
      )}
    </>
  );
}
