const path = require("node:path");
const assert = require("node:assert/strict");
const p = require("node:child_process").fork(
  path.resolve(__dirname, "../Emma/worker.mjs"),
);
const timeout = setTimeout(() => {
  p.kill();
  throw Error("No audio");
}, 90000);
p.on("message", (m) => {
  clearTimeout(timeout);
  p.kill();
  assert.equal(m.sequence, 3);
  const bytes = Buffer.from(m.bytes, "base64");
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
  assert.equal(bytes.readUInt32LE(24), 24000);
  assert.ok(bytes.length > 24000);
  console.log("Emma waveform and interruption passed");
});
p.send({ sequence: 1, text: "Cancel this sentence." });
p.send({ sequence: 2 });
p.send({ sequence: 3, text: "Rocket Dive is ready." });
