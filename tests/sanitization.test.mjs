import assert from "node:assert/strict";
import test from "node:test";
import { runSanitizationCheck } from "../scripts/check-sanitization.mjs";

test("Repository passes public sanitization gate with zero violations", () => {
  const res = runSanitizationCheck();
  assert.ok(res.checkedFiles > 5);
  assert.deepEqual(res.violations, []);
});
