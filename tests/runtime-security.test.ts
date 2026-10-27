import test from "node:test";
import assert from "node:assert/strict";
import { assertSecureRuntime } from "../server/runtime-security.js";

test("runtime security gate accepts patched Node 24 and bundled Undici 7", () => {
  for (const versions of [
    { node: "24.22.1", undici: "7.30.1" },
    { node: "24.22.2", undici: "7.30.2" },
    { node: "24.23.0", undici: "7.31.0" },
  ])
    assert.deepEqual(assertSecureRuntime(versions), versions);
});

test("runtime security gate rejects vulnerable, missing, malformed and unsupported versions", () => {
  for (const node of [
    undefined,
    "24.14.1",
    "24.22.0",
    "24.21.99",
    "22.23.4",
    "26.12.1",
    "24.22.1-rc.1",
    "invalid",
  ])
    assert.throws(
      () => assertSecureRuntime({ node, undici: "7.30.1" }),
      /Node.js/,
    );
  for (const undici of [
    undefined,
    "7.24.4",
    "7.30.0",
    "7.29.99",
    "6.29.1",
    "8.12.2",
    "7.30.1-rc.1",
    "invalid",
  ])
    assert.throws(
      () => assertSecureRuntime({ node: "24.22.1", undici }),
      /Undici/,
    );
});
