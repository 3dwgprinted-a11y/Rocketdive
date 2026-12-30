const test = require("node:test");
const assert = require("node:assert/strict");
const { manager, catalog } = require("../app/rocket-models");
const { setOption } = require("../app/options");
test("downloads are allowlisted, verified locally and released on demand", async () => {
  const calls = [];
  const api = manager(async (url, opts) => {
    assert.match(url, /^http:\/\/127\.0\.0\.1:11434\/api\//);
    assert.equal(opts.redirect, "error");
    calls.push([url.split("/").at(-1), opts.body && JSON.parse(opts.body)]);
    return Response.json({
      models: [{ name: "gemma4:12b" }, { name: "bad:cloud" }],
      capabilities: ["vision"],
      status: "success",
    });
  });
  assert.deepEqual(await api.list(), ["gemma4:12b"]);
  await assert.rejects(api.pull("other:cloud"));
  for (const { id } of catalog) {
    await api.pull(id);
    assert.deepEqual(calls.at(-2), ["pull", { model: id, stream: false }]);
    assert.equal(calls.at(-1)[0], "show");
    await api.unload(id);
    assert.equal(calls.at(-1)[1].keep_alive, 0);
  }
});
test("remote models and text-only models fail vision verification", async () => {
  for (const info of [
    { remote_host: "server", capabilities: ["vision"] },
    { capabilities: ["completion"] },
  ]) {
    const api = manager(async () =>
      Response.json({ status: "success", ...info }),
    );
    await assert.rejects(api.pull(catalog[0].id));
    assert.equal(api.active(), undefined);
  }
});
test("one pull at a time, cancellation releases the slot", async () => {
  const api = manager(
    (url, { signal }) =>
      new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(Error("cancelled"))),
      ),
  );
  const pending = api.pull(catalog[0].id);
  await assert.rejects(api.pull(catalog[1].id));
  api.cancel();
  await assert.rejects(pending);
  assert.equal(api.active(), undefined);
});
test("preferences are boolean only", () => {
  for (const k of [
    "systemVoice",
    "speakReplies",
    "interruptSpeech",
    "gpuAuto",
  ]) {
    assert.equal(setOption({}, k, true)[k], true);
    assert.throws(() => setOption({}, k, "true"));
  }
});
