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

  /* Classification du contexte de navigation (fonction pure, testable) */
  function classifyContext(ua, standalone, displayStandalone) {
    ua = ua || "";
    const isIOS = /iPhone|iPad|iPod/.test(ua);
    const isSafariUA = /Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    if (standalone || displayStandalone) return { context: "pwa", label: "Application installée (écran d'accueil)" };
    if (isIOS && !isSafariUA) return { context: "webview", label: "Navigateur intégré à une application (WKWebView)" };
    if (isIOS && isSafariUA) return { context: "safari", label: "Safari" };
    return { context: "other", label: "Autre navigateur" };
  }

  async function diagnose() {
    const ua = navigator.userAgent || "";
    const standalone = !!navigator.standalone;
    let displayStandalone = false;
    try { displayStandalone = window.matchMedia("(display-mode: standalone)").matches; } catch (e) {}
    const ctx = classifyContext(ua, standalone, displayStandalone);
    const d = {
      context: ctx.context, contextLabel: ctx.label,
      userAgent: ua,
      secureContext: !!window.isSecureContext,
      gpuPresent: webgpuAvailable(),
      adapterOk: false, adapterInfo: "", f16: false, reason: "",
      deviceMemory: navigator.deviceMemory || null,
      storageEstimate: null
    };
    if (navigator.storage && navigator.storage.estimate) {
      try { const est = await navigator.storage.estimate(); d.storageEstimate = { usage: est.usage || 0, quota: est.quota || 0 }; } catch (e) {}
    }
    const iosMatch = ua.match(/iPhone OS (\d+)_/);
    d.iosVersion = iosMatch ? Number(iosMatch[1]) : null;
    const verMatch = ua.match(/Version\/(\d+)\./);
    d.safariVersion = verMatch ? Number(verMatch[1]) : null;
    if (!d.gpuPresent) {
      if (d.safariVersion !== null && d.safariVersion >= 26) {
        d.reason = "navigator.gpu absent alors que ce navigateur déclare Safari " + d.safariVersion + " (iOS 26+) : cause la plus probable, le mode Isolement (Lockdown Mode), qui désactive WebGPU et plafonne aussi la version iOS déclarée. Solution ciblée, sans désactiver ta protection : Réglages → Confidentialité et sécurité → Mode Isolement → Configurer la navigation Web → exclure uniquement berry93400.github.io, puis rouvrir TON-DOT dans Safari ou depuis l'écran d'accueil.";
      } else if (d.iosVersion !== null && d.iosVersion < 26) {
        d.reason = "navigator.gpu absent : WebGPU n'existe sur iPhone qu'à partir d'iOS 26 (Safari 26). Ce navigateur déclare iOS " + d.iosVersion + " (un navigateur intégré peut déclarer une version inférieure à l'iOS réel). Vérifie ta version dans Réglages → Général → Informations : si iOS 26+ est installé, la cause probable est le mode Isolement (Lockdown Mode), qui désactive WebGPU — solution ciblée : Réglages → Confidentialité et sécurité → Mode Isolement → Configurer la navigation Web → exclure uniquement berry93400.github.io, puis rouvrir TON-DOT dans Safari. Sinon, mets iOS à jour. L'iPhone lui-même est compatible.";
      } else if (d.iosVersion !== null && d.iosVersion >= 26) {
        d.reason = "navigator.gpu absent alors qu'iOS " + d.iosVersion + " prend WebGPU en charge : cause la plus probable, le mode Isolement (Lockdown Mode), qui désactive WebGPU" + (ctx.context === "webview" ? ", aggravée par ce navigateur intégré" : "") + ". Solution ciblée, sans désactiver ta protection : Réglages → Confidentialité et sécurité → Mode Isolement → Configurer la navigation Web → exclure uniquement berry93400.github.io, puis rouvrir TON-DOT dans Safari ou depuis l'écran d'accueil.";
      } else if (ctx.context === "webview") {
        d.reason = "navigator.gpu absent : les navigateurs intégrés aux applications (WKWebView) n'exposent généralement pas WebGPU, même sur un iPhone compatible. Ouvre TON-DOT dans Safari ou depuis l'écran d'accueil.";
      } else {
        d.reason = "navigator.gpu absent : WebGPU n'est pas exposé ici. Si tu es dans le navigateur intégré d'une application, ouvre TON-DOT dans Safari ou depuis l'écran d'accueil ; sinon, vérifie qu'iOS est à jour (26 ou plus).";
      }
      return d;
    }
    try {
      let adapter = await navigator.gpu.requestAdapter();
      if (!adapter) adapter = await navigator.gpu.requestAdapter({ powerPreference: "low-power" });
      if (!adapter) { d.reason = "WebGPU présent mais aucun adaptateur graphique accessible (requestAdapter a renvoyé null)."; return d; }
      d.adapterOk = true;
      try { d.f16 = adapter.features && adapter.features.has("shader-f16"); } catch (e) {}
      try {
        const info = adapter.info || {};
        d.adapterInfo = [info.vendor, info.architecture, info.device, info.description].filter(Boolean).join(" · ");
      } catch (e) {}
      if (!d.f16) d.reason = "Adaptateur présent mais sans shader-f16 : le modèle q4f16 ne peut pas tourner ; la variante q4f32 sera proposée.";
      return d;
    } catch (e) {
      d.reason = "Erreur WebGPU : " + (e && e.message ? e.message : e);
      return d;
    }
  }

  async function checkWebGPU() {
    const d = await diagnose();
    if (!d.adapterOk) return { ok: false, reason: d.reason, diag: d };
    return { ok: true, reason: d.reason, diag: d };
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

  let activeModelId = MODEL_ID;
  async function load(progressCb) {
    if (status === "ready" && engine) return true;
    const gpu = await checkWebGPU();
    if (!gpu.ok) { setStatus("unavailable", gpu.reason); return false; }
    activeModelId = (gpu.diag && !gpu.diag.f16) ? "Qwen2.5-0.5B-Instruct-q4f32_1-MLC" : MODEL_ID;
    setStatus("loading", "Chargement du moteur WebLLM…");
    try {
      const webllm = await import(WEBLLM_URL);
      engine = await webllm.CreateMLCEngine(activeModelId, {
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
    classifyContext: classifyContext, diagnose: diagnose,
    getActiveModelId: function () { return activeModelId; },
    checkWebGPU: checkWebGPU, modelCached: modelCached,
    load: load, unload: unload, deleteModel: deleteModel,
    cancel: cancel, generate: generate
  };
})();
