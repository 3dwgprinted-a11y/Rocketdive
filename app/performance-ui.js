(() => {
  const el = id => document.getElementById(id);
  const number = (v, digits = 0) => Number.isFinite(v) ? v.toFixed(digits) : "—";
  let pending = false;
  async function refreshPerformance() {
    const panel = el("performance");
    panel.hidden = !el("settings").hidden || document.hidden || screen.availWidth < 420;
    if (panel.hidden || pending) return;
    pending = true;
    try {
      const s = await sky.invoke("performanceStats");
      if (!s) return;
      el("perf-gpu").textContent = "GPU " + number(s.gpu?.[0]) + "%";
      el("perf-vram").textContent = "VRAM " + number(s.gpu?.[1] / 1024, 1) + "/" + number(s.gpu?.[2] / 1024, 1) + " GB";
      el("perf-cpu").textContent = "CPU " + number(s.cpu) + "%";
      el("perf-ram").textContent = "RAM " + number(s.ram, 1) + "/" + number(s.ramTotal, 1) + " GB";
      el("perf-time").textContent = "Reply " + number(s.last?.ms / 1000, 1) + " s";
      el("perf-rate").textContent = "Speed " + number(s.last?.rate, 1) + " t/s";
    } catch { /* unavailable metrics retain their placeholder */ }
    finally { pending = false; }
  }
  refreshPerformance();
  setInterval(refreshPerformance, 2000);
})();
