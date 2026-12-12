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
  /* Journal visible des 10 dernières étapes + ligne stockage en direct. */
  const journal = [];
  function logStep(text) {
    journal.push(text);
    while (journal.length > 10) journal.shift();
    const el = typeof document !== "undefined" && document.getElementById("aiJournal");
    if (el) el.textContent = journal.join("\n");
  }
  function setStorageLine(text) {
    const el = typeof document !== "undefined" && document.getElementById("aiStorage");
    if (el) el.textContent = "Stockage : " + text;
  }
  let usedBackend = "—";
  let contextSize = 1024; /* v44 : 1024 conversation, 4096 mode dev (repli 2048/1024) */
  let loadStats = { ms: 0, fromCache: false };
  let lastGenStats = { tokens: 0, ms: 0 };
  function setWebgpuLine(ok, f16) {
    const el = typeof document !== "undefined" && document.getElementById("aiWebgpu");
    if (el) el.textContent = ok ? ("WebGPU : OK · shader-f16 : " + (f16 === false ? "non" : "oui")) : "WebGPU : indisponible";
    const help = typeof document !== "undefined" && document.getElementById("aiSafariHelp");
    if (help) help.style.display = ok ? "none" : "block";
  }
  function webgpuAvailable() { return typeof navigator !== "undefined" && "gpu" in navigator; }

  /* Classification du contexte de navigation (fonction pure, testable) */
  function classifyContext(ua, standalone, displayStandalone) {
    ua = ua || "";
    const isIOS = /iPhone|iPad|iPod/.test(ua);
    const isSafariUA = /Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    if (standalone || displayStandalone) return { context: "pwa", label: "Application installée (écran d'accueil)" };
    const cachesAbsent = typeof caches === "undefined";
    if (isIOS && (!isSafariUA || cachesAbsent)) return { context: "webview", label: "Navigateur intégré à une application (WKWebView)" };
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
      try { d.persisted = await navigator.storage.persisted(); } catch (e) { d.persisted = null; }
      try {
        const ad = await navigator.gpu.requestAdapter();
        if (ad && ad.limits) d.limits = { maxBufferSize: ad.limits.maxBufferSize, maxStorageBufferBindingSize: ad.limits.maxStorageBufferBindingSize };
      } catch (e) {}
    }
    const iosMatch = ua.match(/iPhone OS (\d+)_/);
    d.iosVersion = iosMatch ? Number(iosMatch[1]) : null;
    const verMatch = ua.match(/Version\/(\d+)\./);
    d.safariVersion = verMatch ? Number(verMatch[1]) : null;
    if (!d.gpuPresent) {
      if (ctx.context === "webview") {
        d.reason = "Ce navigateur intégré n'a pas WebGPU. Ouvre TON-DOT dans Safari (ou depuis l'icône de l'écran d'accueil). WebGPU nécessite iOS 26 ou plus.";
      } else if (ctx.context === "safari" || ctx.context === "pwa") {
        d.reason = "navigator.gpu absent dans Safari alors qu'iOS 26+ est requis pour WebGPU : cause la plus probable, le mode Isolement (Lockdown Mode), qui désactive WebGPU. Solution ciblée, sans désactiver ta protection : Réglages → Confidentialité et sécurité → Mode Isolement → Configurer la navigation Web → exclure uniquement berry93400.github.io, puis rouvrir TON-DOT. Si iOS est inférieur à 26, mets-le à jour (Réglages → Général → Mise à jour logicielle).";
      } else {
        d.reason = "navigator.gpu absent : WebGPU n'est pas exposé ici. Ouvre TON-DOT dans Safari (ou depuis l'icône de l'écran d'accueil). WebGPU nécessite iOS 26 ou plus.";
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
    setWebgpuLine(!!d.adapterOk, d.f16);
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
  let lastStage = "";
  let lastProgressText = "";

  /* Pré-vérification réseau : distingue un blocage CSP/réseau d'un échec mémoire.
     Ne télécharge que deux petits fichiers publics du modèle (aucune donnée personnelle). */
  async function preflight() {
    const checks = [
      { label: "configuration du modèle (Hugging Face)", url: "https://huggingface.co/mlc-ai/" + activeModelId + "/resolve/main/mlc-chat-config.json" },
      { label: "bibliothèque WebGPU (GitHub)", url: "https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_87/base/Qwen2-0.5B-Instruct-q4f16_1_cs1k-webgpu.wasm" }
    ];
    for (const c of checks) {
      try {
        const r = await fetch(c.url, { method: "GET", cache: "no-store" });
        if (!r.ok) return { ok: false, detail: c.label + " : réponse HTTP " + r.status };
        if (r.body && r.body.cancel) { try { await r.body.cancel(); } catch (e) {} }
      } catch (e) {
        return { ok: false, detail: c.label + " : " + (e && e.message ? e.message : e) + " (réseau, CORS ou CSP)" };
      }
    }
    return { ok: true };
  }

  function explainError(e) {
    const msg = (e && e.message) ? e.message : String(e);
    const name = (e && e.name) ? e.name : "";
    let hint = "";
    if (/quota|QuotaExceeded/i.test(msg + name)) hint = " Stockage du navigateur plein : libère de l'espace ou supprime le modèle partiel (bouton « Supprimer le modèle ») puis réessaie.";
    else if (/load failed|failed to fetch|network/i.test(msg)) hint = " Échec réseau pendant le téléchargement (276 Mo) : réessaie en Wi-Fi stable, écran allumé, sans quitter la page.";
    else if (/memory|out of memory|allocation/i.test(msg)) hint = " Mémoire insuffisante pendant le chargement : ferme les autres onglets/applications puis réessaie.";
    return "Étape « " + lastStage + " » — " + (name ? name + " : " : "") + msg + "." + hint + " L'assistant à règles reste actif ; touche « Réessayer » pour relancer.";
  }

  /* Téléchargement robuste du modèle : morceaux de 8 Mo (requêtes Range),
     écriture OPFS par blocs, reprise sans retélécharger les fichiers complets,
     3 essais par morceau avec délai croissant, vérification de taille finale.
     Les fichiers sont ensuite servis localement par le service worker. */
  const FILES_05 = [
    ["mlc-chat-config.json", 2041], ["ndarray-cache.json", 102431], ["tensor-cache.json", 102431],
    ["tokenizer_config.json", 7308], ["vocab.json", 2776833], ["merges.txt", 1671839],
    ["tokenizer.json", 7031645],
    ["params_shard_0.bin", 68067328], ["params_shard_1.bin", 33234176], ["params_shard_2.bin", 33505280],
    ["params_shard_3.bin", 33053696], ["params_shard_4.bin", 33020928], ["params_shard_5.bin", 29211648],
    ["params_shard_6.bin", 33297408], ["params_shard_7.bin", 14605824],
    ["Qwen2-0.5B-Instruct-q4f16_1_cs1k-webgpu.wasm", 5742843]
  ];
  const FILES_15 = [
    ["mlc-chat-config.json", 2043], ["ndarray-cache.json", 124489], ["tensor-cache.json", 124489],
    ["tokenizer_config.json", 7308], ["vocab.json", 2776833], ["merges.txt", 1671839],
    ["tokenizer.json", 7031645],
    ["params_shard_0.bin", 116686848], ["params_shard_1.bin", 22330368]
  ];
  for (let i = 2; i <= 28; i++) FILES_15.push(["params_shard_" + i + ".bin", 26331136]);
  FILES_15.push(["params_shard_29.bin", 18589696]);
  FILES_15.push(["Qwen2-1.5B-Instruct-q4f16_1_cs1k-webgpu.wasm", 6225379]);
  const MODELS = {
    std: { id: MODEL_ID, files: FILES_05, dir: "tondot-model", label: "0,5 Md (~276 Mo)" },
    quality: { id: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC", files: FILES_15, dir: "tondot-model-15", label: "1,5 Md (~880 Mo)" }
  };
  let modelKey = "std";
  try { if (localStorage.getItem("tondot-quality") === "1") modelKey = "quality"; } catch (e) {}
  /* Par défaut : le 1,5 Md devient le modèle actif s'il est déjà téléchargé. */
  async function pickDefaultModel() {
    try {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle(MODELS.quality.dir);
      let complete = 0;
      for (const [name, size] of MODELS.quality.files) {
        try { const f = await (await dir.getFileHandle(name)).getFile(); if (f.size === size) complete++; } catch (e) {}
      }
      if (complete === MODELS.quality.files.length && localStorage.getItem("tondot-quality") !== "0") {
        modelKey = "quality";
        try { localStorage.setItem("tondot-quality", "1"); } catch (e) {}
        logStep("Modèle par défaut : 1,5 Md (déjà téléchargé)");
      }
    } catch (e) {}
    return modelKey;
  }
  function activeModel() { return MODELS[modelKey]; }
  function fileUrl(name) {
    if (name.endsWith(".wasm")) return "https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_87/base/" + name;
    return "https://huggingface.co/mlc-ai/" + activeModel().id + "/resolve/main/" + name;
  }
  /* Reprise propre après arrière-plan : le téléchargement attend le retour au premier plan.
     v45 correctif 4 : en quittant l'onglet/app, libérer le modèle WebLLM
     (mémoire GPU) pour éviter qu'iOS tue la page ; rechargement automatique
     au retour si le modèle était prêt. Jamais pendant un chargement ou une
     génération (la proposition dev est persistée, rien n'est perdu). */
  let pageHidden = false;
  let resumeOnVisible = false;
  function releaseModelInBackground() {
    if (!engine || status !== "ready" || generating) return;
    resumeOnVisible = true;
    const eng = engine; engine = null;
    setStatus("off", "Modèle libéré en arrière-plan (mémoire) : rechargement automatique au retour.");
    logStep("↪ Modèle libéré en arrière-plan (v45)");
    try { if (eng.unload) { const p = eng.unload(); if (p && p.catch) p.catch(function () {}); } } catch (e) {}
  }
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", function () {
    pageHidden = document.hidden;
    if (pageHidden) { releaseModelInBackground(); return; }
    logStep("↩ Retour au premier plan : reprise du téléchargement si en cours");
    if (resumeOnVisible) {
      resumeOnVisible = false;
      logStep("↩ Rechargement automatique du modèle après libération arrière-plan");
      load();
    }
  });
  if (typeof window !== "undefined") window.addEventListener("pagehide", releaseModelInBackground);
  async function waitVisible() { while (pageHidden) await sleep(500); }
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  /* Téléchargement simple (méthode v23) : fetch(url) sans en-tête personnalisé,
     lecture en streaming (response.body.getReader()), écriture OPFS par blocs.
     Aucune requête Range. Replis : fetch CORS sans cache ni référent, puis
     diagnostic complet si la requête est refusée avant toute réponse. */
  async function downloadModelFiles(progressCb) {
    const model = activeModel();
    const total = model.files.reduce(function (a, f) { return a + f[1]; }, 0);
    let done = 0, downloadedAny = false;
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(model.dir, { create: true });
    for (const [name, size] of model.files) {
      const handle = await dir.getFileHandle(name, { create: true });
      let existing = 0;
      try { existing = (await handle.getFile()).size; } catch (e) {}
      if (existing === size) { logStep("✓ " + name + " déjà complet (" + size + "/" + size + " octets)"); done += size; continue; }
      setStorageLine("OPFS (" + model.dir + ") — " + name);
      downloadedAny = true;
      const url = fileUrl(name);
      logStep("↓ " + name + " : URL demandée " + url);
      let ok = false, lastErr = null;
      const attempts = [
        function () { return fetch(url); },
        function () { return fetch(url, { mode: "cors", credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer" }); }
      ];
      for (let a = 0; a < attempts.length && !ok; a++) {
        for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
          try {
            await waitVisible();
            const r = await attempts[a]();
            logStep("🔎 " + name + " : URL finale " + r.url.slice(0, 90) + " · status " + r.status + " · type " + r.type + " · longueur " + (r.headers.get("content-length") || "?") + " · accept-ranges " + (r.headers.get("accept-ranges") || "absent"));
            if (!r.ok) throw new Error("HTTP " + r.status);
            const w = await handle.createWritable();
            const reader = r.body.getReader();
            let written = 0;
            while (true) {
              const { done: fin, value } = await reader.read();
              if (fin) break;
              await w.write(value); written += value.byteLength;
              const pct = Math.round(((done + written) / total) * 100);
              setStatus("loading", "Téléchargement du modèle : " + name + " — " + pct + " % (stockage OPFS, correctif v31)");
              if (progressCb) progressCb(pct, name);
            }
            await w.close();
            if (written !== size) throw new Error("taille reçue " + written + "/" + size + " octets");
            ok = true;
          } catch (e) {
            lastErr = e;
            logStep("✗ " + name + " essai " + attempt + " : " + (e && e.name ? e.name + " — " : "") + (e && e.message ? e.message : e) + (e && e.stack ? " | " + String(e.stack).slice(0, 200) : ""));
            if (attempt < 3) await sleep(1000 * attempt);
          }
        }
      }
      if (!ok) throw new Error("Requête refusée avant toute réponse (réseau, CORS, VPN, relais privé iCloud ou bloqueur) — " + name + " : " + (lastErr && lastErr.name ? lastErr.name + " — " : "") + (lastErr && lastErr.message ? lastErr.message : lastErr) + (lastErr && lastErr.stack ? " | " + String(lastErr.stack).slice(0, 300) : ""));
      logStep("✓ " + name + " téléchargé et vérifié (" + size + " octets)");
      done += size;
    }
    loadStats.fromCache = !downloadedAny;
    if (!downloadedAny) logStep("✓ Chargé depuis le stockage (aucun téléchargement)");
    return true;
  }

  /* Test fetch simple avant chaque shard (aucun en-tête personnalisé) :
     journalise URL finale, status, type, content-length, accept-ranges,
     et l'erreur complète. 3 essais avec délai croissant si échec. */
  async function shardPreflightLog() {
    const model = activeModel();
    for (const [name] of model.files) {
      if (!name.startsWith("params_shard")) continue;
      let done = false;
      for (let attempt = 1; attempt <= 3 && !done; attempt++) {
        try {
          const r = await fetch(fileUrl(name), { method: "GET" });
          logStep("🔎 " + name + " : status " + r.status + " · type " + r.type + " · longueur " + (r.headers.get("content-length") || "?") + " · accept-ranges " + (r.headers.get("accept-ranges") || "absent") + " · URL finale " + r.url.slice(0, 90));
          try { if (r.body) await r.body.cancel(); } catch (e) {}
          done = r.ok;
          if (!done) throw new Error("HTTP " + r.status);
        } catch (e) {
          logStep("✗ Test " + name + " essai " + attempt + " : " + (e && e.name ? e.name + " — " : "") + (e && e.message ? e.message : e));
          if (attempt < 3) await sleep(1000 * attempt);
        }
      }
    }
  }

  async function load(progressCb, ctxSize) {
    if (ctxSize) contextSize = ctxSize;
    if (status === "ready" && engine) return true;
    const loadStart = Date.now();
    const gpu = await checkWebGPU();
    if (!gpu.ok) { await shardPreflightLog(); setStatus("unavailable", gpu.reason); return false; }
    activeModelId = modelKey === "quality" ? MODELS.quality.id : ((gpu.diag && !gpu.diag.f16) ? "Qwen2.5-0.5B-Instruct-q4f32_1-MLC" : MODEL_ID);
    try {
      lastStage = "vérification réseau";
      setStatus("loading", "Vérification de l accès aux fichiers du modèle… (correctif v43)");
      const pf = await preflight();
      if (!pf.ok) { setStatus("error", "Téléchargement impossible : " + pf.detail + ". L'assistant à règles reste actif ; touche « Réessayer » pour relancer."); return false; }
      lastStage = "chargement du moteur WebLLM";
      setStatus("loading", "Chargement du moteur WebLLM…");
      const webllm = await import(WEBLLM_URL);
      try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
      /* Méthode v23 : téléchargement simple en streaming vers OPFS (thread
         principal, aucun en-tête personnalisé), puis moteur Web Worker qui
         lit les fichiers localement via le service worker. */
      lastStage = "téléchargement du modèle (fetch simple, streaming)";
      await downloadModelFiles(progressCb);
      lastStage = "compilation du modèle";
      const backends = ["opfs", "indexeddb", "cache"];
      let lastErr = null;
      engine = null;
      const progress = function (backend, attempt) {
        return function (p) {
          const pct = Math.round((p.progress || 0) * 100);
          lastProgressText = p.text || "";
          setStatus("loading", (p.text || "Chargement du modèle…") + " (" + pct + " %, stockage " + backend + (attempt > 1 ? ", reprise" : "") + ")");
          if (progressCb) progressCb(pct, p.text || "");
        };
      };
      /* Mode worker d'abord : mémoire dédiée + OPFS synchrone, bien plus
         robuste sur iOS pour les shards de 32 à 65 Mo. */
      try {
        lastStage = "téléchargement et compilation du modèle (worker)";
        const worker = new Worker("ai-worker.js", { type: "module" });
        const appConfigW = Object.assign({}, webllm.prebuiltAppConfig, { cacheBackend: "opfs" });
        engine = await webllm.CreateWebWorkerMLCEngine(worker, activeModelId, {
          appConfig: appConfigW, initProgressCallback: progress("opfs-worker", 1)
        }, { context_window_size: contextSize });
        logStep("✓ Moteur démarré (worker + OPFS)");
        usedBackend = "opfs-worker"; setStorageLine(usedBackend); setWebgpuLine(true);
      } catch (e) { lastErr = e; engine = null; logStep("✗ Worker : " + (e && e.name ? e.name + " — " : "") + (e && e.message ? e.message : e)); }
      for (const backend of backends) {
        for (let attempt = 1; attempt <= 2 && !engine; attempt++) {
          try {
            const appConfig = Object.assign({}, webllm.prebuiltAppConfig, { cacheBackend: backend });
            engine = await webllm.CreateMLCEngine(activeModelId, {
              appConfig: appConfig, initProgressCallback: progress(backend, attempt)
            }, { context_window_size: contextSize });
          } catch (e) {
            lastErr = e; engine = null;
            logStep("✗ Moteur " + backend + " essai " + attempt + " : " + (e && e.name ? e.name + " — " : "") + (e && e.message ? e.message : e));
            if (!/failed to store|load failed|failed to fetch|quota|network|opfs/i.test((e && e.message) || "")) throw e;
          }
        }
        if (engine) { usedBackend = backend; break; }
      }
      if (!engine) {
        logStep("↪ Moteur en échec : nouvel essai worker");
        lastStage = "compilation du modèle (nouvel essai)";
        const worker2 = new Worker("ai-worker.js", { type: "module" });
        const appConfig2 = Object.assign({}, webllm.prebuiltAppConfig, { cacheBackend: "opfs" });
        engine = await webllm.CreateWebWorkerMLCEngine(worker2, activeModelId, {
          appConfig: appConfig2, initProgressCallback: progress("opfs-worker-repli", 1)
        }, { context_window_size: contextSize });
        usedBackend = "opfs-worker-repli";
      }
      loadStats.ms = Date.now() - loadStart;
      setStorageLine(usedBackend); setWebgpuLine(true);
      try { const p = navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : null; logStep("Stockage persistant : " + (p === null ? "non mesurable" : (p ? "oui" : "non"))); } catch (e) {}
      setStatus("ready", "IA locale prête — modèle sur l'appareil, aucune donnée transmise.");
      return true;
    } catch (e) {
      engine = null;
      if (modelKey === "quality") {
        logStep("✗ Le modèle 1,5 Md a échoué : retour automatique au modèle 0,5 Md, plus léger."); setStatus("loading", "Le modèle 1,5 Md a échoué : retour automatique au modèle 0,5 Md…");
        modelKey = "std";
        try { localStorage.setItem("tondot-quality", "0"); } catch (err) {}
        const tgl = typeof document !== "undefined" && document.getElementById("aiQuality");
        if (tgl) tgl.checked = false;
        return load(progressCb);
      }
      setStatus("error", "Échec du chargement. " + explainError(e));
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
    try {
      if (indexedDB && indexedDB.databases) {
        const dbs = await indexedDB.databases();
        for (const db of dbs) {
          if (db && db.name && /webllm|mlc/i.test(db.name)) {
            await new Promise(function (res) { const r = indexedDB.deleteDatabase(db.name); r.onsuccess = r.onerror = r.onblocked = function () { res(); }; });
            removed++;
          }
        }
      }
    } catch (e) {}
    try {
      const root = await navigator.storage.getDirectory();
      for (const d of ["tondot-model", "tondot-model-15", "tvmjs-opfs-store"]) {
        try { await root.removeEntry(d, { recursive: true }); removed++; } catch (e) {}
      }
    } catch (e) {}
    setStatus("off", removed ? "Modèle supprimé de l'appareil (" + removed + " stockage(s) effacé(s))." : "Aucun modèle en cache à supprimer.");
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
        messages: messages, stream: true, temperature: 0.3, top_p: 0.9, max_tokens: 120, repetition_penalty: 1.1
      });
      const genStart = Date.now(); let tokenCount = 0;
      for await (const chunk of stream) {
        const delta = (chunk.choices && chunk.choices[0] && chunk.choices[0].delta && chunk.choices[0].delta.content) || "";
        if (delta) { tokenCount++; full += delta; if (onToken) onToken(full); }
        if (chunk.usage && chunk.usage.completion_tokens) tokenCount = chunk.usage.completion_tokens;
      }
      lastGenStats = { tokens: tokenCount, ms: Date.now() - genStart };
      return full;
    } finally { generating = false; }
  }

  /* ===== v44 Lot 1 : mode développement (moteur agent local) =====
     Contexte 4096, sortie 600 tokens, température 0,15, mode qualité 1,5B
     imposé. Le mode conversation (1024 / 120 tokens / 0,3) est inchangé :
     loadDev recharge le moteur en contexte dev, load() le ramène ensuite. */
  async function loadDev(progressCb) {
    if (modelKey !== "quality") {
      setStatus("error", "Mode développement : active d'abord le mode qualité (modèle 1,5 Md). Le 0,5 Md est trop faible pour coder, je refuse de simuler.");
      return false;
    }
    if (status === "ready" && engine && contextSize >= 4096) return true;
    await unload();
    for (const ctx of [4096, 2048, 1024]) {
      logStep("Mode dev : essai contexte " + ctx + " tokens");
      const ok = await load(progressCb, ctx);
      if (ok) { logStep("✓ Mode dev prêt (contexte " + ctx + ")"); return true; }
      await unload();
    }
    setStatus("error", "Mode développement impossible sur cet appareil (mémoire). L'assistant et le mode conversation restent disponibles.");
    return false;
  }

  async function generateDev(messages, onToken) {
    if (!engine || status !== "ready") throw new Error("IA locale non prête (mode dev)");
    if (modelKey !== "quality") throw new Error("Mode dev réservé au modèle 1,5 Md");
    generating = true;
    let full = "";
    try {
      const stream = await engine.chat.completions.create({
        messages: messages, stream: true, temperature: 0.15, top_p: 0.9, max_tokens: 600, repetition_penalty: 1.05
      });
      const genStart = Date.now(); let tokenCount = 0;
      for await (const chunk of stream) {
        const delta = (chunk.choices && chunk.choices[0] && chunk.choices[0].delta && chunk.choices[0].delta.content) || "";
        if (delta) { tokenCount++; full += delta; if (onToken) onToken(full); }
        if (chunk.usage && chunk.usage.completion_tokens) tokenCount = chunk.usage.completion_tokens;
      }
      lastGenStats = { tokens: tokenCount, ms: Date.now() - genStart };
      return full;
    } finally { generating = false; }
  }

  return {
    MODEL_ID: MODEL_ID, MODEL_SIZE_MB: MODEL_SIZE_MB, VRAM_MB: VRAM_MB, WEBLLM_URL: WEBLLM_URL,
    getStatus: function () { return status; },
    getBackend: function () { return usedBackend; },
    getLoadStats: function () { return loadStats; },
    shardPreflightLog: shardPreflightLog,
    getGenStats: function () { return lastGenStats; },
    getModelCacheInfo: async function () {
      const model = activeModel();
      let complete = 0, bytes = 0;
      try {
        const root = await navigator.storage.getDirectory();
        const dir = await root.getDirectoryHandle(model.dir);
        for (const [name, size] of model.files) {
          try { const f = await (await dir.getFileHandle(name)).getFile(); if (f.size === size) { complete++; bytes += f.size; } } catch (e) {}
        }
      } catch (e) {}
      return { complete: complete, total: model.files.length, bytes: bytes, present: complete === model.files.length };
    },
    getJournal: function () { return journal.slice(); },
    setQuality: function (on) { modelKey = on ? "quality" : "std"; try { localStorage.setItem("tondot-quality", on ? "1" : "0"); } catch (e) {} },
    isQuality: function () { return modelKey === "quality"; },
    getModelLabel: function () { return modelKey === "quality" ? "1,5B" : "0,5B"; },
    pickDefaultModel: pickDefaultModel,
    isGenerating: function () { return generating; },
    setOnStatus: function (fn) { onStatus = fn; },
    classifyContext: classifyContext, diagnose: diagnose,
    getActiveModelId: function () { return activeModelId; },
    checkWebGPU: checkWebGPU, modelCached: modelCached,
    load: load, unload: unload, deleteModel: deleteModel,
    cancel: cancel, generate: generate,
    loadDev: loadDev, generateDev: generateDev,
    getContextSize: function () { return contextSize; }
  };
})();
