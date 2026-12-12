/* TON-DOT v47 — Lot 3 : écriture GitHub via GitHub App (device flow).
   Règles par construction :
   - aucun client_secret, jamais ; Client ID saisi par Broklin (public) ;
   - jeton utilisateur stocké uniquement sur l'appareil, chiffré AES-GCM
     (clé dérivée PBKDF2 d'un code personnel, jamais stocké) ;
   - écriture uniquement sur une branche tondot/<mission>, jamais main,
     jamais suppression de fichier/branche/dépôt, jamais force-push ;
   - dépôt cible obligatoirement présent dans l'installation de l'App ;
   - aucune écriture sans approbation explicite + diff affiché au préalable.
   Note honnête CORS : github.com/login/* n'envoie pas d'en-têtes CORS,
   une PWA ne peut donc pas appeler ces 2 endpoints directement. Le code
   accepte un relais d'authentification configurable (mini-Worker gratuit
   fourni dans proxy/, limité à ces 2 URL, aucun secret) ; sans relais,
   la tentative directe échoue avec un message clair. api.github.com,
   lui, accepte les appels navigateur. */
(function (global) {
  "use strict";

  var API = "https://api.github.com";
  var AUTH_BASE = "https://github.com";
  var CONFIG_KEY = "tondot-gh-app-config";   /* {clientId, proxyUrl} — public */
  var VAULT_KEY = "tondot-gh-token-vault";   /* jeton chiffré, jamais en clair */
  var PBKDF2_ITER = 150000;

  function storageOf(s) { return s || global.localStorage; }
  function subtleOf(c) { return (c || global.crypto).subtle; }

  /* ---------- configuration publique (Client ID, relais) ---------- */
  function loadConfig(storage) {
    try {
      var c = JSON.parse(storageOf(storage).getItem(CONFIG_KEY) || "null");
      return c && typeof c === "object" ? { clientId: c.clientId || "", proxyUrl: c.proxyUrl || "" }
                                        : { clientId: "", proxyUrl: "" };
    } catch (e) { return { clientId: "", proxyUrl: "" }; }
  }
  function saveConfig(cfg, storage) {
    var clean = { clientId: String(cfg.clientId || "").trim(),
                  proxyUrl: String(cfg.proxyUrl || "").trim().replace(/\/+$/, "") };
    if (clean.proxyUrl && !/^https:\/\/[a-z0-9.-]+\.workers\.dev$/i.test(clean.proxyUrl))
      throw new Error("Relais refusé : seule une adresse https://…workers.dev (ton mini-Worker) est acceptée par la politique de sécurité de l'app.");
    storageOf(storage).setItem(CONFIG_KEY, JSON.stringify(clean));
    return clean;
  }

  /* ---------- coffre du jeton : AES-GCM + PBKDF2(code personnel) ---------- */
  function b64(bytes) {
    var s = ""; bytes.forEach(function (b) { s += String.fromCharCode(b); });
    return global.btoa(s);
  }
  function unb64(str) {
    var s = global.atob(str), out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  async function deriveKey(code, salt, cryptoObj) {
    var subtle = subtleOf(cryptoObj);
    var km = await subtle.importKey("raw", new TextEncoder().encode(code), "PBKDF2", false, ["deriveKey"]);
    return subtle.deriveKey({ name: "PBKDF2", salt: salt, iterations: PBKDF2_ITER, hash: "SHA-256" },
      km, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function storeToken(tokenObj, code, opts) {
    opts = opts || {};
    if (!code || code.length < 6) throw new Error("Code personnel trop court (6 caractères minimum) : il protège le jeton sur l'appareil.");
    if (!tokenObj || !tokenObj.access_token) throw new Error("Jeton absent : rien à stocker.");
    var cryptoObj = opts.crypto || global.crypto;
    var salt = cryptoObj.getRandomValues(new Uint8Array(16));
    var iv = cryptoObj.getRandomValues(new Uint8Array(12));
    var key = await deriveKey(code, salt, cryptoObj);
    var cipher = await subtleOf(cryptoObj).encrypt({ name: "AES-GCM", iv: iv }, key,
      new TextEncoder().encode(JSON.stringify(tokenObj)));
    storageOf(opts.storage).setItem(VAULT_KEY, JSON.stringify({
      v: 1, salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(cipher))
    }));
    return true;
  }
  async function loadToken(code, opts) {
    opts = opts || {};
    var raw = storageOf(opts.storage).getItem(VAULT_KEY);
    if (!raw) return null;
    var box = JSON.parse(raw);
    var key = await deriveKey(code, unb64(box.salt), opts.crypto);
    var plain;
    try {
      plain = await subtleOf(opts.crypto).decrypt({ name: "AES-GCM", iv: unb64(box.iv) }, key, unb64(box.data));
    } catch (e) { throw new Error("Code personnel incorrect : jeton non déverrouillé."); }
    return JSON.parse(new TextDecoder().decode(plain));
  }
  function hasStoredToken(storage) {
    try { return !!storageOf(storage).getItem(VAULT_KEY); } catch (e) { return false; }
  }
  function eraseToken(storage) {
    try { storageOf(storage).removeItem(VAULT_KEY); } catch (e) {}
  }

  /* ---------- device flow (aucun secret) ---------- */
  function authUrl(cfg, path) { return (cfg.proxyUrl || AUTH_BASE) + path; }
  async function postForm(url, params, fetchFn) {
    var body = new URLSearchParams(params).toString();
    var r;
    try {
      r = await (fetchFn || global.fetch)(url, {
        method: "POST",
        headers: { "Accept": "application/json", "Content-Type": "application/x-www-form-urlencoded" },
        body: body
      });
    } catch (e) {
      throw new Error("Connexion GitHub impossible depuis le navigateur (github.com bloque ces appels directs, CORS). " +
        "Configure ton relais d'authentification gratuit (voir le guide Lot 3), puis réessaie. Aucun jeton n'a été créé.");
    }
    var data = await r.json().catch(function () { return {}; });
    return { status: r.status, data: data };
  }
  async function requestDeviceCode(cfg, fetchFn) {
    if (!cfg.clientId) throw new Error("Client ID manquant : crée d'abord ta GitHub App (guide Lot 3) et colle son Client ID.");
    var res = await postForm(authUrl(cfg, "/login/device/code"),
      { client_id: cfg.clientId }, fetchFn);
    if (!res.data.device_code || !res.data.user_code)
      throw new Error("GitHub n'a pas fourni de code (" + (res.data.error || res.status) + "). Vérifie le Client ID et que « Enable Device Flow » est coché dans l'App.");
    return { deviceCode: res.data.device_code, userCode: res.data.user_code,
             verificationUri: res.data.verification_uri || "https://github.com/login/device",
             expiresIn: res.data.expires_in || 900, interval: res.data.interval || 5 };
  }
  /* Une tentative d'échange ; retourne {state: pending|slow_down|ok|error,...} */
  async function pollOnce(cfg, deviceCode, fetchFn) {
    var res = await postForm(authUrl(cfg, "/login/oauth/access_token"), {
      client_id: cfg.clientId, device_code: deviceCode,
      grant_type: "urn:ietf:params:oauth:grant-type:device_code"
    }, fetchFn);
    var d = res.data;
    if (d.access_token) return { state: "ok", token: {
      access_token: d.access_token, refresh_token: d.refresh_token || "",
      expires_at: d.expires_in ? Date.now() + d.expires_in * 1000 : 0,
      refresh_expires_at: d.refresh_token_expires_in ? Date.now() + d.refresh_token_expires_in * 1000 : 0,
      scope: d.scope || "", token_type: d.token_type || "bearer" } };
    if (d.error === "authorization_pending") return { state: "pending" };
    if (d.error === "slow_down") return { state: "slow_down", interval: d.interval || 10 };
    if (d.error === "expired_token") return { state: "error", message: "Code expiré : recommence la connexion." };
    if (d.error === "access_denied") return { state: "error", message: "Connexion refusée sur GitHub : aucun jeton créé." };
    if (d.error === "device_flow_disabled") return { state: "error", message: "Device flow désactivé dans ta GitHub App : coche « Enable Device Flow » (guide Lot 3)." };
    return { state: "error", message: "GitHub : " + (d.error_description || d.error || res.status) };
  }
  async function refreshToken(cfg, tokenObj, fetchFn) {
    if (!tokenObj.refresh_token) throw new Error("Pas de jeton de renouvellement : reconnecte-toi.");
    var res = await postForm(authUrl(cfg, "/login/oauth/access_token"), {
      client_id: cfg.clientId, grant_type: "refresh_token",
      refresh_token: tokenObj.refresh_token
    }, fetchFn);
    if (!res.data.access_token)
      throw new Error("Renouvellement refusé (" + (res.data.error || res.status) + ") : reconnecte-toi.");
    return { access_token: res.data.access_token,
             refresh_token: res.data.refresh_token || tokenObj.refresh_token,
             expires_at: res.data.expires_in ? Date.now() + res.data.expires_in * 1000 : 0,
             refresh_expires_at: res.data.refresh_token_expires_in ? Date.now() + res.data.refresh_token_expires_in * 1000 : tokenObj.refresh_expires_at || 0,
             scope: res.data.scope || tokenObj.scope || "", token_type: "bearer" };
  }

  /* ---------- API authentifiée (api.github.com accepte le navigateur) ---------- */
  async function api(token, method, path, body, fetchFn) {
    if (!token) throw new Error("Aucun jeton déverrouillé : aucune écriture possible. Connecte-toi d'abord.");
    var r = await (fetchFn || global.fetch)(API + path, {
      method: method,
      headers: { "Accept": "application/vnd.github+json",
                 "Authorization": "Bearer " + token,
                 "X-GitHub-Api-Version": "2022-11-28" },
      body: body ? JSON.stringify(body) : undefined
    });
    var data = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error("GitHub " + r.status + " sur " + method + " " + path + " : " +
      (data.message || "erreur inconnue"));
    return data;
  }

  /* Dépôts accessibles via l'installation de l'App (liste blanche réelle). */
  async function listInstalledRepos(token, fetchFn) {
    var inst = await api(token, "GET", "/user/installations", null, fetchFn);
    var repos = [];
    var list = inst.installations || [];
    for (var i = 0; i < list.length; i++) {
      var page = await api(token, "GET",
        "/user/installations/" + list[i].id + "/repositories?per_page=100", null, fetchFn);
      (page.repositories || []).forEach(function (r) {
        repos.push({ owner: r.owner.login, repo: r.name, fullName: r.full_name,
                     defaultBranch: r.default_branch || "main", private: !!r.private });
      });
    }
    return repos;
  }

  /* ---------- garde-fous par construction ---------- */
  function slugMission(mission) {
    var s = (mission || "mission").toLowerCase().normalize("NFD")
      .replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
    return s || "mission";
  }
  function branchForMission(mission) { return "tondot/" + slugMission(mission); }
  function assertWritableBranch(branch, defaultBranch) {
    if (!/^tondot\/[a-z0-9][a-z0-9-]*$/.test(branch || ""))
      throw new Error("Branche refusée : seule une branche tondot/<mission> est writable par TON-DOT.");
    if (branch === defaultBranch || branch === "main" || branch === "master")
      throw new Error("Écriture sur la branche par défaut refusée par construction.");
    return branch;
  }
  function assertFilesWritable(files) {
    if (!Array.isArray(files) || !files.length) throw new Error("Aucun fichier à écrire.");
    files.forEach(function (f) {
      if (!f || !f.path || typeof f.content !== "string")
        throw new Error("Fichier invalide (chemin ou contenu manquant).");
      if (f.sha === null || f.delete === true || f.content === null)
        throw new Error("Suppression de fichier refusée par construction : " + f.path);
      if (/(^|\/)\.\.(\/|$)/.test(f.path) || f.path.charAt(0) === "/")
        throw new Error("Chemin refusé : " + f.path);
      if (f.content.length > 400000)
        throw new Error("Fichier trop gros pour l'écriture API (texte/code uniquement) : " + f.path);
    });
    return files;
  }
  function assertRepoAllowed(allowedRepos, owner, repo) {
    var ok = (allowedRepos || []).some(function (r) {
      return r.owner.toLowerCase() === String(owner).toLowerCase() &&
             r.repo.toLowerCase() === String(repo).toLowerCase();
    });
    if (!ok) throw new Error("Dépôt refusé : " + owner + "/" + repo +
      " n'est pas dans l'installation de ta GitHub App. Installe l'App sur ce seul dépôt (guide Lot 3), ou choisis un dépôt déjà autorisé.");
    return true;
  }

  /* Branche + commit + PR. Exige : jeton, dépôt autorisé, approbation
     explicite de Broklin ET diff affiché (flags vérifiés ici, pas seulement
     dans l'interface). Aucune suppression, aucun force-push : si la branche
     existe déjà, arrêt honnête. */
  async function createMissionPullRequest(opts) {
    opts = opts || {};
    if (!opts.token) throw new Error("Aucun jeton déverrouillé : aucune écriture possible.");
    if (opts.approved !== true)
      throw new Error("Approbation explicite manquante : rien n'a été écrit.");
    if (opts.diffShown !== true)
      throw new Error("Diff non affiché avant écriture : rien n'a été écrit.");
    assertRepoAllowed(opts.allowedRepos, opts.owner, opts.repo);
    var files = assertFilesWritable(opts.files);
    var branch = assertWritableBranch(opts.branch || branchForMission(opts.mission),
                                      opts.defaultBranch || "main");
    var base = opts.defaultBranch || "main";
    var repoPath = "/repos/" + encodeURIComponent(opts.owner) + "/" + encodeURIComponent(opts.repo);
    var fetchFn = opts.fetchFn;

    var ref = await api(opts.token, "GET", repoPath + "/git/ref/heads/" +
      base.split("/").map(encodeURIComponent).join("/"), null, fetchFn);
    var baseSha = ref.object.sha;
    var baseCommit = await api(opts.token, "GET", repoPath + "/git/commits/" + baseSha, null, fetchFn);

    var treeEntries = [];
    for (var i = 0; i < files.length; i++) {
      var blob = await api(opts.token, "POST", repoPath + "/git/blobs",
        { content: files[i].content, encoding: "utf-8" }, fetchFn);
      treeEntries.push({ path: files[i].path, mode: "100644", type: "blob", sha: blob.sha });
    }
    var tree = await api(opts.token, "POST", repoPath + "/git/trees",
      { base_tree: baseCommit.tree.sha, tree: treeEntries }, fetchFn);
    var commit = await api(opts.token, "POST", repoPath + "/git/commits", {
      message: opts.commitMessage || ("TON-DOT : " + (opts.mission || "mission")),
      tree: tree.sha, parents: [baseSha]
    }, fetchFn);
    try {
      await api(opts.token, "POST", repoPath + "/git/refs",
        { ref: "refs/heads/" + branch, sha: commit.sha }, fetchFn);
    } catch (e) {
      if (/already exists/i.test(e.message))
        throw new Error("La branche " + branch + " existe déjà : arrêt, aucun écrasement ni force-push. Renomme la mission ou fusionne/ferme la PR existante dans GitHub.");
      throw e;
    }
    var pr = await api(opts.token, "POST", repoPath + "/pulls", {
      title: opts.prTitle || ("TON-DOT : " + (opts.mission || "mission")),
      head: branch, base: base,
      body: opts.prBody || "Proposition préparée par TON-DOT (agent développeur local).\n\n" +
        "Diff approuvé par Broklin dans l'application avant envoi. Fusion réservée à Broklin."
    }, fetchFn);
    return { branch: branch, commitSha: commit.sha, prNumber: pr.number, prUrl: pr.html_url };
  }

  var apiOut = {
    loadConfig: loadConfig, saveConfig: saveConfig,
    storeToken: storeToken, loadToken: loadToken,
    hasStoredToken: hasStoredToken, eraseToken: eraseToken,
    requestDeviceCode: requestDeviceCode, pollOnce: pollOnce, refreshToken: refreshToken,
    listInstalledRepos: listInstalledRepos,
    slugMission: slugMission, branchForMission: branchForMission,
    assertWritableBranch: assertWritableBranch, assertFilesWritable: assertFilesWritable,
    assertRepoAllowed: assertRepoAllowed, createMissionPullRequest: createMissionPullRequest,
    PERMISSIONS: ["Contents : lecture et écriture", "Pull requests : lecture et écriture",
                  "Metadata : lecture (obligatoire)"]
  };
  global.TonDotGitHubWrite = apiOut;
  if (typeof module !== "undefined" && module.exports) module.exports = apiOut;
})(typeof window !== "undefined" ? window : globalThis);
