import { assertSecureRuntime } from "../server/runtime-security.js";

console.log(
  JSON.stringify({ event: "runtime_verified", ...assertSecureRuntime() }),
);
