const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { createReader } = require("../app/rocket-voice");
const { BarBounds } = require("../app/bar-bounds");

const area = { x: 0, y: 0, width: 1920, height: 1040 };

test("Windows bar is 30% larger and centered, including a wider sheet", () => {
  const layout = new BarBounds(undefined, 1.3);
  assert.deepEqual(layout.place(area, null), {
    x: 804, y: 7, width: 312, height: 55,
  });
  assert.deepEqual(layout.place(area, layout.last, layout.scaled(352, 300)), {
    x: 731, y: 7, width: 458, height: 390,
  });
  assert.deepEqual(layout.place(area, layout.last, layout.scaled(240, 42)), {
    x: 804, y: 7, width: 312, height: 55,
  });
});

function mockChild() {
  const child = new EventEmitter();
  child.connected = true;
  child.stdin = new EventEmitter();
  child.stdin.end = () => {};
  child.send = (data, callback) => {
    child.last = data;
    callback?.();
  };
  child.kill = () => { child.killed = true; };
  return child;
}

function reader() {
  const worker = mockChild();
  const players = [];
  const changes = [];
  const failures = [];
  const voice = createReader({
    folder: () => "Emma",
    report: () => failures.push(true),
    launch: () => {
      const child = mockChild();
      players.push(child);
      return child;
    },
    forkWorker: () => worker,
    systemRoot: "C:/Windows",
    onPlayback: (muted) => changes.push(muted),
  });
  return { voice, worker, players, changes, failures };
}

test("Emma blocks listening until 500 ms after the audio process has exited", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { voice, worker, players, changes } = reader();
  t.after(() => voice.dispose());
  assert.equal(voice.blocked, false);
  voice.speak("reply", "Hello", true);
  assert.equal(voice.blocked, true);
  worker.emit("message", { sequence: worker.last.sequence, bytes: "AA==" });
  voice.stop();
  assert.equal(players[0].killed, true);
  t.mock.timers.tick(1000);
  assert.equal(voice.blocked, true, "the killed process has not closed");
  players[0].emit("close", null);
  t.mock.timers.tick(499);
  assert.equal(voice.blocked, true);
  t.mock.timers.tick(1);
  assert.equal(voice.blocked, false);
  assert.deepEqual(changes, [true, false]);
});

test("the system voice and overlapping replies keep listening blocked", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { voice, players, changes } = reader();
  t.after(() => voice.dispose());
  voice.speak("reply", "First", true, true);
  voice.speak("reply", "Second", true, true);
  assert.equal(voice.blocked, true);
  players[0].emit("close", null);
  t.mock.timers.tick(500);
  assert.equal(voice.blocked, true);
  players[1].emit("close", 0);
  t.mock.timers.tick(500);
  assert.equal(voice.blocked, false);
  assert.deepEqual(changes, [true, false]);
});

test("Emma synthesis failure releases the block after the cooldown", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { voice, worker, failures } = reader();
  t.after(() => voice.dispose());
  voice.speak("reply", "Hello", true);
  worker.emit("message", { sequence: worker.last.sequence, error: "failed" });
  assert.equal(voice.blocked, true);
  assert.deepEqual(failures, [true]);
  t.mock.timers.tick(500);
  assert.equal(voice.blocked, false);
});
