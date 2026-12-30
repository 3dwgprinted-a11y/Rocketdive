// Only fixed code is passed as a command. Reply text travels via stdin.
const { spawn } = require("node:child_process");
const { join } = require("node:path");
const script = [
  "$ErrorActionPreference='Stop'",
  "Add-Type -AssemblyName System.Speech",
  "$reader=[IO.StreamReader]::new([Console]::OpenStandardInput(),[Text.Encoding]::UTF8)",
  "$text=$reader.ReadToEnd()",
  "$s=[System.Speech.Synthesis.SpeechSynthesizer]::new()",
  "try {$s.Speak($text)} finally {$s.Dispose()}",
].join("; ");
function replyVoice(
  launch = spawn,
  root = process.env.SystemRoot,
  beginPlayback = () => () => {},
) {
  let active;
  function stop() {
    const old = active;
    active = undefined;
    if (old) old.kill();
  }
  function speak(kind, text, enabled) {
    stop();
    if (
      !enabled ||
      kind !== "reply" ||
      typeof text !== "string" ||
      !text.trim() ||
      !root
    )
      return;
    const clean = text
      .replace(/\*\*([^*\n]+)\*\*/g, "$1")
      .replace(/^#{1,6}\s+/gm, "")
      .trim();
    const finished = beginPlayback();
    try {
      const child = launch(
        join(root, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"),
        ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", script],
        { windowsHide: true, stdio: ["pipe", "ignore", "ignore"] },
      );
      active = child;
      const clear = () => {
        if (active === child) active = undefined;
      };
      child.once("error", () => {
        if (!child.pid) {
          clear();
          finished();
        }
      });
      child.once("close", () => {
        clear();
        finished();
      });
      child.stdin.on("error", () => {
        if (active === child) stop();
      });
      child.stdin.end(clean, "utf8");
    } catch {
      finished();
      stop();
    }
  }
  return { stop, speak };
}
module.exports = { replyVoice };
