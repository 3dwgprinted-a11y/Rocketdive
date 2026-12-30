const { fork, spawn } = require("node:child_process");
const path = require("node:path");
const { replyVoice } = require("./reply-voice");
const qwen = require("./qwen-voice");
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
  qwenFolder = () => path.join(folder(), "..", "Qwen"),
  report,
  onPlayback = () => {},
  launch = spawn,
  forkWorker = fork,
  systemRoot = process.env.SystemRoot,
}) {
  const gate = playbackGate(onPlayback);
  const windows = replyVoice(launch, systemRoot, () => gate.begin());
  let worker,
    nativeSpeech,
    playback,
    synthesised,
    synthesisTimer,
    sequence = 0,
    idle;
  function stop() {
    sequence++;
    windows.stop();
    nativeSpeech?.kill();
    nativeSpeech = null;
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
  function synthesizeQwen(id, text, speaker) {
    const root = qwenFolder();
    if (!qwen.available(root)) return failed(id);
    const parts = String(text).replace(/https?:\/\/\S+/g, " link ").replace(/\s+/g, " ").trim()
      .match(/.{1,220}(?:[.!?] |$)|.{1,220}(?: |$)|.{1,220}/gu) || [];
    function next() {
      if (id !== sequence || !parts.length) return;
      synthesised = gate.begin();
      let child;
      try {
        const cwd = path.join(root, "bin");
        child = nativeSpeech = launch(path.join(cwd, "qwen-tts.exe"), qwen.command(speaker), {
          cwd, windowsHide: true, stdio: ["pipe", "pipe", "ignore"],
        });
      } catch { return failed(id); }
      const buffers = [];
      let size = 0;
      child.stdout.on("data", (chunk) => {
        if (nativeSpeech !== child || id !== sequence) return;
        size += chunk.length;
        if (size > 32 * 1024 * 1024) return failed(id);
        buffers.push(chunk);
      });
      child.stdin.on("error", () => failed(id));
      child.on("error", () => failed(id));
      child.on("close", (code) => {
        if (nativeSpeech !== child || sequence !== id) return;
        nativeSpeech = null;
        const audio = Buffer.concat(buffers);
        if (code !== 0 || !qwen.isWave(audio)) return failed(id);
        play(id, audio, next);
      });
      synthesisTimer = setTimeout(() => failed(id), 240000);
      synthesisTimer.unref?.();
      child.stdin.end(parts.shift().trim(), "utf8");
    }
    next();
  }
  function speak(kind, text, on, system = false, speaker = null) {
    stop();
    if (!on || kind !== "reply" || typeof text !== "string" || !text.trim())
      return;
    if (system) return windows.speak(kind, text, true);
    if (speaker != null) return synthesizeQwen(sequence, text.slice(0, 5000), speaker);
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
