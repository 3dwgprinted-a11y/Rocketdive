const { test } = require("node:test");
const assert = require("node:assert/strict");
const { normalizeLimits } = require("../app/usage-limits");
const window = (usedPercent, windowDurationMins, resetsAt = 123) => ({ usedPercent, windowDurationMins, resetsAt });
test("quota windows report percentages remaining by duration, not position", () => {
  assert.deepEqual(normalizeLimits({rateLimits: {primary: window(45, 10080), secondary: window(12, 300)}}),
    {fiveHour: {remaining: 88, resetsAt: 123}, weekly: {remaining: 55, resetsAt: 123}});
});
test("missing and unrelated windows are never invented", () => {
  assert.deepEqual(normalizeLimits({rateLimits: {primary: window(20, 15)}}), {fiveHour: null, weekly: null});
  assert.deepEqual(normalizeLimits({rateLimits: {limitId: "other", primary: window(20, 300)}}), {fiveHour: null, weekly: null});
});
test("the Codex-specific bucket is preferred and percentage is bounded", () => {
  assert.deepEqual(normalizeLimits({rateLimitsByLimitId: {codex: {primary: window(102, 300), secondary: window(-2, 10080)}}}),
    {fiveHour: {remaining: 0, resetsAt: 123}, weekly: {remaining: 100, resetsAt: 123}});
});
