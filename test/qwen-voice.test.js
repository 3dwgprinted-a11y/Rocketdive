const { test } = require("node:test");
const assert = require("node:assert/strict");
const qwen = require("../app/qwen-voice");
test("all nine Qwen voices share two bundled models and fixed command arguments", () => {
  assert.equal(qwen.voices.length, 9);
  for (const voice of qwen.voices) {
    const args = qwen.command(voice.id);
    assert.equal(args[args.indexOf("--speaker") + 1], voice.id);
    assert.equal(args[args.indexOf("--lang") + 1], "English");
    assert.equal(args.at(-1), "-");
  }
  assert.throws(() => qwen.command("--model"), /Choose a Qwen voice/);
});
test("the Qwen audio reader rejects output without a WAV header", () => {
  assert.equal(qwen.isWave(Buffer.from("not a wav")), false);
  const wave = Buffer.alloc(44);
  wave.write("RIFF", 0); wave.write("WAVE", 8);
  assert.equal(qwen.isWave(wave), true);
});

test("Qwen preview uses the selected voice and shares the microphone gate", (t) => {
  const { EventEmitter } = require("node:events");
  const { createReader } = require("../app/rocket-voice");
  const fs = require("node:fs");
  const path = require("node:path");
  const os = require("node:os");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qwen-voice-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir,"bin"));
  fs.mkdirSync(path.join(dir,"models"));
  fs.writeFileSync(path.join(dir,"bin","qwen-tts.exe"), "");
  for (const name of qwen.command("ryan").filter(v => v.endsWith(".gguf"))) fs.writeFileSync(path.join(dir,"models",path.basename(name)),"");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const launches = [];
  const reader = createReader({
    folder: () => dir, qwenFolder: () => dir, report: () => assert.fail("unexpected failure"),
    systemRoot: "C:/Windows", launch: (program, args) => {
      const c = new EventEmitter();
      c.stdout = new EventEmitter(); c.stdin = new EventEmitter();
      c.stdin.end = (data) => { c.input = data; }; c.kill = () => { c.killed = true; };
      launches.push({program,args,c}); return c;
    },
  });
  t.after(() => reader.dispose());
  reader.speak("reply", "Hello", true, false, "serena");
  assert.equal(reader.blocked, true);
  assert.equal(launches[0].args[launches[0].args.indexOf("--speaker")+1], "serena");
  const wave = Buffer.alloc(44); wave.write("RIFF"); wave.write("WAVE",8);
  launches[0].c.stdout.emit("data",wave); launches[0].c.emit("close",0);
  assert.equal(launches.length, 2);
  assert.deepEqual(launches[1].c.input,wave);
  reader.stop();
  assert.equal(launches[1].c.killed,true);
  launches[1].c.emit("close",0);
  t.mock.timers.tick(500);
  assert.equal(reader.blocked,false);
});
