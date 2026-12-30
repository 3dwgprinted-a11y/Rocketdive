// The private model that runs on this computer. Opensky brings the program,
// and downloads the model once, when someone chooses it.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { PackagedServer } = require("./whisper");
const { download } = require("./download");

const program = (platform) =>
  platform === "win32" ? "llama-server.exe" : "llama-server";
const source =
  "https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct-GGUF/resolve/52d6c8ffea26cc873ac5ad116f8631268d7eb503/";
const model = {
  id: "qwen3-vl-2b",
  files: [
    {
      name: "Qwen3VL-2B-Instruct-Q4_K_M.gguf",
      size: 1107409952,
      digest:
        "089d75c52f4b7ffc56ba998ffc50aae89fcafc755f9e7208aacca281dca6c2ae",
    },
    {
      name: "mmproj-Qwen3VL-2B-Instruct-F16.gguf",
      size: 819394848,
      digest:
        "c3d5afbef5287953acd57b4043d2269456e5761a4eaccb3b71b062996970aea5",
    },
  ],
};
const total = model.files.reduce((sum, file) => sum + file.size, 0);
const needs = { memory: 8, storage: 3 };
const supportedModels = [
  {
    id: "gemma4-e4b",
    title: "Gemma 4 E4B",
    source: "https://huggingface.co/lmstudio-community/gemma-4-E4B-it-GGUF/resolve/82533f8e4e1b52c98caaedad108922f9de1b3d5d/",
    needs: { memory: 16, storage: 8 },
    files: [
      { name: "gemma-4-E4B-it-Q4_K_M.gguf", size: 5335285280, digest: "d264fb541e1fd4cb67ff710664cef60a50aaa8ab6f7acdf2bf5c76911dbd5b76" },
      { name: "mmproj-gemma-4-E4B-it-BF16.gguf", size: 991551840, digest: "68486d68176b924c5f126b0d25ab93e2b38458b607f46671d41c166f8c77c200" },
    ],
  },
  {
    id: "qwen3.5-9b",
    title: "Qwen 3.5 9B",
    source: "https://huggingface.co/William-WSDS/Qwen3.5-9B-GGUF/resolve/180831c4d87d604925ade0bab6d00c93b0f21c6e/",
    needs: { memory: 16, storage: 8 },
    files: [
      { name: "Qwen3.5-9B-Q4_K_M.gguf", size: 5831992608, digest: "f16a85f201f87fa707f3fad681e381ed3dfb293b06064437a4246d160842bcc2" },
      { name: "mmproj-Qwen3.5-9B-F16.gguf", size: 918165952, digest: "97f420245a85ce129bb764e86a5e21e27d782fe6d6056c6839b9c5fdb8f38289" },
    ],
  },
];
const legacy = { ...model, source, needs };
const findModel = (id) => [legacy, ...supportedModels].find((item) => item.id === id);
const catalog = supportedModels.map(({ id, title, files }) => ({
  id, title, total: files.reduce((sum, file) => sum + file.size, 0),
}));

class ModelServer extends PackagedServer {
  constructor(dir, models, options = {}) {
    const { platform = process.platform, model: selected = model } = options;
    super(dir, { timeout: 120000, ...options, list: [program(platform)] });
    this.models = models;
    this.model = selected;
    this.gpuAuto = options.gpuAuto !== false;
  }
  available() {
    return fs.existsSync(path.join(this.dir, this.programs[0]));
  }
  // The program runs from the models folder, so the paths stay relative. It
  // can't open one with characters outside the Windows code page.
  folder() {
    return this.models;
  }
  args(port, prefix) {
    return [
      ["--host", "127.0.0.1", "--port", String(port)],
      ["--api-prefix", prefix],
      ["--model", this.model.files[0].name, "--mmproj", this.model.files[1].name],
      ["--ctx-size", "4096", "--parallel", "1"],
      ["--n-gpu-layers", this.gpuAuto ? "auto" : "0"],
      ["--offline", "--no-webui", "--jinja"],
    ].flat();
  }
  async warm() {}
}

