const os = require("node:os");
const { execFile } = require("node:child_process");
let previous, last, pending, cached, sampledAt = 0;
function cpu() {
  const totals = os.cpus().reduce((a, c) => {
    a.idle += c.times.idle;
    a.total += Object.values(c.times).reduce((x, y) => x + y, 0);
    return a;
  }, { idle: 0, total: 0 });
  const delta = previous && totals.total - previous.total;
  const value = delta > 0 ? Math.max(0, Math.min(100, 100 * (1 - (totals.idle - previous.idle) / delta))) : null;
  previous = totals;
  return value;
}
function gpu() {
  return new Promise(resolve => {
    execFile("nvidia-smi", ["--query-gpu=utilization.gpu,memory.used,memory.total", "--format=csv,noheader,nounits"], { timeout: 1500, windowsHide: true }, (error, stdout) => {
      if (error) return resolve(null);
      const fields = stdout.trim().split(/\r?\n/)[0].split(",").map(x => Number(x.trim()));
      resolve(fields.length === 3 && fields.every(Number.isFinite) && fields[2] > 0 ? fields : null);
    });
  });
}
function record(data, ms) {
  const count = data.eval_count;
  const duration = data.eval_duration;
  const rate = Number.isFinite(count) && duration > 0 ? count * 1e9 / duration : data.timings?.predicted_per_second;
  last = { ms, rate: Number.isFinite(rate) ? rate : null };
}
async function sample() {
  if (pending) return pending;
  if (cached && Date.now() - sampledAt < 1800) return { ...cached, last };
  pending = (async () => {
    const cpuPercent = cpu();
    const total = os.totalmem();
    cached = { cpu: cpuPercent, ram: (total - os.freemem()) / 2**30, ramTotal: total / 2**30, gpu: await gpu() };
    sampledAt = Date.now();
    return { ...cached, last };
  })().finally(() => { pending = null; });
  return pending;
}
module.exports = { sample, record };
