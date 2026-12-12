/* TON-DOT v46 — Moteur agent développeur, Lots 1-2 (100 % local, aucune écriture GitHub).
   Principe : le modèle propose, le code dispose. Le modèle ne produit jamais un
   fichier libre : uniquement une opération JSON structurée (ancre exacte +
   remplacement), validée ici par du code déterministe avant tout affichage.
   Aucune exécution de code, aucun réseau, aucun secret. */
(function (global) {
  "use strict";

  var MAX_OP_CHARS = 6000;      /* taille plafond d'une opération proposée */
  var MAX_FILE_CHARS = 200000;  /* copie locale de travail */
  var MAX_ATTEMPTS = 3;         /* essais de correction par micro-tâche */
  var CONTEXT_BUDGET_TOKENS = 2500;

  var TASK_TYPES = ["corriger", "ajouter_fonction", "ajouter_test", "renommer", "documenter", "refactorer"];

  /* ---------- secrets (mêmes détecteurs que l'analyse v43) ---------- */
  var SECRET_RE = /\b(sk-[A-Za-z0-9]{8,}|ghp_[A-Za-z0-9]{8,}|github_pat_[A-Za-z0-9_]{8,}|AKIA[0-9A-Z]{16})\b/;
  var SECRET_ASSIGN_RE = /(api[_-]?key|password|passwd|secret|token)\s*[:=]\s*["'][^"']{8,}["']/i;
  function detectSecret(text) {
    if (typeof text !== "string") return null;
    var m = text.match(SECRET_RE) || text.match(SECRET_ASSIGN_RE);
    return m ? "secret possible détecté (" + m[0].slice(0, 12) + "…)" : null;
  }

  /* ---------- vérification syntaxique locale, sans exécution ----------
     Analyseur maison : chaînes, commentaires, gabarits et équilibre des
     délimiteurs. Ce n'est pas un parseur complet : il bloque les erreurs
     grossières avant approbation ; les vrais tests viendront de GitHub
     Actions (lot 4). Aucun eval, aucune Function (CSP l'interdit). */
  function checkSyntax(code) {
    var errors = [];
    var stack = [];
    var pairs = { "(": ")", "[": "]", "{": "}" };
    var closers = { ")": "(", "]": "[", "}": "{" };
    var i = 0, line = 1, state = "code"; /* code | line | block | sq | dq | tpl | regex */
    var tplDepth = [];
    var lastSignificant = "";
    while (i < code.length) {
      var c = code[i], n = code[i + 1] || "";
      if (c === "\n") line++;
      if (state === "line") { if (c === "\n") state = "code"; i++; continue; }
      if (state === "block") { if (c === "*" && n === "/") { state = "code"; i += 2; continue; } i++; continue; }
      if (state === "sq" || state === "dq") {
        if (c === "\\") { i += 2; continue; }
        if (c === "\n") { errors.push("ligne " + line + " : chaîne non fermée"); state = "code"; i++; continue; }
        if ((state === "sq" && c === "'") || (state === "dq" && c === '"')) state = "code";
        i++; continue;
      }
      if (state === "tpl") {
        if (c === "\\") { i += 2; continue; }
        if (c === "$" && n === "{") { tplDepth.push(stack.length); stack.push("{"); state = "code"; i += 2; continue; }
        if (c === "`") state = "code";
        i++; continue;
      }
      if (state === "regex") {
        if (c === "\\") { i += 2; continue; }
        if (c === "[") { /* classe de caractères : ] ne ferme pas */ 
          i++;
          while (i < code.length && code[i] !== "]") { if (code[i] === "\\") i++; i++; }
          i++; continue;
        }
        if (c === "/") state = "code";
        if (c === "\n") { errors.push("ligne " + line + " : expression régulière non fermée"); state = "code"; }
        i++; continue;
      }
      /* état code */
      if (c === "/" && n === "/") { state = "line"; i += 2; continue; }
      if (c === "/" && n === "*") { state = "block"; i += 2; continue; }
      if (c === "'") { state = "sq"; i++; continue; }
      if (c === '"') { state = "dq"; i++; continue; }
      if (c === "`") { state = "tpl"; i++; continue; }
      if (c === "/" && /[(,=:[!&|?;{+\-*%<>]/.test(lastSignificant || "(")) { state = "regex"; i++; continue; }
      if (pairs[c]) { stack.push(c); lastSignificant = c; i++; continue; }
      if (closers[c]) {
        if (!stack.length || stack[stack.length - 1] !== closers[c]) {
          errors.push("ligne " + line + " : « " + c + " » sans ouverture correspondante");
        } else {
          stack.pop();
          if (c === "}" && tplDepth.length && stack.length === tplDepth[tplDepth.length - 1]) {
            tplDepth.pop(); state = "tpl";
          }
        }
        lastSignificant = c; i++; continue;
      }
      if (!/\s/.test(c)) lastSignificant = c;
      i++;
    }
    if (state === "sq" || state === "dq" || state === "tpl") errors.push("chaîne ou gabarit non fermé en fin de fichier");
    if (state === "block") errors.push("commentaire /* non fermé");
    if (stack.length) errors.push("délimiteurs non fermés : " + stack.join(" "));
    return { ok: errors.length === 0, errors: errors };
  }

  /* ---------- opérations structurées ---------- */
  function countOccurrences(haystack, needle) {
    if (!needle) return 0;
    var count = 0, idx = 0;
    while ((idx = haystack.indexOf(needle, idx)) !== -1) { count++; idx += needle.length; }
    return count;
  }

  /* Extrait le premier objet JSON d'une sortie modèle (tolère les fences). */
  function extractJson(text) {
    if (typeof text !== "string") return null;
    var cleaned = text.replace(/```(?:json)?/gi, "");
    var start = cleaned.indexOf("{");
    if (start === -1) return null;
    var depth = 0, inStr = false, esc = false;
    for (var i = start; i < cleaned.length; i++) {
      var c = cleaned[i];
      if (esc) { esc = false; continue; }
      if (c === "\\") { esc = true; continue; }
      if (c === '"') inStr = !inStr;
      if (!inStr) {
        if (c === "{") depth++;
        if (c === "}") { depth--; if (depth === 0) {
          try { return JSON.parse(cleaned.slice(start, i + 1)); } catch (e) { return null; }
        } }
      }
    }
    return null;
  }

  /* Valide une opération proposée contre le contenu réel du fichier.
     Retourne {ok, errors[], op} — rien n'est appliqué ici. */
  function validateOperation(op, fileContent, filename) {
    var errors = [];
    if (!op || typeof op !== "object") return { ok: false, errors: ["sortie non JSON ou illisible"] };
    var allowed = ["remplacer", "ajouter_apres", "ajouter_fin"];
    if (allowed.indexOf(op.type) === -1) errors.push("type d'opération inconnu : " + String(op.type));
    if (filename && op.fichier && op.fichier !== filename) errors.push("fichier visé différent : " + op.fichier);
    var nouveau = op.type === "remplacer" ? op.nouveau : op.code;
    if (typeof nouveau !== "string" || !nouveau.trim()) errors.push("code proposé vide");
    if (typeof nouveau === "string" && nouveau.length > MAX_OP_CHARS)
      errors.push("code proposé trop long (" + nouveau.length + " > " + MAX_OP_CHARS + " caractères) : découpe la tâche");
    var secret = detectSecret(nouveau || "");
    if (secret) errors.push(secret + " — proposition refusée");
    if (op.type === "remplacer" || op.type === "ajouter_apres") {
      var anchor = op.type === "remplacer" ? op.ancre : op.apres;
      if (typeof anchor !== "string" || anchor.length < 4) errors.push("ancre absente ou trop courte");
      else {
        var occ = countOccurrences(fileContent, anchor);
        if (occ === 0) errors.push("ancre introuvable dans le fichier réel : recopie le texte exact");
        if (occ > 1) errors.push("ancre présente " + occ + " fois : allonge-la pour la rendre unique");
      }
      if (op.type === "remplacer" && anchor === nouveau) errors.push("remplacement identique à l'original");
    }
    if (errors.length) return { ok: false, errors: errors };
    var applied = applyOperation(op, fileContent);
    if (applied.length > MAX_FILE_CHARS) return { ok: false, errors: ["fichier résultant trop gros"] };
    if (/\.js$/i.test(filename || op.fichier || "")) {
      var syn = checkSyntax(applied);
      if (!syn.ok) return { ok: false, errors: syn.errors.map(function (e) { return "syntaxe : " + e; }) };
    }
    return { ok: true, errors: [], op: op, result: applied };
  }

  function applyOperation(op, fileContent) {
    if (op.type === "remplacer") return fileContent.replace(op.ancre, function () { return op.nouveau; });
    if (op.type === "ajouter_apres") return fileContent.replace(op.apres, function (m) { return m + "\n" + op.code; });
    if (op.type === "ajouter_fin") return fileContent.replace(/\s*$/, "") + "\n\n" + op.code + "\n";
    return fileContent;
  }

  /* ---------- diff calculé par le moteur (LCS par lignes) ---------- */
  function computeDiff(before, after) {
    var a = before.split("\n"), b = after.split("\n");
    var m = a.length, n = b.length;
    /* borne mémoire : au-delà, diff simplifié par préfixe/suffixe communs */
    if (m * n > 400000) {
      var p = 0; while (p < m && p < n && a[p] === b[p]) p++;
      var s = 0; while (s < m - p && s < n - p && a[m - 1 - s] === b[n - 1 - s]) s++;
      var out = [];
      for (var i = p; i < m - s; i++) out.push("- " + a[i]);
      for (var j = p; j < n - s; j++) out.push("+ " + b[j]);
      return out.join("\n");
    }
    var dp = [];
    for (var x = 0; x <= m; x++) { dp.push(new Array(n + 1).fill(0)); }
    for (var i2 = m - 1; i2 >= 0; i2--)
      for (var j2 = n - 1; j2 >= 0; j2--)
        dp[i2][j2] = a[i2] === b[j2] ? dp[i2 + 1][j2 + 1] + 1 : Math.max(dp[i2 + 1][j2], dp[i2][j2 + 1]);
    var lines = [], i3 = 0, j3 = 0, ctx = [];
    function flushCtx() {
      if (ctx.length > 6) { lines.push("  … (" + (ctx.length - 4) + " lignes inchangées)"); ctx = ctx.slice(-2); }
      ctx.forEach(function (l) { lines.push(l); }); ctx = [];
    }
    while (i3 < m && j3 < n) {
      if (a[i3] === b[j3]) { ctx.push("  " + a[i3]); i3++; j3++; }
      else if (dp[i3 + 1][j3] >= dp[i3][j3 + 1]) { flushCtx(); lines.push("- " + a[i3]); i3++; }
      else { flushCtx(); lines.push("+ " + b[j3]); j3++; }
    }
    while (i3 < m) { flushCtx(); lines.push("- " + a[i3]); i3++; }
    while (j3 < n) { flushCtx(); lines.push("+ " + b[j3]); j3++; }
    if (ctx.length) { lines.push("  …"); }
    return lines.join("\n");
  }

  /* ---------- outils déterministes (sans modèle) ---------- */
  function renameExact(code, oldName, newName) {
    if (!/^[A-Za-z_$][\w$]*$/.test(oldName) || !/^[A-Za-z_$][\w$]*$/.test(newName))
      return { ok: false, errors: ["nom invalide"] };
    var re = new RegExp("\\b" + oldName.replace(/\$/g, "\\$") + "\\b", "g");
    var count = (code.match(re) || []).length;
    if (!count) return { ok: false, errors: ["« " + oldName + " » introuvable"] };
    var result = code.replace(re, newName);
    var syn = checkSyntax(result);
    if (!syn.ok) return { ok: false, errors: syn.errors };
    return { ok: true, result: result, occurrences: count,
             op: { type: "renommer", fichier: null, raison: oldName + " → " + newName + " (" + count + " occurrences)" } };
  }

  var TEMPLATES = {
    test_unitaire: function (fnName) {
      return "// Test unitaire généré par TON-DOT (à compléter)\n" +
        "function test_" + fnName + "() {\n" +
        "  const cas = [\n    // [entrée, résultat attendu]\n  ];\n" +
        "  let ok = 0;\n" +
        "  for (const [entree, attendu] of cas) {\n" +
        "    if (" + fnName + "(entree) === attendu) ok++;\n" +
        "    else console.error('ÉCHEC', entree, 'attendu', attendu);\n  }\n" +
        "  console.log(ok + '/' + cas.length + ' tests réussis');\n  return ok === cas.length;\n}";
    },
    fonction_squelette: function (fnName) {
      return "/**\n * " + fnName + " — à décrire.\n * @param {*} entree\n * @returns {*}\n */\n" +
        "function " + fnName + "(entree) {\n  // TODO: implémenter\n  return entree;\n}";
    }
  };

  /* ---------- décomposition en micro-tâches typées ---------- */
  function classifyTask(text) {
    var v = (text || "").toLowerCase();
    if (/renomm/.test(v)) return "renommer";
    if (/test/.test(v)) return "ajouter_test";
    if (/document|commentaire|readme/.test(v)) return "documenter";
    if (/refactor|nettoy|simplifi/.test(v)) return "refactorer";
    if (/ajout|crée|cree|nouvelle fonction|implément/.test(v)) return "ajouter_fonction";
    return "corriger";
  }

  function decomposeDevMission(mission, filename) {
    var type = classifyTask(mission);
    var tasks = [
      { id: "t1", type: "analyser", objectif: "Analyser " + (filename || "le fichier") + " (fonctions, risques, TODO)",
        fichier: filename || null, critere: "rapport d'analyse affiché", etat: "a_faire", essais: 0 },
      { id: "t2", type: type, objectif: mission,
        fichier: filename || null,
        critere: type === "renommer" ? "toutes les occurrences renommées, syntaxe valide"
          : "opération JSON validée (ancre unique, syntaxe, aucun secret) et diff affiché",
        etat: "a_faire", essais: 0 },
      { id: "t3", type: "verifier", objectif: "Vérifier le résultat (syntaxe, analyse statique avant/après)",
        fichier: filename || null, critere: "aucune nouvelle erreur statique", etat: "a_faire", essais: 0 }
    ];
    return tasks;
  }

  /* ---------- contexte budgété ---------- */
  function estimateTokens(text) { return Math.ceil((text || "").length / 3.5); }

  /* Sélectionne le bloc pertinent du fichier autour des mots-clés de la
     mission, dans le budget. Ne tronque jamais silencieusement : signale. */
  function selectContext(fileContent, mission, budgetTokens) {
    budgetTokens = budgetTokens || CONTEXT_BUDGET_TOKENS;
    var maxChars = Math.floor(budgetTokens * 3.5);
    if (fileContent.length <= maxChars)
      return { text: fileContent, truncated: false, tokens: estimateTokens(fileContent) };
    var words = (mission || "").toLowerCase().match(/[a-zàâéèêîôûç_][a-zàâéèêîôûç0-9_]{3,}/g) || [];
    var lines = fileContent.split("\n");
    var scored = lines.map(function (l, i) {
      var low = l.toLowerCase(), score = 0;
      words.forEach(function (w) { if (low.indexOf(w) !== -1) score++; });
      if (/^\s*(function|const|let|var|class)\s/.test(l)) score += 0.5;
      return { i: i, score: score };
    }).filter(function (x) { return x.score > 0; })
      .sort(function (a, b) { return b.score - a.score; });
    var keep = {};
    var used = 0;
    scored.forEach(function (x) {
      for (var d = -6; d <= 12; d++) {
        var idx = x.i + d;
        if (idx < 0 || idx >= lines.length || keep[idx]) continue;
        if (used + lines[idx].length + 1 > maxChars) continue;
        keep[idx] = true; used += lines[idx].length + 1;
      }
    });
    var out = [], last = -2;
    Object.keys(keep).map(Number).sort(function (a, b) { return a - b; }).forEach(function (idx) {
      if (idx > last + 1) out.push("// … (lignes " + (last + 2) + " à " + idx + " omises, contexte budgété)");
      out.push(lines[idx]); last = idx;
    });
    var text = out.join("\n");
    return { text: text, truncated: true, tokens: estimateTokens(text) };
  }

  /* ---------- prompt contraint pour le modèle ---------- */
  function buildPrompt(task, filename, contextText, previousError, extraContext) {
    var system = "Tu es un ouvrier de code encadré. Tu réponds UNIQUEMENT par un objet JSON, sans texte autour. " +
      "Formats acceptés : " +
      '{"type":"remplacer","fichier":"' + filename + '","ancre":"<texte EXACT copié du fichier>","nouveau":"<remplacement>","raison":"<courte>"} ' +
      'ou {"type":"ajouter_apres","fichier":"' + filename + '","apres":"<texte EXACT>","code":"<nouveau code>","raison":"<courte>"} ' +
      'ou {"type":"ajouter_fin","fichier":"' + filename + '","code":"<nouveau code>","raison":"<courte>"}. ' +
      "L'ancre doit être recopiée caractère pour caractère et n'apparaître qu'une fois. " +
      "Code court (moins de 40 lignes), aucun secret, aucune clé. Si tu ne sais pas, réponds {\"type\":\"impossible\",\"raison\":\"...\"}.";
    var user = "Mission : " + task.objectif + "\nFichier : " + filename +
      (extraContext ? "\n--- INDEX DU PROJET (signatures voisines) ---\n" + extraContext : "") +
      "\n--- CONTENU ---\n" + contextText + "\n--- FIN ---";
    if (previousError) user += "\nTa proposition précédente a été rejetée : " + previousError + "\nCorrige et renvoie uniquement le JSON.";
    return [{ role: "system", content: system }, { role: "user", content: user }];
  }

  /* ---------- boucle générer → valider → corriger (plafonnée) ----------
     generateFn(messages) -> Promise<string> : injectée (modèle réel dans
     l'app, simulée et étiquetée dans les tests). Aucune application ici :
     retourne la proposition validée + diff, à approuver par Broklin. */
  async function runMicroTask(task, filename, fileContent, generateFn, onStep, extraContext) {
    var ctx = selectContext(fileContent, task.objectif);
    var lastError = null;
    for (var attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      task.essais = attempt;
      if (onStep) onStep("essai " + attempt + "/" + MAX_ATTEMPTS);
      var raw;
      try { raw = await generateFn(buildPrompt(task, filename, ctx.text, lastError, extraContext)); }
      catch (e) { return { ok: false, attempts: attempt, errors: ["génération impossible : " + (e && e.message || e)] }; }
      var op = extractJson(raw);
      if (op && op.type === "impossible")
        return { ok: false, attempts: attempt, errors: ["le modèle déclare la tâche impossible : " + (op.raison || "sans raison")] };
      var v = validateOperation(op, fileContent, filename);
      if (v.ok) {
        return { ok: true, attempts: attempt, op: v.op, result: v.result,
                 diff: computeDiff(fileContent, v.result), contextTokens: ctx.tokens,
                 contextTruncated: ctx.truncated };
      }
      lastError = v.errors.join(" ; ");
      if (onStep) onStep("rejet : " + lastError);
    }
    return { ok: false, attempts: MAX_ATTEMPTS, errors: ["échec après " + MAX_ATTEMPTS + " essais — dernier rejet : " + lastError] };
  }

  /* ---------- état de mission persisté (reprise) ---------- */
  var STORAGE_KEY = "tondot-dev-mission";
  function saveMission(state, storage) {
    try { (storage || global.localStorage).setItem(STORAGE_KEY, JSON.stringify(state)); return true; }
    catch (e) { return false; }
  }
  /* v45 correctif 1 : la proposition validée (résultat + diff + étiquette)
     est persistée AVEC la mission dès validation, pour survivre à la
     fermeture de l'app. Forme vérifiée à la relecture : une proposition
     corrompue est écartée, jamais réaffichée ni appliquée. */
  function validProposal(p) {
    return !!p && typeof p === "object" &&
      typeof p.result === "string" && p.result.length <= MAX_FILE_CHARS &&
      typeof p.diff === "string" && typeof p.label === "string" &&
      typeof p.taskId === "string" && !detectSecret(p.result);
  }
  function loadMission(storage) {
    try {
      var raw = (storage || global.localStorage).getItem(STORAGE_KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      if (!s || !Array.isArray(s.tasks) || typeof s.mission !== "string") return null;
      if (s.proposal && !validProposal(s.proposal)) s.proposal = null;
      return s;
    } catch (e) { return null; }
  }
  /* v45 correctif 2 (logique pure, testable) : approbation = écrire la copie
     modifiée, cocher l'étape proposée et la vérification, effacer la
     proposition. L'appelant persiste l'état IMMÉDIATEMENT après, avant
     tout affichage ou analyse. Retourne false si rien à approuver.
     v46 (anomalie capture 22:14) : l'étape visée est retrouvée par son id
     (proposal.taskId) même si son état n'est plus « propose » après une
     reprise, et l'étape [verifier] n'est cochée qu'après contrôle statique
     réel du résultat (syntaxe + aucun secret) ; sinon elle passe « echoue »
     et le détail est conservé dans state.lastVerification. */
  function approveProposal(state) {
    if (!state || !validProposal(state.proposal)) return false;
    var taskId = state.proposal.taskId;
    state.content = state.proposal.result;
    var syn = /\.js$/i.test(state.filename || "") ? checkSyntax(state.content) : { ok: true, errors: [] };
    var secret = detectSecret(state.content);
    var verified = syn.ok && !secret;
    state.lastVerification = verified
      ? "syntaxe et secrets : OK après application"
      : "échec vérification : " + syn.errors.concat(secret ? [secret] : []).join(" ; ");
    state.tasks.forEach(function (t) {
      if (t.id === taskId || t.etat === "propose") t.etat = "applique";
      else if (t.type === "verifier") t.etat = verified ? "applique" : "echoue";
    });
    state.proposal = null;
    return true;
  }
  /* v46 (anomalie capture 22:14) : re-cliquer « Décomposer » sur la même
     mission ne doit pas effacer l'avancement (étapes cochées, proposition).
     Même mission + même fichier + même code → état conservé tel quel.
     Code modifié à la main → nouvelle décomposition, proposition écartée
     (elle visait l'ancien code). Mission différente → nouvelle mission. */
  function redecomposePreserving(state, mission, filename, content) {
    if (state && state.mission === mission && state.filename === filename &&
        state.content === content && Array.isArray(state.tasks)) {
      return { state: state, preserved: true };
    }
    var tasks = decomposeDevMission(mission, filename);
    tasks[0].etat = "applique"; /* analyse statique immédiate */
    return { state: { mission: mission, filename: filename, content: content,
                      proposal: null, tasks: tasks }, preserved: false };
  }
  function clearMission(storage) {
    try { (storage || global.localStorage).removeItem(STORAGE_KEY); } catch (e) {}
  }

  var api = {
    TASK_TYPES: TASK_TYPES, MAX_ATTEMPTS: MAX_ATTEMPTS,
    CONTEXT_BUDGET_TOKENS: CONTEXT_BUDGET_TOKENS,
    detectSecret: detectSecret, checkSyntax: checkSyntax,
    extractJson: extractJson, validateOperation: validateOperation,
    applyOperation: applyOperation, computeDiff: computeDiff,
    renameExact: renameExact, TEMPLATES: TEMPLATES,
    classifyTask: classifyTask, decomposeDevMission: decomposeDevMission,
    estimateTokens: estimateTokens, selectContext: selectContext,
    buildPrompt: buildPrompt, runMicroTask: runMicroTask,
    saveMission: saveMission, loadMission: loadMission, clearMission: clearMission,
    validProposal: validProposal, approveProposal: approveProposal,
    redecomposePreserving: redecomposePreserving
  };
  global.TonDotDev = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
