import test from "node:test";
import assert from "node:assert/strict";
import {
  batchDraft,
  checkRow,
  draftGames,
  freshDraft,
  readPurchaseText,
} from "../src/purchase-draft.js";
import { qrRootSample } from "./fixtures.js";

test("typed, pasted and compact rows preserve repeats and a remaining row keeps its quantity", () => {
  const draft = batchDraft(
    freshDraft(),
    readPurchaseText("8 13 17 22 31 38\n010203192545\n1 2 3 19 25 45"),
  );
  const kept = { ...draft.rows[1], quantity: "3" };
  assert.deepEqual(draftGames({ ...draft, rows: [kept] }), [
    { numbers: [1, 2, 3, 19, 25, 45], quantity: 3 },
  ]);
  assert.equal(new Set(draft.rows.map((r) => r.key)).size, 3);
  assert.match(checkRow({ ...kept, value: "1 2 3 4 4 5" }).error, /4번/);
  assert.equal(checkRow({ ...kept, value: "1 2 3 4 5" }).error, "5/6개 입력");
  assert.match(checkRow({ ...kept, quantity: "0" }).error, /수량/);
});
test("imports preserve QR identity and append only after choosing the current ticket", () => {
  const first = batchDraft(
    freshDraft(),
    readPurchaseText("제1245회\nA 수동 1 2 3 19 25 45"),
  );
  first.rows[0].quantity = "3";
  const more = batchDraft(first, readPurchaseText("3 4 5 6 7 8"), true);
  assert.equal(more.rows[0].key, first.rows[0].key);
  assert.equal(more.rows[0].quantity, "3");
  assert.equal(more.round, "1245");
  assert.notEqual(more.requestKey, first.requestKey);
  const qr = batchDraft(freshDraft(), readPurchaseText(qrRootSample));
  assert.equal(qr.qrRaw, qrRootSample);
  assert.equal(qr.round, "1246");
  assert.equal(qr.rows.length, 5);
});
