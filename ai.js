/* TON-DOT — IA locale WebLLM (Qwen2.5-0.5B-Instruct-q4f16_1-MLC).
   Inférence 100 % sur l'appareil (WebGPU). Aucune conversation transmise :
   seuls les fichiers du modèle et du moteur sont téléchargés, une seule fois,
   depuis les origines officielles listées dans la CSP. */
window.TonDotAI = (function () {
  const MODEL_ID = "Qwen2.5-0.5B-Instruct-q4f16_1-MLC";
  const WEBLLM_URL = "https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/lib/index.js";
  const MODEL_SIZE_MB = 276; // taille réelle mesurée sur Hugging Face (somme des fichiers)
  const VRAM_MB = 945; // vram_required_MB de la configuration officielle WebLLM 0.2.89
  let engine = null;
  let status = "off"; // off | loading | ready | unavailable | error
  let generating = false;
  let onStatus = function () {};

  function setStatus(s, detail) { status = s; onStatus(s, detail || ""); }
  function webgpuAvailable() { return typeof navigator !== "undefined" && "gpu" in navigator; }

  async function checkWebGPU() {
    if (!webgpuAvailable()) return { ok: false, reason: "WebGPU absent de ce navigateur." };
    try {
      const adapter = await navigator.gpu.requestAdapter();
      if (!adapter) return { ok: false, reason: "Aucun adaptateur WebGPU disponible." };
      return { ok: true, reason: "" };
    } catch (e) {
      return { ok: false, reason: "WebGPU inaccessible : " + (e && e.message ? e.message : e) };
    }
  }

  async function modelCached() {
    try {
      const keys = await caches.keys();
      for (const k of keys) {
        if (k.toLowerCase().includes("webllm")) {
          const c = await caches.open(k);
          const reqs = await c.keys();
          if (reqs.some(r => r.url.includes("Qwen2.5-0.5B"))) return true;
        }
      }
    } catch (e) { /* cache illisible : on considère le modèle non téléchargé */ }
    return false;
  }

  async function load(progressCb) {
    if (status === "ready" && engine) return true;
    const gpu = await checkWebGPU();
    if (!gpu.ok) { setStatus("unavailable", gpu.reason); return false; }
    setStatus("loading", "Chargement du moteur WebLLM…");
    try {
      const webllm = await import(WEBLLM_URL);
      engine = await webllm.CreateMLCEngine(MODEL_ID, {
        initProgressCallback: function (p) {
          const pct = Math.round((p.progress || 0) * 100);
          setStatus("loading", (p.text || "Chargement du modèle…") + " (" + pct + " %)");
          if (progressCb) progressCb(pct, p.text || "");
        }
      });
      setStatus("ready", "IA locale prête — modèle sur l'appareil, aucune donnée transmise.");
      return true;
    } catch (e) {
      engine = null;
      setStatus("error", "Échec du chargement : " + (e && e.message ? e.message : e) + " L'assistant à règles reste actif.");
      return false;
    }
  }

  async function unload() {
    try { if (engine && engine.unload) await engine.unload(); } catch (e) {}
    engine = null;
    setStatus("off", "IA locale désactivée. L'assistant à règles répond.");
  }

  async function deleteModel() {
    await unload();
    let removed = 0;
    try {
      const keys = await caches.keys();
      for (const k of keys) {
        if (k.toLowerCase().includes("webllm")) { if (await caches.delete(k)) removed++; }
      }
    } catch (e) {}
    setStatus("off", removed ? "Modèle supprimé de l'appareil (" + removed + " cache(s) effacé(s))." : "Aucun modèle en cache à supprimer.");
    return removed;
  }

  function cancel() {
    if (engine && generating) { try { engine.interruptGenerate(); } catch (e) {} }
  }

  async function generate(messages, onToken) {
    if (!engine || status !== "ready") throw new Error("IA locale non prête");
    generating = true;
    let full = "";
    try {
      const stream = await engine.chat.completions.create({
        messages: messages, stream: true, temperature: 0.7, max_tokens: 512
      });
      for await (const chunk of stream) {
        const delta = (chunk.choices && chunk.choices[0] && chunk.choices[0].delta && chunk.choices[0].delta.content) || "";
        if (delta) { full += delta; if (onToken) onToken(full); }
      }
      return full;
    } finally { generating = false; }
  }

  return {
    MODEL_ID: MODEL_ID, MODEL_SIZE_MB: MODEL_SIZE_MB, VRAM_MB: VRAM_MB, WEBLLM_URL: WEBLLM_URL,
    getStatus: function () { return status; },
    isGenerating: function () { return generating; },
    setOnStatus: function (fn) { onStatus = fn; },
    checkWebGPU: checkWebGPU, modelCached: modelCached,
    load: load, unload: unload, deleteModel: deleteModel,
    cancel: cancel, generate: generate
  };
})();
