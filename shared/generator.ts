export const GENERATION_RANGES = ["1~10", "11~20", "21~30", "31~40", "41~45"];

interface GenerationOptions {
  algorithm?: string;
  count?: number;
  included?: number[];
  excluded?: number[];
}

// Each valid game corresponds to one index in the sorted list of combinations.
function combinationCount(poolSize: number, take: number): number {
  if (take > poolSize) return 0;
  let count = 1;
  for (let i = 1; i <= take; i++) {
    count = (count * (poolSize - i + 1)) / i;
  }
  return count;
}

function combinationAt(pool: number[], take: number, index: number): number[] {
  const numbers: number[] = [];
  for (let i = 0; i < pool.length && numbers.length < take; i++) {
    const withCurrent = combinationCount(
      pool.length - i - 1,
      take - numbers.length - 1,
    );
    if (index < withCurrent) numbers.push(pool[i]);
    else index -= withCurrent;
  }
  return numbers;
}

export function generateCombinations(
  input: GenerationOptions = {},
  randomIndex: (limit: number) => number = (limit) =>
    Math.floor(Math.random() * limit),
) {
  if (input.algorithm !== undefined && input.algorithm !== "random")
    throw new Error("무작위 생성만 사용할 수 있습니다.");
  const count = input.count ?? 5;
  if (!Number.isInteger(count) || count < 1 || count > 20)
    throw new Error("1~20게임을 생성할 수 있습니다.");
  const included = [...(input.included ?? [])].sort((a, b) => a - b);
  const excluded = [...(input.excluded ?? [])].sort((a, b) => a - b);
  for (const numbers of [included, excluded]) {
    if (
      !numbers.every((n) => Number.isInteger(n) && n >= 1 && n <= 45) ||
      new Set(numbers).size !== numbers.length
    )
      throw new Error("포함·제외 번호는 중복 없는 1~45의 숫자여야 합니다.");
  }
  if (included.length > 6 || included.some((n) => excluded.includes(n)))
    throw new Error("포함 번호는 최대 6개이며 제외 번호와 겹칠 수 없습니다.");
  if (45 - excluded.length < 6)
    throw new Error("선택할 수 있는 번호가 부족합니다.");

  const pool = Array.from({ length: 45 }, (_, i) => i + 1).filter(
    (n) => !included.includes(n) && !excluded.includes(n),
  );
  const take = 6 - included.length;
  const possibleCombinations = combinationCount(pool.length, take);
  if (count > possibleCombinations)
    throw new Error(
      `조건에 맞는 조합은 최대 ${possibleCombinations.toLocaleString("ko-KR")}게임입니다. 게임 수를 줄이거나 포함·제외 번호를 수정해 주세요.`,
    );

  // Partial Fisher–Yates shuffle of the indices. Store only the slots that move.
  const swaps = new Map<number, number>();
  const games: number[][] = [];
  for (let i = 0; i < count; i++) {
    const remaining = possibleCombinations - i;
    const slot = remaining === 1 ? 0 : randomIndex(remaining);
    if (!Number.isInteger(slot) || slot < 0 || slot >= remaining)
      throw new Error("난수가 선택 범위를 벗어났습니다.");
    const index = swaps.get(slot) ?? slot;
    const last = remaining - 1;
    swaps.set(slot, swaps.get(last) ?? last);
    const game = [...included, ...combinationAt(pool, take, index)];
    games.push(game.sort((a, b) => a - b));
  }

  return {
    games,
    details: games.map((numbers) => ({
      oddCount: numbers.filter((n) => n % 2).length,
      rangeCounts: GENERATION_RANGES.map(
        (_, i) => numbers.filter((n) => Math.floor((n - 1) / 10) === i).length,
      ),
    })),
    // Keep the random response readable by clients opened before the update.
    metadata: {
      options: {
        algorithm: "random" as const,
        count,
        included,
        excluded,
        span: null,
        balance: null,
        scoreWeights: null,
      },
      analysis: null,
      numberScores: [],
      possibleCombinations,
    },
  };
}

export type GenerationResult = ReturnType<typeof generateCombinations>;
