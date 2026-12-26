// BROKLIN WORLD — Centre de commande Telegram (Cloudflare Worker, plan gratuit, zéro dépendance).
// Bot : @Broklin93world_bot — « Le monde a la parole. »
// SÉCURITÉ : le NOUVEAU token vit UNIQUEMENT dans la variable secrète Cloudflare BOT_TOKEN
// (posée par Broklin via saisie sécurisée / dashboard, jamais dans le chat, le code ou GitHub).
// L'ancien token exposé a été révoqué par Broklin le 2026-12-27 — ne jamais le réutiliser.
// Autres secrets : WEBHOOK_SECRET (en-tête Telegram), ALLOWED_USER_ID (liste blanche).
// RÈGLES : aucun contact invité, aucune publication, aucune dépense sans autorisation de Broklin.
// Le bot prépare, suit et rapporte. Il n'invente ni invité, ni réponse, ni interview.

export const AGENTS = [
  { n: 1, name: "Directeur général", role: "coordination, priorités, rapport quotidien" },
  { n: 2, name: "Analyste tendances mondiales", role: "sujets, audiences, concurrents" },
  { n: 3, name: "Directeur éditorial", role: "angles, ligne éditoriale, conducteur" },
  { n: 4, name: "Journaliste / vérificateur", role: "sources, faits, dates, chiffres" },
  { n: 5, name: "Responsable invités", role: "identification, vérification, suivi réponses" },
  { n: 6, name: "Relations publiques", role: "invitations préparées, partenariats" },
  { n: 7, name: "Présentateur", role: "animation, questions, relances" },
  { n: 8, name: "Directeur artistique", role: "studio virtuel, logo, miniatures" },
  { n: 9, name: "Réalisateur", role: "caméras, cadrages, habillage" },
  { n: 10, name: "Producteur audio/vidéo", role: "son, montage, sous-titres, extraits" },
  { n: 11, name: "Marketing / YouTube", role: "titres SEO, Shorts, sponsors potentiels" },
  { n: 12, name: "Contrôle qualité / conformité", role: "QC musique/image/texte, droits, RGPD" },
];

export const PODCAST = {
  name: "BROKLIN WORLD — THE GLOBAL SHOW",
  slogan: "Le monde a la parole.",
  format: "1 invité réel différent par jour, 30 à 60 minutes, studio virtuel déclaré",
  languages: "Français principal ; EN/ES/AR en sous-titres ou versions adaptées",
  pillars: [
    "1. Actualités et grands débats (géopolitique, économie, société)",
    "2. Humain, célébrités et réussite (entrepreneurs, artistes, sportifs)",
    "3. Futur et histoires vraies (IA, sciences, histoire, innovations)",
  ],
};

const MAX_HISTORY = 300;
const mem = new Map(); // repli éphémère si KV absent (tests / démarrage)

function store(env) {
  if (env && env.BROKLIN_KV) {
    return {
      async get(k) { const v = await env.BROKLIN_KV.get(k); return v ? JSON.parse(v) : null; },
      async put(k, v) { await env.BROKLIN_KV.put(k, JSON.stringify(v)); },
    };
  }
  return {
    async get(k) { return mem.has(k) ? JSON.parse(mem.get(k)) : null; },
    async put(k, v) { mem.set(k, JSON.stringify(v)); },
  };
}

export function defaultState() {
  return {
    tasks: [],        // {id, text, agent, done, at}
    guests: [],       // {id, name, topic, status: prepared|invited|accepted|declined, at}
    history: [],      // {at, type, detail}
    paused: false,    // /stop = arrêt d'urgence des actions
    chatId: null,
    seq: 0,
  };
}

async function loadState(env) {
  return (await store(env).get("state")) || defaultState();
}
async function saveState(env, state) {
  state.history = state.history.slice(-MAX_HISTORY);
  await store(env).put("state", state);
}
function log(state, type, detail) {
  state.history.push({ at: new Date().toISOString(), type, detail: String(detail).slice(0, 300) });
}
function nextId(state, prefix) { state.seq += 1; return `${prefix}-${state.seq}`; }

export const HELP = [
  "🎙️ BROKLIN WORLD — centre de commande",
  "« Le monde a la parole. »",
  "",
  "/status — état général (tâches, invités, pause)",
  "/agents — les 12 agents et leurs rôles",
  "/podcast — format, piliers, langues",
  "/guests — invités suivis (préparés / invités / acceptés)",
  "/guest add <nom> | <sujet> — ajouter un invité à préparer",
  "/guest <id> invited|accepted|declined — mettre à jour un statut réel",
  "/tasks — tâches ouvertes",
  "/task <texte> — créer une tâche (agent détecté automatiquement)",
  "/done <id> — terminer une tâche",
  "/quality — checklist qualité avant publication",
  "/report — rapport du jour",
  "/stop — arrêt d'urgence (pause) / /resume — reprendre",
  "",
  "Langage naturel accepté : « statut », « ajoute tâche … », « rapport », « invités ».",
  "⚠️ Aucun contact, aucune publication, aucune dépense sans ton autorisation.",
].join("\n");

