// TON-DON Telegram — Cloudflare Worker (plan gratuit), zéro dépendance, aucun Groq.
// Secrets UNIQUEMENT via variables Cloudflare : BOT_TOKEN, WEBHOOK_SECRET, ALLOWED_USER_ID.
// Jamais de token dans le code, le chat ou GitHub.

const MAX_HISTORY = 200;
const mem = new Map(); // repli éphémère si KV absent (tests / démarrage)

function store(env) {
  if (env && env.TONDON_KV) {
    return {
      async get(k) { const v = await env.TONDON_KV.get(k); return v ? JSON.parse(v) : null; },
      async put(k, v) { await env.TONDON_KV.put(k, JSON.stringify(v)); },
    };
  }
  return {
    async get(k) { return mem.has(k) ? JSON.parse(mem.get(k)) : null; },
    async put(k, v) { mem.set(k, JSON.stringify(v)); },
  };
}

async function loadState(env) {
  const s = store(env);
  return (await s.get("state")) || { tasks: [], ideas: [], drafts: [], history: [], chatId: null, seq: 0 };
}
async function saveState(env, state) {
  state.history = state.history.slice(-MAX_HISTORY);
  await store(env).put("state", state);
}
function log(state, type, detail) {
  state.history.push({ at: new Date().toISOString(), type, detail: String(detail).slice(0, 300) });
}
function nextId(state, prefix) { state.seq += 1; return `${prefix}-${state.seq}`; }

export function analyzeIdea(text) {
  const t = text.toLowerCase();
  let score = 40; const notes = [];
  if (/(client|vente|vendre|payer|€|\$|abonnement)/.test(t)) { score += 20; notes.push("revenu identifiable"); }
  if (/(gratuit|0 ?€|sans budget)/.test(t)) { score += 10; notes.push("compatible 0 €"); }
  if (/(automat|telegram|bot|ia|agent)/.test(t)) { score += 10; notes.push("automatisable"); }
  if (/(stock|achat|publicité payante|ads)/.test(t)) { score -= 20; notes.push("risque dépense/stock"); }
  if (text.length < 25) { score -= 10; notes.push("idée trop courte, préciser client + problème"); }
  score = Math.max(0, Math.min(100, score));
  const verdict = score >= 70 ? "À tester vite (petit test, preuve d'abord)"
    : score >= 50 ? "À préciser avant de construire" : "Risqué en l'état";
  return { score, verdict, notes };
}

export function detectIntent(text) {
  const t = text.trim().toLowerCase();
  if (/^(ajoute|crée|cree|nouvelle tâche|tâche)\b/.test(t)) return "task";
  if (/^(statut|état|etat|où en est|ou en est)\b/.test(t)) return "status";
  if (/^(idée|idee|analyse)\b/.test(t)) return "idea";
  if (/^(rapport|bilan|résumé|resume)\b/.test(t)) return "report";
  if (/(prépare|prepare|rédige|redige).*(instagram|facebook|snapchat|\bx\b|post|publication)/.test(t)) return "draft";
  if (/^(aide|help|que peux-tu|commandes)\b/.test(t)) return "help";
  return "chat";
}

const HELP = [
  "🤖 TON-DON — télécommande Telegram",
  "/task <texte> — créer une tâche",
  "/status — état (tâches, idées, brouillons)",
  "/idea <texte> — analyser une idée (score honnête)",
  "/report — rapport du jour",
  "/draft <réseau> <sujet> — préparer un contenu (Instagram/Facebook/Snapchat/X)",
  "/history — derniers événements",
  "Langage naturel accepté : « ajoute tâche appeler… », « statut », « idée : … », « prépare un post Instagram sur… »",
  "⚠️ Rien n'est publié, acheté ou envoyé sans ta validation (boutons Approuver/Refuser).",
].join("\n");

