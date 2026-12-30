import { fileURLToPath } from "node:url";
import { KokoroTTS } from "kokoro-js";
import { env } from "@huggingface/transformers";
env.allowRemoteModels = false;
import { speaker, wav } from "./speech.mjs";
const path = fileURLToPath(new URL("./model", import.meta.url))
  .replace(/[\\/]$/, "")
  .replaceAll("\\", "/");
let model;
let playback;
let sequence = 0;
const reader = speaker(
  async (text) => {
    const tts = await (model ??= KokoroTTS.from_pretrained(path, {
      dtype: "q8",
      device: "cpu",
    }));
    const result = await tts.generate(text, { voice: "bf_emma", speed: 1 });
    return wav(result.audio, result.sampling_rate);
  },
  (bytes) =>
    new Promise((resolve) => {
      playback = resolve;
      process.send({ sequence, bytes: bytes.toString("base64") });
    }),
  () => {
    playback?.();
    playback = null;
  },
  () => {
    model = null;
    process.send({ sequence, error: true });
  },
);
process.on("message", (msg) => {
  if (msg.done) {
    if (msg.sequence === sequence) playback?.();
    return;
  }
  sequence = msg.sequence;
  if (msg.text) reader.say(msg.text);
  else reader.stop();
});
process.on("disconnect", () => process.exit());