export function agentsText() {
  return ["👥 Les 12 agents BROKLIN WORLD", "",
    ...AGENTS.map((a) => `${a.n}. ${a.name} — ${a.role}`)].join("\n");
}

export function podcastText() {
  return [
    `🎙️ ${PODCAST.name}`,
    `« ${PODCAST.slogan} »`,
    `Format : ${PODCAST.format}`,
    `Langues : ${PODCAST.languages}`,
    "",
    "Les 3 piliers :",
    ...PODCAST.pillars,
    "",
    "Règle : jamais de fausse interview. Sans invité accepté, pilote solo honnête.",
  ].join("\n");
}

export function qualityText() {
  return [
    "✅ Checklist qualité avant toute publication",
    "1. Invité réel + accord écrit obtenu (sinon pilote solo déclaré)",
    "2. Sources vérifiées, faits/opinions distingués, dates et chiffres contrôlés",
    "3. Musique audible et différente, niveau mesuré sur le fichier final",
    "4. Image/studio relus, studio virtuel et voix IA déclarés",
    "5. Titre, description, chapitres, sous-titres relus",
    "6. Aucun « Jour X », aucune finale 2030 attribuée, aucun chiffre inventé",
    "7. Droits musique/images vérifiés, consentement invité respecté",
    "8. Autorisation de Broklin avant publication",
    "Échec d'un point = ne pas publier, corriger.",
  ].join("\n");
}

const GUEST_LABEL = { prepared: "📝 préparé", invited: "✉️ invitation envoyée", accepted: "✅ accepté", declined: "❌ refusé" };

export function guestsText(state) {
  if (!state.guests.length) return "👤 Invités : aucun suivi pour l'instant.\nAjoute-en un : /guest add <nom> | <sujet>";
  const counts = {};
  for (const g of state.guests) counts[g.status] = (counts[g.status] || 0) + 1;
  return [
    `👤 Invités suivis : ${state.guests.length} (${Object.entries(counts).map(([k, v]) => `${GUEST_LABEL[k] || k} ${v}`).join(" · ")})`,
    ...state.guests.slice(-15).map((g) => `• [${g.id}] ${g.name} — ${g.topic || "sujet à définir"} — ${GUEST_LABEL[g.status] || g.status}`),
    "",
    "Un statut ne change que sur réponse réelle de l'invité.",
  ].join("\n");
}

export function tasksText(state) {
  const open = state.tasks.filter((t) => !t.done);
  if (!open.length) return "📌 Tâches : aucune ouverte. Crée-en une : /task <texte>";
  return [`📌 Tâches ouvertes : ${open.length}`,
    ...open.slice(-15).map((t) => `• [${t.id}] ${t.text} (agent ${t.agent})`)].join("\n");
}

export function statusText(state) {
  const open = state.tasks.filter((t) => !t.done).length;
  const accepted = state.guests.filter((g) => g.status === "accepted").length;
  return [
    "📊 État BROKLIN WORLD",
    state.paused ? "⏸️ PAUSE active (/resume pour reprendre)" : "▶️ En fonctionnement",
    `Agents : 12 rôles définis`,
    `Tâches ouvertes : ${open} / ${state.tasks.length}`,
    `Invités suivis : ${state.guests.length} · acceptés réels : ${accepted}`,
    `Événements journalisés : ${state.history.length}`,
    "Budget : 0 € · aucun contact/publication sans autorisation",
  ].join("\n");
}

export function reportText(state) {
  const today = new Date().toISOString().slice(0, 10);
  const todays = state.history.filter((h) => h.at.startsWith(today));
  return [
    `🗞️ Rapport BROKLIN WORLD — ${today}`,
    statusText(state),
    "",
    `Actions du jour : ${todays.length}`,
    ...todays.slice(-8).map((h) => `• ${h.type} : ${h.detail}`),
    "",
    "Revenu prouvé : 0 € tant qu'aucun paiement réel n'est encaissé.",
  ].join("\n");
}

