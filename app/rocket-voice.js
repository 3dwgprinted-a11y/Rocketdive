const { fork, spawn } = require("node:child_process");
const path = require("node:path");
const { replyVoice } = require("./reply-voice");
// Hold the listening gate until every playback process has really exited.
// Stopping or replacing a reply alone does not mean its last sound is gone.
function playbackGate(changed) {
  let active = 0,
    muted = false,
    timer;
  return {
    get blocked() {
      return muted;
    },
    begin() {
      clearTimeout(timer);
      active++;
      if (!muted) {
        muted = true;
        changed(true);
      }
      let ended = false;
      return () => {
        if (ended) return;
        ended = true;
        if (--active) return;
        timer = setTimeout(() => {
          muted = false;
          changed(false);
        }, 500);
        timer.unref?.();
      };
    },
  };
}

function createReader({
  folder,
  report,
  onPlayback = () => {},
  launch = spawn,
  forkWorker = fork,
  systemRoot = process.env.SystemRoot,
}) {
  const gate = playbackGate(onPlayback);
  const windows = replyVoice(launch, systemRoot, () => gate.begin());
  let worker,
    playback,
    synthesised,
    synthesisTimer,
    sequence = 0,
    idle;
  function stop() {
    sequence++;
    windows.stop();
    playback?.kill();
    playback = null;
    synthesised?.();
    synthesised = null;
    clearTimeout(synthesisTimer);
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
    const child = forkWorker(path.join(folder(), "worker.mjs"), [], {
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
      play(id, Buffer.from(bytes, "base64"), () => {
        if (worker !== child) return;
        child.send({ sequence: id, done: true }, () => {});
        clearTimeout(idle);
        idle = setTimeout(close, 120000);
      });
    });
  }
  function play(id, bytes, afterPlay) {
    const finished = gate.begin();
    clearTimeout(synthesisTimer);
    synthesised?.();
    synthesised = null;
    let player;
    try {
      player = playback = launch(
        path.join(
          systemRoot,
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
      );
    } catch {
      finished();
      return failed(id);
    }
    player.stdin.on("error", () => failed(id));
    player.on("error", () => {
      if (!player.pid) finished();
      failed(id);
    });
    player.on("close", (code) => {
      finished();
      if (sequence !== id) return;
      playback = null;
      if (code !== 0) return failed(id);
      afterPlay?.();
    });
    player.stdin.end(bytes);

  }
  function speak(kind, text, on, system = false) {
    stop();
    if (!on || kind !== "reply" || typeof text !== "string" || !text.trim())
      return;
    if (system) return windows.speak(kind, text, true);
    clearTimeout(idle);
    synthesised = gate.begin();
    try {
      if (!worker) start();
      const id = sequence;
      synthesisTimer = setTimeout(() => failed(id), 120000);
      synthesisTimer.unref?.();
      worker.send({ sequence, text: text.slice(0, 5000) }, (err) => {
        if (err) failed(id);
      });
    } catch {
      failed(sequence);
    }
  }
  return {
    get blocked() {
      return gate.blocked;
    },
    stop,
    speak,
    dispose() {
      stop();
      close();
    },
  };
}
module.exports = { createReader };
