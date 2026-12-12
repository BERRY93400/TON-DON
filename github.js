/* TON-DOT v46 — Lot 2 : lecture GitHub complète + index de projet local.
   Lecture seule, aucun token, dépôts publics, API publique GitHub.
   Limite non authentifiée ~60 requêtes/heure : cache local (1 h) pour
   l'arbre et les fichiers, lecture des fichiers via raw.githubusercontent
   (hors quota API), messages clairs si la limite est atteinte.
   Aucune écriture, aucun secret, index stocké uniquement sur l'appareil. */
(function (global) {
  "use strict";

  var API = "https://api.github.com";
  var RAW = "https://raw.githubusercontent.com";
  var CACHE_KEY = "tondot-gh-cache";
  var INDEX_KEY = "tondot-gh-index";
  var CACHE_TTL_MS = 60 * 60 * 1000;
  var MAX_INDEX_FILE_CHARS = 60000;   /* contenu conservé par fichier */
  var MAX_INDEX_TOTAL_CHARS = 1500000; /* plafond localStorage prudent */
  var TEXT_EXT = /\.(js|mjs|html|css|py|json|md|txt|yml|yaml|toml|sh|ts|tsx|jsx|php|rb|go|rs|java|c|h|cpp|sql|xml|svg|webmanifest)$/i;

  function now() { return Date.now(); }
  function storageOf(s) { return s || global.localStorage; }

  /* ---------- cache local (arbre + fichiers), TTL 1 h ---------- */
  function readCache(storage) {
    try {
      var raw = storageOf(storage).getItem(CACHE_KEY);
      var c = raw ? JSON.parse(raw) : null;
      return c && typeof c === "object" ? c : {};
    } catch (e) { return {}; }
  }
  function writeCache(cache, storage) {
    try { storageOf(storage).setItem(CACHE_KEY, JSON.stringify(cache)); } catch (e) { /* quota : cache optionnel */ }
  }
  function cacheGet(key, storage) {
    var e = readCache(storage)[key];
    return e && now() - e.at < CACHE_TTL_MS ? e.data : null;
  }
  function cacheSet(key, data, storage) {
    var c = readCache(storage);
    c[key] = { at: now(), data: data };
    writeCache(c, storage);
  }

  /* ---------- appels API lecture seule, limite gérée honnêtement ---------- */
  async function apiGet(path, fetchFn) {
    var r = await (fetchFn || global.fetch)(API + path, {
      headers: { "Accept": "application/vnd.github+json" }
    });
    var remaining = r.headers && r.headers.get ? r.headers.get("x-ratelimit-remaining") : null;
    if (r.status === 403 || r.status === 429) {
      var reset = r.headers && r.headers.get ? r.headers.get("x-ratelimit-reset") : null;
      var when = reset ? new Date(Number(reset) * 1000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : null;
      throw new Error("Limite GitHub atteinte (60 requêtes/heure sans compte). " +
        (when ? "Réessaie après " + when + ". " : "Réessaie dans quelques minutes. ") +
        "L'index déjà chargé reste utilisable hors ligne.");
    }
    if (r.status === 404) throw new Error("Dépôt introuvable ou privé (lecture publique uniquement, aucun token).");
    if (!r.ok) throw new Error("GitHub a répondu " + r.status + ".");
    var data = await r.json();
    return { data: data, remaining: remaining === null ? null : Number(remaining) };
  }

  /* Arbre complet récursif du dépôt (branche par défaut). 2 appels API,
     mis en cache 1 h. Retourne {user, repo, branch, truncated, files:[{path,size}]} */
  async function fetchTree(user, repo, opts) {
    opts = opts || {};
    var key = "tree:" + user + "/" + repo;
    if (!opts.force) {
      var hit = cacheGet(key, opts.storage);
      if (hit) return Object.assign({ fromCache: true }, hit);
    }
    var meta = await apiGet("/repos/" + encodeURIComponent(user) + "/" + encodeURIComponent(repo), opts.fetchFn);
    var branch = meta.data.default_branch || "main";
    var tree = await apiGet("/repos/" + encodeURIComponent(user) + "/" + encodeURIComponent(repo) +
      "/git/trees/" + encodeURIComponent(branch) + "?recursive=1", opts.fetchFn);
    var files = (tree.data.tree || [])
      .filter(function (e) { return e.type === "blob"; })
      .map(function (e) { return { path: e.path, size: e.size || 0 }; });
    var out = { user: user, repo: repo, branch: branch, truncated: !!tree.data.truncated,
                files: files, remaining: tree.remaining };
    cacheSet(key, out, opts.storage);
    return Object.assign({ fromCache: false }, out);
  }

  /* Contenu texte d'un fichier via raw (hors quota API), cache 1 h. */
  async function fetchFile(user, repo, branch, path, opts) {
    opts = opts || {};
    var key = "file:" + user + "/" + repo + "@" + branch + ":" + path;
    if (!opts.force) {
      var hit = cacheGet(key, opts.storage);
      if (hit !== null && hit !== undefined) return { text: hit, fromCache: true };
    }
    var url = RAW + "/" + encodeURIComponent(user) + "/" + encodeURIComponent(repo) + "/" +
      encodeURIComponent(branch) + "/" + path.split("/").map(encodeURIComponent).join("/");
    var r = await (opts.fetchFn || global.fetch)(url);
    if (!r.ok) throw new Error("Fichier illisible (" + r.status + ") : " + path);
    var text = await r.text();
    if (text.length <= MAX_INDEX_FILE_CHARS) cacheSet(key, text, opts.storage);
    return { text: text, fromCache: false };
  }

  /* ---------- index local déterministe (sans modèle) ---------- */
  function langOf(path) {
    var m = path.toLowerCase().match(/\.([a-z0-9]+)$/);
    if (!m) return "autre";
    var map = { js: "JavaScript", mjs: "JavaScript", ts: "TypeScript", html: "HTML", css: "CSS",
      py: "Python", json: "JSON", md: "Markdown", txt: "Texte", yml: "YAML", yaml: "YAML",
      sh: "Shell", webmanifest: "JSON", svg: "SVG", xml: "XML" };
    return map[m[1]] || m[1];
  }
  function extractFunctions(content) {
    var names = [], seen = {};
    var re = /(?:function\s+([A-Za-z_$][\w$]*)|(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function|\([^)]*\)\s*=>)|class\s+([A-Za-z_$][\w$]*)|def\s+([A-Za-z_]\w*))/g;
    var m;
    while ((m = re.exec(content)) !== null) {
      var name = m[1] || m[2] || m[3] || m[4];
      if (name && !seen[name]) { seen[name] = true; names.push(name); }
      if (names.length >= 80) break;
    }
    return names;
  }
  /* Relations : import/require/script src/link href résolus vers l'arbre. */
  function extractRelations(path, content, knownPaths) {
    var refs = [], seen = {};
    var re = /(?:from\s+|require\(\s*|import\s+|src=|href=)["']([^"']+)["']/g;
    var dir = path.indexOf("/") >= 0 ? path.slice(0, path.lastIndexOf("/")) : "";
    var m;
    while ((m = re.exec(content)) !== null) {
      var ref = m[1].split("?")[0];
      if (/^https?:\/\//.test(ref) || ref.indexOf("data:") === 0) continue;
      var parts = (dir ? dir.split("/") : []).concat(ref.split("/"));
      var out = [];
      parts.forEach(function (p) {
        if (p === "." || p === "") return;
        if (p === "..") out.pop(); else out.push(p);
      });
      var resolved = out.join("/");
      if (knownPaths[resolved] && resolved !== path && !seen[resolved]) {
        seen[resolved] = true; refs.push(resolved);
      }
    }
    return refs;
  }
  function summarize(path, content) {
    var lines = content.split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
    for (var i = 0; i < Math.min(lines.length, 12); i++) {
      var l = lines[i].replace(/^(\/\/+|\/\*+|\*+|#+|<!--|--+)\s*/, "").replace(/(\*\/|-->)\s*$/, "").trim();
      if (l.length >= 12 && !/^(use strict|<!DOCTYPE|<html|<head|import |from |const |let |var )/.test(l))
        return l.slice(0, 140);
    }
    return "";
  }

  /* Construit l'index depuis l'arbre + contenus texte fournis
     ({path: content}). Les fichiers sans contenu restent en métadonnées. */
  function buildIndex(treeInfo, contents) {
    contents = contents || {};
    var known = {};
    treeInfo.files.forEach(function (f) { known[f.path] = true; });
    var total = 0;
    var entries = treeInfo.files.map(function (f) {
      var content = typeof contents[f.path] === "string" ? contents[f.path] : null;
      var keep = null;
      if (content !== null && content.length <= MAX_INDEX_FILE_CHARS &&
          total + content.length <= MAX_INDEX_TOTAL_CHARS) {
        keep = content; total += content.length;
      }
      return {
        path: f.path, size: f.size, lang: langOf(f.path),
        text: TEXT_EXT.test(f.path),
        functions: content ? extractFunctions(content) : [],
        relations: content ? extractRelations(f.path, content, known) : [],
        summary: content ? summarize(f.path, content) : "",
        content: keep
      };
    });
    return { user: treeInfo.user, repo: treeInfo.repo, branch: treeInfo.branch,
             truncated: !!treeInfo.truncated, indexedAt: new Date().toISOString(),
             entries: entries };
  }

  function saveIndex(index, storage) {
    try { storageOf(storage).setItem(INDEX_KEY, JSON.stringify(index)); return true; }
    catch (e) {
      /* quota dépassé : réessayer sans les contenus (métadonnées seules) */
      try {
        var light = Object.assign({}, index, { entries: index.entries.map(function (e) {
          return Object.assign({}, e, { content: null });
        }) });
        storageOf(storage).setItem(INDEX_KEY, JSON.stringify(light));
        return true;
      } catch (e2) { return false; }
    }
  }
  function loadIndex(storage) {
    try {
      var raw = storageOf(storage).getItem(INDEX_KEY);
      var idx = raw ? JSON.parse(raw) : null;
      return idx && Array.isArray(idx.entries) ? idx : null;
    } catch (e) { return null; }
  }
  function clearIndex(storage) {
    try { storageOf(storage).removeItem(INDEX_KEY); } catch (e) {}
  }

  /* ---------- architecture / dépendances, affichage honnête ---------- */
  function architectureReport(index) {
    var byLang = {}, totalSize = 0, edges = 0, withContent = 0;
    index.entries.forEach(function (e) {
      byLang[e.lang] = (byLang[e.lang] || 0) + 1;
      totalSize += e.size || 0;
      edges += e.relations.length;
      if (e.content !== null && e.content !== undefined) withContent++;
    });
    var langs = Object.keys(byLang).sort(function (a, b) { return byLang[b] - byLang[a]; })
      .map(function (l) { return l + " (" + byLang[l] + ")"; }).join(", ");
    var biggest = index.entries.slice().sort(function (a, b) { return b.size - a.size; }).slice(0, 5)
      .map(function (e) { return "• " + e.path + " — " + Math.round(e.size / 102.4) / 10 + " Ko" +
        (e.summary ? " : " + e.summary : ""); }).join("\n");
    var entryPoints = index.entries.filter(function (e) {
      return /(^|\/)(index\.html|main\.[a-z]+|app\.js|README\.md)$/i.test(e.path);
    }).map(function (e) { return e.path; });
    var deps = [];
    index.entries.forEach(function (e) {
      e.relations.forEach(function (r) { deps.push("• " + e.path + " → " + r); });
    });
    return "📦 " + index.user + "/" + index.repo + " (" + index.branch + ") — " +
      index.entries.length + " fichiers, " + Math.round(totalSize / 102.4) / 10 + " Ko" +
      (index.truncated ? " ⚠️ arbre tronqué par GitHub" : "") + "\n" +
      "Langages : " + langs + "\n" +
      "Contenus indexés localement : " + withContent + "/" + index.entries.length + " fichiers\n" +
      (entryPoints.length ? "Points d'entrée : " + entryPoints.join(", ") + "\n" : "") +
      "Plus gros fichiers :\n" + biggest + "\n" +
      "Relations détectées (" + edges + ") :\n" + (deps.slice(0, 20).join("\n") || "• aucune détectée") +
      (deps.length > 20 ? "\n… et " + (deps.length - 20) + " autres" : "");
  }

  /* « Où est gérée X ? » : classement déterministe, fichiers cités. */
  function fold(s) { return (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function searchIndex(index, query) {
    var words = fold(query).match(/[a-z0-9_]{3,}/g) || [];
    if (!words.length) return [];
    return index.entries.map(function (e) {
      var score = 0, hits = [];
      words.forEach(function (w) {
        if (fold(e.path).indexOf(w) !== -1) { score += 3; hits.push("chemin"); }
        e.functions.forEach(function (fn) {
          if (fold(fn).indexOf(w) !== -1) { score += 4; hits.push("fonction " + fn + "()"); }
        });
        if (e.summary && fold(e.summary).indexOf(w) !== -1) { score += 1; hits.push("résumé"); }
        if (e.content && fold(e.content).indexOf(w) !== -1) score += 1;
      });
      return { path: e.path, score: score, hits: hits.slice(0, 4) };
    }).filter(function (r) { return r.score > 0; })
      .sort(function (a, b) { return b.score - a.score; }).slice(0, 8);
  }

  /* Contexte budgété depuis l'index : signatures voisines pour une mission. */
  function contextFromIndex(index, mission, budgetTokens) {
    budgetTokens = budgetTokens || 700;
    var maxChars = Math.floor(budgetTokens * 3.5);
    var ranked = searchIndex(index, mission);
    var lines = ["Projet " + index.user + "/" + index.repo + " (" + index.entries.length + " fichiers indexés)."];
    var used = lines[0].length;
    ranked.forEach(function (r) {
      var e = index.entries.filter(function (x) { return x.path === r.path; })[0];
      if (!e) return;
      var line = "- " + e.path + (e.functions.length ? " : " + e.functions.slice(0, 12).join(", ") : "") +
        (e.relations.length ? " [→ " + e.relations.join(", ") + "]" : "");
      if (used + line.length + 1 <= maxChars) { lines.push(line); used += line.length + 1; }
    });
    return lines.length > 1 ? lines.join("\n") : "";
  }

  var api = {
    fetchTree: fetchTree, fetchFile: fetchFile, buildIndex: buildIndex,
    saveIndex: saveIndex, loadIndex: loadIndex, clearIndex: clearIndex,
    architectureReport: architectureReport, searchIndex: searchIndex,
    contextFromIndex: contextFromIndex, extractFunctions: extractFunctions,
    extractRelations: extractRelations, langOf: langOf, TEXT_EXT: TEXT_EXT
  };
  global.TonDotGitHub = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
