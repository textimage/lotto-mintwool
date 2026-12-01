import test from "node:test";
import assert from "node:assert/strict";
import { Store } from "../server/db.js";
import { Sources } from "../server/sources.js";
import { WinningShopService } from "../server/winning-shops.js";
import { draw } from "./fixtures.js";

test("published ranks survive partial responses, failures and repeated checks; online and repeated games retain their identity", async () => {
  const store = new Store(":memory:");
  const result = draw(1251);
  result.ranks[0].numWinners = 2;
  result.ranks[1].numWinners = 1;
  store.upsertDraw(result);
  const first = {
    draw: 1251,
    wnShpRnk: 1,
    shpNm: "묵동식품",
    shpAddr: "서울 중랑구 동일로 919 1층",
    rdnm: "서울 중랑구 동일로 919",
    ltShpId: "shop",
    atmtPsvYnTxt: "자동",
  };
  const online = {
    ...first,
    wnShpRnk: 2,
    shpNm: "인터넷 복권판매사이트",
    ltShpId: "51100000",
    shpAddr: "동행복권(dhlottery.co.kr)",
  };
  let rows = [first, { ...first, atmtPsvYnTxt: "수동" }];
  let failure = false,
    calls = 0;
  let time = Date.parse(result.drawDate + "T21:00:00+09:00");
  const sources = new Sources(async (url) => {
    calls++;
    assert.match(String(url), /srchLtEpsd=1251/);
    if (failure) throw new Error("offline");
    return Response.json({ data: { list: rows, total: rows.length } });
  }, 0);
  try {
    const service = new WinningShopService(
      store,
      sources,
      () => new Date(time),
    );
    const [a, b] = await Promise.all([
      service.get(result),
      service.get(result),
    ]);
    assert.deepEqual(a, b);
    assert.equal(calls, 1);
    assert.deepEqual(
      a.ranks.map((r) => r.complete),
      [true, false],
    );
    assert.equal(a.ranks[0].shops[0].games, 2);
    assert.deepEqual(a.ranks[0].shops[0].methods, ["자동", "수동"]);
    assert.equal(a.ranks[0].shops[0].online, false);
    assert.equal(a.ranks[0].shops[0].mapQuery, "서울 중랑구 동일로 919");
    await service.get(result);
    assert.equal(calls, 1);
    time += 15 * 60000;
    failure = true;
    const failed = await service.get(result);
    assert.equal(failed.failed, true);
    assert.deepEqual(failed.ranks[0], a.ranks[0]);
    time += 15 * 60000;
    failure = false;
    rows = [online];
    await service.refreshRecent();
    const reopened = new WinningShopService(
      store,
      sources,
      () => new Date(time),
    );
    const final = await reopened.get(result);
    assert.deepEqual(
      final.ranks.map((r) => r.complete),
      [true, true],
    );
    assert.equal(final.ranks[1].shops[0].online, true);
    assert.equal(final.ranks[1].shops[0].mapQuery, "");
    assert.equal(calls, 3);
    rows = [{ ...first, draw: 1250 }];
    await assert.rejects(sources.winningShops(1251), /회차/);
  } finally {
    store.close();
  }
});

test("provisional zero counts wait for the official tally and a confirmed zero is represented explicitly", async () => {
  const store = new Store(":memory:");
  const result = draw(1251);
  result.status = "numbers_only";
  result.ranks[0].numWinners = 0;
  result.ranks[1].numWinners = null;
  store.upsertDraw(result);
  let time = Date.parse(result.drawDate + "T21:00:00+09:00");
  const service = new WinningShopService(
    store,
    new Sources(async () => Response.json({ data: { list: [], total: 0 } }), 0),
    () => new Date(time),
  );
  try {
    assert.deepEqual(
      (await service.get(result)).ranks.map((r) => r.complete),
      [false, false],
    );
    result.status = "complete";
    result.ranks[1].numWinners = 1;
    time += 15 * 60000;
    const final = await service.get(result);
    assert.deepEqual(
      final.ranks.map((r) => r.complete),
      [true, false],
    );
  } finally {
    store.close();
  }
});
