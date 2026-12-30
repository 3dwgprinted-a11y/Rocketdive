(() => {
  const el = id => document.getElementById(id);
  let state, pending = false;
  const button = (label, fn) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; b.addEventListener("click", fn); return b; };
  function render() {
    if (!state) return;
    const query = el("history-search").value.toLowerCase();
    const list = el("history-list"); list.replaceChildren();
    for (const chat of [...state.chats].sort((a,b) => b.updated-a.updated)) {
      if (!(chat.title + " " + chat.messages.map(m => m.text).join(" ")).toLowerCase().includes(query)) continue;
      const b = button(chat.title, () => action("open", chat.id));
      b.title = new Date(chat.updated).toLocaleString(); b.setAttribute("aria-pressed", String(chat.id === state.active)); list.append(b);
      const time = document.createElement("small"); time.textContent = new Date(chat.updated).toLocaleString(); list.append(time);
    }
    const chat = state.chats.find(c => c.id === state.active);
    const transcript = el("history-transcript"); transcript.replaceChildren();
    for (const m of chat?.messages || []) {
      const p = document.createElement("p"); p.textContent = (m.role === "user" ? "You: " : "RocketDive: ") + m.text; transcript.append(p);
    }
    el("history-title").value = chat?.title || "";
    el("history-rename").disabled = el("history-delete").disabled = !chat;
  }
  async function action(op, id, title) {
    if (pending) return;
    pending = true;
    try { state = await sky.invoke("chatHistory", op, id, title); el("history-status").textContent = ""; render(); }
    catch (e) { el("history-status").textContent = "History unavailable or conversation busy."; }
    finally { pending = false; }
  }
  el("history-toggle").onclick = () => { const p = el("history-panel"); p.hidden = !p.hidden; el("history-toggle").setAttribute("aria-expanded", String(!p.hidden)); if (!p.hidden) action("list"); };
  el("history-new").onclick = () => action("new");
  el("history-search").oninput = render;
  el("history-rename").onclick = () => action("rename", state?.active, el("history-title").value);
  el("history-delete").onclick = () => { if (window.confirm("Delete this saved conversation?")) action("delete", state?.active); };
  sky.on("ui", name => { if (name === "end" && !el("history-panel").hidden) action("list"); });
})();
