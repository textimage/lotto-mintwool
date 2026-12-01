import test from "node:test";
import assert from "node:assert/strict";
import { generateNumbers, validateNumbers } from "../shared/domain.js";
import { generateCombinations } from "../shared/generator.js";

const excludeOutside = (pool: number[]) =>
  Array.from({ length: 45 }, (_, i) => i + 1).filter((n) => !pool.includes(n));

test("random games are sorted, distinct and honor fixed and excluded numbers", () => {
  const input = { count: 20, included: [22, 7], excluded: [13, 1, 3] };
  const copy = structuredClone(input);
  const result = generateCombinations(input);
  assert.equal(result.games.length, 20);
  assert.equal(new Set(result.games.map((g) => g.join(","))).size, 20);
  assert.deepEqual(input, copy);
  assert.deepEqual(result.metadata.options.included, [7, 22]);
  assert.deepEqual(result.metadata.options.excluded, [1, 3, 13]);
  for (const [i, game] of result.games.entries()) {
    assert.deepEqual(game, validateNumbers(game));
    assert.ok(game.includes(7) && game.includes(22));
    assert.ok(game.every((n) => !input.excluded.includes(n)));
    assert.equal(result.details[i].oddCount, game.filter((n) => n % 2).length);
    assert.equal(
      result.details[i].rangeCounts.reduce((a, b) => a + b),
      6,
    );
  }
  input.included.push(8);
  assert.deepEqual(result.metadata.options.included, [7, 22]);
  assert.equal(generateCombinations().games.length, 5);
  assert.equal(generateCombinations().metadata.possibleCombinations, 8145060);
});

test("every ordered pair of distinct games has one equally likely sequence of indices", () => {
  const pool = [1, 2, 3, 4, 5, 10, 26, 45];
  const input = {
    included: pool.slice(0, 5),
    excluded: excludeOutside(pool),
    count: 2,
  };
  const pairs: string[] = [];
  for (let first = 0; first < 3; first++) {
    for (let second = 0; second < 2; second++) {
      const slots = [first, second];
      const result = generateCombinations(input, (limit) => {
        assert.equal(limit, slots.length + 1);
        return slots.shift()!;
      });
      assert.deepEqual(slots, []);
      assert.equal(result.metadata.possibleCombinations, 3);
      pairs.push(result.games.map((game) => game[5]).join(","));
    }
  }
  assert.deepEqual(pairs.sort(), [
    "10,26",
    "10,45",
    "26,10",
    "26,45",
    "45,10",
    "45,26",
  ]);
});

test("a small pool can be exhausted without retries, even at either end of the range", () => {
  const fixed = [2, 10, 20, 32];
  const available = [1, 7, 33, 40, 45];
  const excluded = excludeOutside([...fixed, ...available]);
  const expected = available
    .flatMap((a, i) =>
      available
        .slice(i + 1)
        .map((b) => [...fixed, a, b].sort((x, y) => x - y).join(",")),
    )
    .sort();
  for (const chooseIndex of [() => 0, (limit: number) => limit - 1]) {
    const result = generateCombinations(
      { included: fixed, excluded, count: expected.length },
      chooseIndex,
    );
    assert.equal(result.metadata.possibleCombinations, 10);
    assert.deepEqual(
      result.games.map((game) => game.join(",")).sort(),
      expected,
    );
  }
  assert.throws(
    () => generateCombinations({ included: fixed, excluded, count: 11 }),
    /최대 10게임/,
  );
  assert.deepEqual(
    generateCombinations({ count: 1, included: [45, 33, 7, 1, 20, 10] }, () =>
      assert.fail("only one possible game"),
    ).games,
    [[1, 7, 10, 20, 33, 45]],
  );
});

test("invalid constraints and out-of-range random sources fail clearly", () => {
  assert.throws(() => generateCombinations({ algorithm: "hot" }), /무작위/);
  for (const count of [0, 21, 1.5, NaN])
    assert.throws(() => generateCombinations({ count }), /1~20/);
  for (const included of [[1, 1], [0], [46], [1.2], [1, 2, 3, 4, 5, 6, 7]])
    assert.throws(() => generateCombinations({ included }));
  assert.throws(
    () => generateCombinations({ included: [7], excluded: [7] }),
    /겹칠/,
  );
  assert.throws(
    () => generateCombinations({ excluded: excludeOutside([1, 2, 3, 4, 5]) }),
    /부족/,
  );
  for (const pick of [
    () => -1,
    () => NaN,
    () => 0.5,
    (limit: number) => limit,
  ]) {
    assert.throws(() => generateCombinations({ count: 1 }, pick), /난수/);
  }
  for (const value of [0, 0.5, 0.999999]) {
    assert.deepEqual(
      generateNumbers(5, [7], [1], () => value),
      generateCombinations({ included: [7], excluded: [1] }, (limit) =>
        Math.floor(value * limit),
      ).games,
    );
  }
});
