const { endpoint, localModel, verifyOllama } = require("./local-services");
const catalog = [
  { id: "gemma4:12b", title: "Gemma 4 12B", size: "~8 GB" },
  { id: "gemma4:e4b", title: "Gemma 4 E4B", size: "~7 GB" },
  { id: "qwen3.5:9b", title: "Qwen3.5 9B", size: "~7 GB" },
];
function manager(request = fetch) {
  let job = null;
  async function api(route, body, signal = AbortSignal.timeout(5000)) {
    const response = await request(endpoint("ollama") + "/api/" + route, {
      redirect: "error",
      signal,
      ...(body
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    });
    if (!response.ok)
      throw Error(
        "Ollama request failed. Check your version and available storage.",
      );
    return response;
  }
  async function list() {
    const data = await (await api("tags")).json();
    return data.models.map((m) => m.name).filter(localModel);
  }
  async function pull(id) {
    if (!catalog.some((m) => m.id === id) || job)
      throw Error("Select an available download.");
    const controller = new AbortController();
    job = { id, controller };
    try {
      const response = await api(
        "pull",
        { model: id, stream: false },
        AbortSignal.any([controller.signal, AbortSignal.timeout(7200000)]),
      );
      if ((await response.json()).status !== "success")
        throw Error("Download failed.");
      await verifyOllama(id, request, AbortSignal.timeout(15000));
    } finally {
      job = null;
    }
  }
  async function unload(id) {
    if (!localModel(id)) return;
    await verifyOllama(id, request, AbortSignal.timeout(4000));
    await api("generate", { model: id, keep_alive: 0, stream: false });
  }
  return {
    list,
    pull,
    unload,
    cancel: () => job?.controller.abort(),
    active: () => job?.id,
  };
}
module.exports = { catalog, manager };
