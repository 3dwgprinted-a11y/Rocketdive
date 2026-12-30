const fs = require("node:fs");
const path = require("node:path");
const voices = [
  ["ryan", "Ryan", "Male · English"],
  ["aiden", "Aiden", "Male · English"],
  ["serena", "Serena", "Female · Chinese"],
  ["vivian", "Vivian", "Female · Chinese"],
  ["uncle_fu", "Uncle Fu", "Male · Chinese"],
  ["dylan", "Dylan", "Male · Beijing"],
  ["eric", "Eric", "Male · Sichuan"],
  ["ono_anna", "Ono Anna", "Female · Japanese"],
  ["sohee", "Sohee", "Female · Korean"],
].map(([id, title, detail]) => ({ id, title, detail }));
const model = "qwen-talker-0.6b-customvoice-Q4_K_M.gguf";
const codec = "qwen-tokenizer-12hz-Q4_K_M.gguf";
const validSpeaker = (id) => voices.some((v) => v.id === id);
const available = (folder) => [
  path.join(folder, "bin", "qwen-tts.exe"),
  path.join(folder, "models", model),
  path.join(folder, "models", codec),
].every((file) => fs.existsSync(file));
function command(id) {
  if (!validSpeaker(id)) throw Error("Choose a Qwen voice.");
  return ["--model", "../models/" + model, "--codec", "../models/" + codec,
    "--speaker", id, "--lang", "English", "--device", "CPU", "--format", "wav16", "-o", "-"];
}
const isWave = (data) => Buffer.isBuffer(data) && data.length >= 44 &&
  data.toString("ascii", 0, 4) === "RIFF" &&
  data.toString("ascii", 8, 12) === "WAVE";
module.exports = { voices, validSpeaker, available, command, isWave };
