/* TON-DOT — moteur IA locale dans un Web Worker dédié.
   Sur iOS/Safari, le téléchargement et le stockage des gros shards du modèle
   échouent dans le thread principal (mémoire) ; un worker dispose de sa
   propre mémoire et des accès synchrones OPFS. Aucune donnée transmise :
   seuls les fichiers publics du modèle sont téléchargés. */
import * as webllm from "https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/lib/index.js";

const handler = new webllm.WebWorkerMLCEngineHandler();
self.onmessage = function (msg) { handler.onmessage(msg); };
