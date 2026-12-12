/* TON-DOT — relais d'authentification GitHub (mini-Worker Cloudflare gratuit).
   Pourquoi : github.com/login/* n'envoie pas d'en-têtes CORS, une PWA ne peut
   donc pas appeler ces 2 endpoints directement. Ce relais ne fait QUE
   transmettre ces 2 URL précises et ajouter les en-têtes CORS.
   Aucun secret, aucun stockage, aucun journal de contenu : le Client ID est
   public, le jeton transite sans être conservé. Tout le reste est refusé,
   ce n'est pas un proxy ouvert. Origine autorisée : ton GitHub Pages. */

const ALLOWED_PATHS = new Set(["/login/device/code", "/login/oauth/access_token"]);
const ALLOWED_ORIGIN = "https://berry93400.github.io";

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    if (origin !== ALLOWED_ORIGIN) {
      return new Response("Origine refusée", { status: 403 });
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }
    if (request.method !== "POST" || !ALLOWED_PATHS.has(url.pathname)) {
      return new Response("Chemin refusé", { status: 404, headers: corsHeaders(origin) });
    }
    const body = await request.text();
    let upstream;
    try {
      upstream = await fetch("https://github.com" + url.pathname, {
        method: "POST",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body
      });
    } catch (e) {
      return new Response(JSON.stringify({ error: "relais_injoignable" }), {
        status: 502,
        headers: { ...corsHeaders(origin), "Content-Type": "application/json" }
      });
    }
    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
      headers: { ...corsHeaders(origin), "Content-Type": "application/json" }
    });
  }
};