function reportText(state) {
  const open = state.tasks.filter((x) => !x.done);
  const pending = state.drafts.filter((d) => d.status === "pending");
  return [
    "📊 Rapport TON-DON",
    `Tâches ouvertes : ${open.length} / ${state.tasks.length}`,
    ...open.slice(-5).map((x) => `• [${x.id}] ${x.text}`),
    `Idées analysées : ${state.ideas.length}`,
    `Brouillons en attente de validation : ${pending.length}`,
    `Historique : ${state.history.length} événements`,
    "Dépenses : 0 €. Publications automatiques : aucune.",
  ].join("\n");
}

// Nom de variable Cloudflare : BOT_TOKEN (recommandé). Replis acceptés si la
// variable a été créée sous un autre nom : "Bot-token" ou BOTTOKEN.
export function botToken(env) {
  return (env && (env.BOT_TOKEN || env["Bot-token"] || env.BOTTOKEN)) || "";
}

async function tg(env, method, payload) {
  const res = await fetch(`https://api.telegram.org/bot${botToken(env)}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
  });
  return res.json().catch(() => ({ ok: false }));
}

export async function handleUpdate(update, env, send) {
  const reply = send || ((chatId, text, extra = {}) => tg(env, "sendMessage", { chat_id: chatId, text, ...extra }));
  const state = await loadState(env);

  // Boutons de validation humaine
  if (update.callback_query) {
    const cq = update.callback_query;
    const chatId = cq.message.chat.id;
    if (String(cq.from.id) !== String(env.ALLOWED_USER_ID)) {
      await reply(chatId, "⛔ Utilisateur non autorisé."); return { ok: true, blocked: true };
    }
    const [action, draftId] = String(cq.data || "").split(":");
    const draft = state.drafts.find((d) => d.id === draftId);
    if (!draft) { await reply(chatId, "Brouillon introuvable."); return { ok: true }; }
    draft.status = action === "approve" ? "approved" : "rejected";
    log(state, "validation", `${draftId} ${draft.status}`);
    await saveState(env, state);
    await reply(chatId, draft.status === "approved"
      ? `✅ Brouillon ${draftId} approuvé. Il est prêt à publier manuellement — TON-DON ne publie jamais tout seul.`
      : `❌ Brouillon ${draftId} refusé. Rien n'a été publié.`);
    return { ok: true };
  }

  const msg = update.message;
  if (!msg || !msg.text) return { ok: true, ignored: true };
  const chatId = msg.chat.id;
  const userId = String(msg.from.id);
  const text = msg.text.trim();

  // Appairage : sans ALLOWED_USER_ID, /start révèle l'ID à configurer, rien d'autre.
  if (!env.ALLOWED_USER_ID) {
    if (text.startsWith("/start")) {
      await reply(chatId, `🔐 Appairage TON-DON\nTon ID Telegram : ${userId}\nConfigure ALLOWED_USER_ID=${userId} dans Cloudflare (jamais le token dans un chat), puis renvoie /start.`);
    } else {
      await reply(chatId, "🔐 Non appairé. Envoie /start pour obtenir ton ID à configurer.");
    }
    return { ok: true, pairing: true };
  }
  if (userId !== String(env.ALLOWED_USER_ID)) {
    await reply(chatId, "⛔ Ce bot est privé (TON-DON personnel).");
    return { ok: true, blocked: true };
  }

  state.chatId = chatId;
  const [cmdRaw, ...rest] = text.split(/\s+/);
  const cmd = cmdRaw.toLowerCase().replace(/@\w+$/, "");
  const arg = rest.join(" ").trim();
  let out = null; let extra = {};

  const doTask = (body) => {
    if (!body) return "Usage : /task <texte de la tâche>";
    const task = { id: nextId(state, "T"), text: body.slice(0, 500), done: false, at: new Date().toISOString() };
    state.tasks.push(task); log(state, "task", task.text);
    return `✅ Tâche créée [${task.id}] : ${task.text}`;
  };
  const doIdea = (body) => {
    if (!body) return "Usage : /idea <ton idée>";
    const a = analyzeIdea(body);
    state.ideas.push({ id: nextId(state, "I"), text: body.slice(0, 500), ...a, at: new Date().toISOString() });
    log(state, "idea", `${a.score}/100 ${body}`);
    return `💡 Idée analysée : ${a.score}/100\n${a.verdict}\n${a.notes.map((n) => `• ${n}`).join("\n") || "• aucun signal fort"}\nAucun revenu promis : test petit, preuve d'abord.`;
  };
  const doDraft = (body) => {
    const m = body.match(/^(instagram|facebook|snapchat|x)\b[:\s-]*(.*)$/i)
      || body.match(/(instagram|facebook|snapchat|\bx\b)[^:]*?(?:sur|pour|:)\s*(.+)$/i);
    const network = m ? m[1].toLowerCase() : "instagram";
    const topic = (m ? m[2] : body).trim() || "sujet à préciser";
    const draft = {
      id: nextId(state, "D"), network, topic, status: "pending", at: new Date().toISOString(),
      text: `[Brouillon ${network}] ${topic}\n— Préparé par TON-DON, IA déclarée, à relire. Aucune publication sans validation.`,
    };
    state.drafts.push(draft); log(state, "draft", `${network} ${topic}`);
    extra = { reply_markup: { inline_keyboard: [[
      { text: "✅ Approuver", callback_data: `approve:${draft.id}` },
      { text: "❌ Refuser", callback_data: `reject:${draft.id}` },
    ]] } };
    return `📝 Brouillon ${draft.id} (${network}) en attente de ta validation :\n${draft.text}`;
  };

  if (cmd === "/start") out = `👋 TON-DON connecté. Budget 0 €, validation humaine toujours.\n\n${HELP}`;
  else if (cmd === "/help") out = HELP;
  else if (cmd === "/task") out = doTask(arg);
  else if (cmd === "/status") out = reportText(state);
  else if (cmd === "/idea") out = doIdea(arg);
  else if (cmd === "/report") out = reportText(state);
  else if (cmd === "/draft") out = doDraft(arg);
  else if (cmd === "/history") out = state.history.slice(-15).map((h) => `${h.at.slice(0, 16).replace("T", " ")} ${h.type} — ${h.detail}`).join("\n") || "Historique vide.";
  else if (cmd.startsWith("/")) out = `Commande inconnue.\n\n${HELP}`;
  else {
    const intent = detectIntent(text);
    const body = text.replace(/^(ajoute tâche|ajoute|crée tâche|cree tache|tâche|idée|idee|analyse)\s*[:\-]?\s*/i, "");
    if (intent === "task") out = doTask(body);
    else if (intent === "idea") out = doIdea(body);
    else if (intent === "status" || intent === "report") out = reportText(state);
    else if (intent === "draft") out = doDraft(text);
    else if (intent === "help") out = HELP;
    else {
      log(state, "chat", text);
      out = "🤖 Reçu. Je fonctionne en local/déterministe (aucun service externe, aucune donnée envoyée). Essaie : « ajoute tâche… », « statut », « idée : … », « prépare un post Instagram sur… », ou /help.";
    }
  }

  log(state, "command", text.slice(0, 120));
  await saveState(env, state);
  await reply(chatId, out, extra);
  return { ok: true };
}

export default {
  async fetch(request, env) {
    if (request.method === "GET") return new Response("TON-DON Telegram OK (webhook POST uniquement)", { status: 200 });
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
    if (env.WEBHOOK_SECRET && request.headers.get("x-telegram-bot-api-secret-token") !== env.WEBHOOK_SECRET) {
      return new Response("Forbidden", { status: 403 });
    }
    let update;
    try { update = await request.json(); } catch { return new Response("Bad JSON", { status: 400 }); }
    await handleUpdate(update, env);
    return new Response("OK", { status: 200 });
  },
  // Notification automatique quotidienne (cron Cloudflare gratuit) : rapport, jamais d'action externe.
  async scheduled(_event, env) {
    const state = await loadState(env);
    if (state.chatId && botToken(env)) {
      await tg(env, "sendMessage", { chat_id: state.chatId, text: `🔔 Notification TON-DON\n${reportText(state)}` });
    }
  },
};
