const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { catalog, findModel, DeviceModels, ModelServer } = require("../app/on-device");

test("the new local catalog has both requested models and no legacy model", () => {
  assert.deepEqual(catalog.map((m) => m.id), ["gemma4-e4b", "qwen3.5-9b"]);
  assert.ok(findModel("qwen3-vl-2b"), "keep existing installations compatible");
  assert.equal(findModel("unexpected"), undefined);
  for (const entry of catalog) {
    const m = findModel(entry.id);
    assert.equal(m.files.length, 2);
    assert.equal(m.files.reduce((n, file) => n + file.size, 0), entry.total);
    assert.match(m.source, /^https:\/\/huggingface\.co\/[^/]+\/[^/]+\/resolve\/[a-f0-9]{40}\/$/);
    for (const file of m.files) assert.match(file.digest, /^[a-f0-9]{64}$/);
    const args = new ModelServer(".", ".", { model: m }).args(1234, "/private");
    assert.equal(args[args.indexOf("--model") + 1], m.files[0].name);
    assert.equal(args[args.indexOf("--mmproj") + 1], m.files[1].name);
    assert.ok(args.includes("--offline"));
  }
});

test("local model state uses the selected manifest independently", (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "rocket-models-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const devices = new DeviceModels({ folder, programs: folder, memory: 16 * 2 ** 30 });
  t.after(() => devices.close());
  for (const entry of catalog) {
    const state = devices.state(entry.id);
    assert.equal(state.id, entry.id);
    assert.equal(state.total, entry.total);
    assert.equal(state.done, 0);
  }
  assert.notEqual(devices.get(catalog[0].id), devices.get(catalog[1].id));
  assert.throws(() => devices.get("../other"), /supported local model/);
});

 test("local GPU preference and context budget are passed to the runtime", () => {
  for (const gpuAuto of [true, false]) {
    const args = new ModelServer(".", ".", { gpuAuto }).args(1234, "/private");
    assert.equal(args[args.indexOf("--n-gpu-layers") + 1], gpuAuto ? "auto" : "0");
    assert.equal(args[args.indexOf("--ctx-size") + 1], "4096");
  }
});