// Détection d'agent responsable depuis le texte d'une tâche (règles locales, aucun service externe).
export function detectAgent(text) {
  const t = text.toLowerCase();
  if (/(invit|guest|personnalit)/.test(t)) return 5;
  if (/(relation|partenaire|sponsor|presse)/.test(t)) return 6;
  if (/(tendance|audience|concurrent|marché|marche)/.test(t)) return 2;
  if (/(sujet|angle|éditorial|editorial|conducteur)/.test(t)) return 3;
  if (/(source|vérif|verif|fait|chiffre)/.test(t)) return 4;
  if (/(question|animation|présent|present|interview)/.test(t)) return 7;
  if (/(studio|logo|miniature|visuel|décor|decor)/.test(t)) return 8;
  if (/(caméra|camera|cadrage|réalis|realis)/.test(t)) return 9;
  if (/(montage|son|musique|sous-titre|extrait|short)/.test(t)) return 10;
  if (/(youtube|titre|seo|marketing|promo)/.test(t)) return 11;
  if (/(qualité|qualite|qc|droit|rgpd|conform)/.test(t)) return 12;
  return 1;
}

export function detectIntent(text) {
  const t = text.trim().toLowerCase();
  if (/^(statut|état|etat|où en est|ou en est)\b/.test(t)) return "status";
  if (/^(agents?|équipe|equipe)\b/.test(t)) return "agents";
  if (/^(podcast|émission|emission|format)\b/.test(t)) return "podcast";
  if (/^(invités?|invites?|guests?)\b/.test(t)) return "guests";
  if (/^(tâches?|taches?|tasks?)\b/.test(t)) return "tasks";
  if (/^(ajoute|crée|cree|nouvelle tâche|tâche)\b/.test(t)) return "task";
  if (/^(qualité|qualite|qc|checklist)\b/.test(t)) return "quality";
  if (/^(rapport|bilan|résumé|resume)\b/.test(t)) return "report";
  if (/^(stop|pause|arrêt|arret)\b/.test(t)) return "stop";
  if (/^(reprends?|resume|relance)\b/.test(t)) return "resume";
  if (/^(aide|help|commandes)\b/.test(t)) return "help";
  return "chat";
}

// Cœur métier testable : prend un message, renvoie le texte de réponse. Aucun envoi ici.
export function handleMessage(state, text, userId) {
  const raw = String(text || "").trim();
  const cmdMatch = raw.match(/^\/([a-z]+)(?:@\w+)?\s*([\s\S]*)$/i);
  let intent, arg = "";
  if (cmdMatch) {
    const cmd = cmdMatch[1].toLowerCase();
    arg = (cmdMatch[2] || "").trim();
    const map = { start: "start", help: "help", status: "status", agents: "agents", podcast: "podcast",
      guests: "guests", guest: "guest", tasks: "tasks", task: "task", done: "done",
      quality: "quality", report: "report", stop: "stop", resume: "resume" };
    intent = map[cmd] || "unknown";
  } else {
    intent = detectIntent(raw);
    arg = raw.replace(/^(ajoute|crée|cree|nouvelle tâche|tâche)\s*:?\s*/i, "").trim();
  }

  if (intent === "start") {
    log(state, "start", `appairage user ${userId}`);
    return `🎙️ Bienvenue Broklin. BROKLIN WORLD — « Le monde a la parole. »\nTon ID Telegram : ${userId}\n(à poser dans ALLOWED_USER_ID côté Cloudflare pour verrouiller le bot)\n\n${HELP}`;
  }
  if (intent === "help") return HELP;
  if (intent === "unknown") return `Commande inconnue.\n\n${HELP}`;

  if (intent === "stop") {
    state.paused = true;
    log(state, "stop", "pause activée");
    return "⏸️ Arrêt d'urgence : pause activée. Aucune action ne partira. /resume pour reprendre.";
  }
  if (intent === "resume") {
    state.paused = false;
    log(state, "resume", "pause levée");
    return "▶️ Reprise. Les agents repartent en préparation (contact/publication toujours sur autorisation).";
  }
  if (state.paused && ["task", "guest"].includes(intent)) {
    return "⏸️ Pause active : rien n'est créé. /resume d'abord.";
  }

  switch (intent) {
    case "status": return statusText(state);
    case "agents": return agentsText();
    case "podcast": return podcastText();
    case "guests": return guestsText(state);
    case "tasks": return tasksText(state);
    case "quality": return qualityText();
    case "report": return reportText(state);
    case "task": {
      if (!arg) return "Précise la tâche : /task <texte>";
      const agent = detectAgent(arg);
      const task = { id: nextId(state, "T"), text: arg.slice(0, 200), agent, done: false, at: new Date().toISOString() };
      state.tasks.push(task);
      log(state, "task", `${task.id} agent ${agent} : ${task.text}`);
      const a = AGENTS.find((x) => x.n === agent);
      return `📌 Tâche ${task.id} créée → agent ${agent} (${a.name}).\n${tasksText(state)}`;
    }
    case "done": {
      const task = state.tasks.find((t) => t.id.toLowerCase() === arg.toLowerCase());
      if (!task) return `Tâche introuvable : ${arg || "(id manquant)"}`;
      task.done = true;
      log(state, "done", task.id);
      return `✅ ${task.id} terminée.\n${tasksText(state)}`;
    }
    case "guest": {
      const add = arg.match(/^add\s+(.+)$/i);
      if (add) {
        const [name, topic] = add[1].split("|").map((s) => s.trim());
        if (!name) return "Format : /guest add <nom> | <sujet>";
        const guest = { id: nextId(state, "G"), name: name.slice(0, 80), topic: (topic || "").slice(0, 120), status: "prepared", at: new Date().toISOString() };
        state.guests.push(guest);
        log(state, "guest-add", `${guest.id} ${guest.name}`);
        return `👤 Invité ${guest.id} ajouté en préparation : ${guest.name}.\nAucun contact ne part sans ton autorisation.\n\n${guestsText(state)}`;
      }
      const upd = arg.match(/^(\S+)\s+(invited|accepted|declined|prepared)$/i);
      if (upd) {
        const guest = state.guests.find((g) => g.id.toLowerCase() === upd[1].toLowerCase());
        if (!guest) return `Invité introuvable : ${upd[1]}`;
        guest.status = upd[2].toLowerCase();
        log(state, "guest-status", `${guest.id} -> ${guest.status}`);
        return `👤 ${guest.id} ${guest.name} : ${GUEST_LABEL[guest.status]}.\n\n${guestsText(state)}`;
      }
      return "Format : /guest add <nom> | <sujet>\nou /guest <id> invited|accepted|declined";
    }
    default:
      return `Reçu. Je prépare et je rapporte, sans contacter ni publier sans ton autorisation.\n\n${HELP}`;
  }
}

