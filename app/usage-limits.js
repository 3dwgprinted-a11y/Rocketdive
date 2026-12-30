// Use the server's quota duration, not the order of the windows.
// A missing window is unknown, not a fully available allowance.
function normalizeLimits(result) {
  const bucket = result?.rateLimitsByLimitId?.codex ??
    (result?.rateLimits?.limitId == null || result.rateLimits.limitId === "codex"
      ? result?.rateLimits : null);
  const windows = [bucket?.primary, bucket?.secondary];
  function find(minutes) {
    const item = windows.find((w) => w?.windowDurationMins === minutes);
    if (!item || !Number.isFinite(item.usedPercent)) return null;
    return {
      remaining: Math.round(Math.max(0, Math.min(100, 100 - item.usedPercent))),
      resetsAt: Number.isFinite(item.resetsAt) ? item.resetsAt : null,
    };
  }
  return { fiveHour: find(300), weekly: find(10080) };
}
module.exports = { normalizeLimits };
