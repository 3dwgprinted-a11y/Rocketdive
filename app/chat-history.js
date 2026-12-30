const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
function createHistory(folder) {
  const file = () => path.join(folder(), "chat-history.json");
  let state;
  function load() {
    if (!state) {
      try { state = JSON.parse(fs.readFileSync(file(), "utf8")); }
      catch (e) { if (e.code !== "ENOENT") throw e; state = { active: null, chats: [] }; }
    }
    return state;
  }
  function save() {
    const target = file(), temp = target + ".tmp";
    fs.writeFileSync(temp, JSON.stringify(state), { mode: 0o600 });
    fs.renameSync(temp, target);
  }
  function fresh() {
    const s = load();
    const chat = { id: randomUUID(), title: "New chat", updated: Date.now(), messages: [] };
    s.chats.unshift(chat); s.active = chat.id; return chat;
  }
  function append(role, text) {
    if (typeof text !== "string" || !text.trim()) return;
    const s = load();
    const chat = s.chats.find(c => c.id === s.active) || fresh();
    if (!chat.messages.length && role === "user") chat.title = text.slice(0, 70);
    chat.messages.push({ role, text, time: Date.now() });
    chat.updated = Date.now(); save();
  }
  function action(op, id, title) {
    const s = load();
    const chat = s.chats.find(c => c.id === id);
    if (op === "new") fresh();
    else if (op === "open" && chat) s.active = id;
    else if (op === "rename" && chat && typeof title === "string" && title.trim()) chat.title = title.trim().slice(0, 100);
    else if (op === "delete" && chat) { s.chats = s.chats.filter(c => c.id !== id); if (s.active === id) s.active = null; }
    else if (op !== "list") throw Error("Unknown history operation");
    if (op !== "list") save();
    return s;
  }
  return { append, action };
}
module.exports = { createHistory };
