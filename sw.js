const CACHE = "tondot-v48";
const ASSETS = ["./", "index.html", "style.css", "app.js", "ai.js", "dev-engine.js", "github.js", "github-write.js", "ai-worker.js", "manifest.webmanifest", "icon-photo-192.png", "icon-photo-512.png", "assets/accueil.jpg"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

/* Modèle IA : sert les fichiers pré-téléchargés dans OPFS (dossier
   "tondot-model") pour éviter les gros téléchargements directs de Safari.
   Si le fichier local est absent ou incomplet, laisse passer le réseau. */
const MODEL_FILES = {
  "merges.txt": 1671839, "mlc-chat-config.json": 2041, "ndarray-cache.json": 102431,
  "params_shard_0.bin": 68067328, "params_shard_1.bin": 33234176, "params_shard_2.bin": 33505280,
  "params_shard_3.bin": 33053696, "params_shard_4.bin": 33020928, "params_shard_5.bin": 29211648,
  "params_shard_6.bin": 33297408, "params_shard_7.bin": 14605824, "tensor-cache.json": 102431,
  "tokenizer.json": 7031645, "tokenizer_config.json": 7308, "vocab.json": 2776833,
  "Qwen2-0.5B-Instruct-q4f16_1_cs1k-webgpu.wasm": 5742843
};
const MODEL_FILES_15 = {
  "merges.txt": 1671839, "mlc-chat-config.json": 2043, "ndarray-cache.json": 124489,
  "params_shard_0.bin": 116686848, "params_shard_1.bin": 22330368, "tensor-cache.json": 124489,
  "tokenizer.json": 7031645, "tokenizer_config.json": 7308, "vocab.json": 2776833,
  "params_shard_29.bin": 18589696, "Qwen2-1.5B-Instruct-q4f16_1_cs1k-webgpu.wasm": 6225379
};
for (let i = 2; i <= 28; i++) MODEL_FILES_15["params_shard_" + i + ".bin"] = 26331136;
async function serveModelFile(name, is15) {
  try {
    const map = is15 ? MODEL_FILES_15 : MODEL_FILES;
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(is15 ? "tondot-model-15" : "tondot-model");
    const handle = await dir.getFileHandle(name);
    const file = await handle.getFile();
    if (file.size !== map[name]) return null;
    return new Response(file.stream(), { headers: { "Content-Type": "application/octet-stream", "Content-Length": String(file.size) } });
  } catch (e) { return null; }
}

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const reqUrl = new URL(event.request.url);
  const base = reqUrl.pathname.split("/").pop();
  const is15 = reqUrl.pathname.includes("1.5B");
  const map = is15 ? MODEL_FILES_15 : MODEL_FILES;
  if ((reqUrl.hostname === "huggingface.co" || reqUrl.hostname === "raw.githubusercontent.com") && map[base] !== undefined) {
    event.respondWith(serveModelFile(base, is15).then((local) => local || fetch(event.request)));
    return;
  }
  if (reqUrl.origin !== self.location.origin) return;
  /* Code et page : réseau d'abord (jamais de vieux JS), cache en secours hors ligne. */
  if (/\.(html|js|css)(\?|$)/.test(reqUrl.pathname + reqUrl.search) || reqUrl.pathname.endsWith("/")) {
    event.respondWith(
      fetch(event.request).then((response) => {
        if (response && response.ok) { const copy = response.clone(); caches.open(CACHE).then((cache) => cache.put(event.request, copy)); }
        return response;
      }).catch(() => caches.match(event.request, { ignoreSearch: true }))
    );
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const network = fetch(event.request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