// One download at a time, and one answer to “where are we”.
class OnDevice {
  constructor({
    programs,
    folder,
    changed = () => {},
    request,
    delay,
    memory = os.totalmem(),
    translated,
    server,
    selected = legacy,
    gpuAuto = true,
  }) {
    Object.assign(this, { folder, changed, request, delay, memory });
    this.options = { translated, model: selected, gpuAuto };
    this.programs = programs;
    this.model = selected;
    this.total = selected.files.reduce((sum, file) => sum + file.size, 0);
    this.server = server || new ModelServer(programs, folder, this.options);
    this.phase = "idle";
  }
  file(name) {
    return path.join(this.folder, name);
  }
  size(name) {
    try {
      return fs.statSync(this.file(name)).size;
    } catch {
      return 0;
    }
  }
  // A finished download was checked before it got its final name.
  saved() {
    let finished = 0,
      partial = 0;
    for (const { name, size } of this.model.files) {
      if (this.size(name) === size) finished += size;
      else {
        const bytes = this.size(name + ".part");
        if (bytes <= size) partial += bytes;
      }
    }
    return { finished, done: finished + partial };
  }
  complete() {
    return this.saved().finished === this.total;
  }
  free() {
    let dir = this.folder;
    while (!fs.existsSync(dir) && path.dirname(dir) !== dir)
      dir = path.dirname(dir);
    try {
      const stat = fs.statfsSync(dir);
      return (stat.bavail * stat.bsize) / 1e9;
    } catch {
      return 0;
    }
  }
  state() {
    const { finished, done } = this.saved();
    const ready = finished === this.total;
    // Retain the original installation headroom. A partial file may still
    // fail verification or need a fresh transfer, so give it no credit here.
    const storage = Math.ceil((this.model.needs.storage * 1e9 - finished) / 1e8) / 10;
    return {
      supported: this.server.available(),
      // Sold as 8 GB, reported as slightly less or more.
      memory: Math.round(this.memory / 2 ** 30),
      storage: this.free(),
      needs: { ...this.model.needs, storage },
      have: ready || !!this.job,
      state: ready ? "ready" : this.phase === "ready" ? "idle" : this.phase,
      done: this.job ? this.done : done,
      total: this.total,
    };
  }
  report(phase) {
    this.phase = phase;
    this.changed(this.state());
  }
  download() {
    if (this.job) return;
    const { finished, done } = this.saved();
    if (finished === this.total) return;
    this.done = done;
    const controller = (this.controller = new AbortController());
    this.phase = "getting";
    let last = 0;
    this.job = (async () => {
      let before = 0;
      for (const item of this.model.files) {
        await download(
          { ...item, url: this.model.source + item.name },
          this.file(item.name),
          {
            signal: controller.signal,
            request: this.request,
            delay: this.delay,
            progress: (done, size) => {
              this.done = before + done;
              if (done === size) return this.report("checking");
              if (Date.now() - last < 250) return;
              last = Date.now();
              this.report("getting");
            },
          },
        );
        before += item.size;
      }
    })()
      .then(
        () => "ready",
        (error) =>
          error.kind === "cancelled" ? "idle" : error.kind || "failed",
      )
      .then((phase) => {
        this.job = null;
        this.report(phase);
      });
    return this.job;
  }
  cancel() {
    this.controller?.abort();
    return this.job;
  }
  async start() {
    if (this.server.closed)
      this.server = new ModelServer(this.programs, this.folder, this.options);
    if (!this.server.available())
      throw Error("The local model isn’t part of this version of Opensky.");
    if (this.job)
      throw Error("The local model is still downloading. Try again soon.");
    if (!this.complete())
      throw Error("The local model isn’t here yet. Download it in Settings.");
    return this.server.start().catch(() => {
      throw Error("The local model couldn’t start.");
    });
  }
  close() {
    this.cancel();
    this.server.close();
  }
}
class DeviceModels {
  constructor(options) {
    this.options = options;
    this.instances = new Map();
  }
  get(id) {
    const selected = findModel(id);
    if (!selected) throw Error("Choose a supported local model.");
    if (!this.instances.has(id)) {
      this.instances.set(id, new OnDevice({
        ...this.options,
        selected,
        changed: (state) => this.options.changed?.({ ...state, id }),
      }));
    }
    return this.instances.get(id);
  }
  setGPU(enabled) {
    this.options.gpuAuto = enabled;
    for (const device of this.instances.values()) {
      device.options.gpuAuto = enabled;
      device.server.close();
    }
    this.active = null;
  }
  state(id) {
    return { ...this.get(id).state(), id };
  }
  async start(id) {
    if (this.active && this.active !== id) this.get(this.active).server.close();
    this.active = id;
    return this.get(id).start();
  }
  close() {
    for (const device of this.instances.values()) device.close();
  }
}
module.exports = { OnDevice, ModelServer, DeviceModels, findModel, catalog, model, program, total };