async function tg(env, method, payload) {
  const token = env.BOT_TOKEN || env["Bot-token"];
  if (!token) return null;
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.json().catch(() => null);
}

export default {
  async fetch(request, env) {
    if (request.method === "GET") {
      return new Response("BROKLIN WORLD Telegram OK (webhook POST uniquement)", { status: 200 });
    }
    if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405 });

    // Vérification du secret webhook Telegram (posé par Broklin, jamais dans le code).
    if (env.WEBHOOK_SECRET) {
      const given = request.headers.get("x-telegram-bot-api-secret-token");
      if (given !== env.WEBHOOK_SECRET) return new Response("Forbidden", { status: 403 });
    }

    let update;
    try { update = await request.json(); } catch { return new Response("Bad Request", { status: 400 }); }
    const msg = update.message || update.edited_message;
    if (!msg || !msg.chat) return new Response("ok", { status: 200 });

    const userId = msg.from && msg.from.id;
    const chatId = msg.chat.id;
    const state = await loadState(env);

    // Liste blanche : si ALLOWED_USER_ID est posé, seul Broklin peut piloter.
    // Avant appairage (variable absente), /start répond avec l'ID à poser, le reste est refusé.
    const allowed = env.ALLOWED_USER_ID ? String(env.ALLOWED_USER_ID) : null;
    const text = msg.text || "";
    if (allowed && String(userId) !== allowed) {
      log(state, "refused", `user ${userId}`);
      await saveState(env, state);
      return new Response("ok", { status: 200 }); // silence total pour les inconnus
    }
    if (!allowed && !/^\/start\b/i.test(text.trim())) {
      await tg(env, "sendMessage", { chat_id: chatId, text: "🔒 Bot en attente d'appairage. Envoie /start pour obtenir ton ID, puis pose-le dans ALLOWED_USER_ID (Cloudflare)." });
      return new Response("ok", { status: 200 });
    }

    state.chatId = chatId;
    const reply = handleMessage(state, text, userId);
    await saveState(env, state);
    await tg(env, "sendMessage", { chat_id: chatId, text: reply.slice(0, 4000) });
    return new Response("ok", { status: 200 });
  },

  // Rapport quotidien automatique (cron Cloudflare gratuit).
  async scheduled(event, env, ctx) {
    const state = await loadState(env);
    if (!state.chatId || state.paused) return;
    ctx.waitUntil(tg(env, "sendMessage", { chat_id: state.chatId, text: reportText(state).slice(0, 4000) }));
  },
};
