const { fork, spawn } = require("node:child_process");
const path = require("node:path");
const { replyVoice } = require("./reply-voice");
function createReader({ folder, report }) {
  const windows = replyVoice();
  let worker,
    playback,
    sequence = 0,
    idle;
  function stop() {
    sequence++;
    windows.stop();
    playback?.kill();
    playback = null;
    if (worker?.connected) worker.send({ sequence }, () => {});
    clearTimeout(idle);
    if (worker) idle = setTimeout(close, 90000);
  }
  function close() {
    clearTimeout(idle);
    const old = worker;
    worker = null;
    old?.kill();
  }
  function failed(id) {
    if (sequence !== id) return;
    stop();
    close();
    report();
  }
  function start() {
    const env = { ELECTRON_RUN_AS_NODE: "1" };
    for (const name of [
      "SystemRoot",
      "TEMP",
      "TMP",
      "USERPROFILE",
      "LOCALAPPDATA",
      "APPDATA",
      "WINDIR",
    ])
      if (process.env[name]) env[name] = process.env[name];
    const child = fork(path.join(folder(), "worker.mjs"), [], {
      env,
      windowsHide: true,
      stdio: ["ignore", "ignore", "ignore", "ipc"],
      execArgv: [],
    });
    worker = child;
    const lost = () => {
      if (worker === child) {
        worker = null;
        failed(sequence);
      }
    };
    child.on("error", lost);
    child.on("exit", lost);
    child.on("message", ({ sequence: id, bytes, error }) => {
      if (worker !== child || sequence !== id) return;
      if (error || !bytes) return failed(id);
      const player = (playback = spawn(
        path.join(
          process.env.SystemRoot,
          "System32",
          "WindowsPowerShell",
          "v1.0",
          "powershell.exe",
        ),
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          "$ErrorActionPreference='Stop';$m=[IO.MemoryStream]::new();[Console]::OpenStandardInput().CopyTo($m);$m.Position=0;$s=[Media.SoundPlayer]::new($m);$s.PlaySync()",
        ],
        { windowsHide: true, stdio: ["pipe", "ignore", "ignore"] },
      ));
      player.stdin.on("error", () => {});
      player.on("error", () => failed(id));
      player.on("close", (code) => {
        if (sequence !== id || worker !== child) return;
        playback = null;
        if (code !== 0) return failed(id);
        child.send({ sequence: id, done: true }, () => {});
        clearTimeout(idle);
        idle = setTimeout(close, 120000);
      });
      player.stdin.end(Buffer.from(bytes, "base64"));
    });
  }
  function speak(kind, text, on, system = false) {
    stop();
    if (!on || kind !== "reply" || typeof text !== "string" || !text.trim())
      return;
    if (system) return windows.speak(kind, text, true);
    clearTimeout(idle);
    try {
      if (!worker) start();
      const id = sequence;
      worker.send({ sequence, text: text.slice(0, 5000) }, (err) => {
        if (err) failed(id);
      });
    } catch {
      failed(sequence);
    }
  }
  return {
    stop,
    speak,
    dispose() {
      stop();
      close();
    },
  };
}
module.exports = { createReader };
