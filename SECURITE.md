# Sécurité et confidentialité TON-DOT

## Principe

Les données personnelles restent sur l'appareil de l'utilisateur. Aucun compte, aucune synchronisation cloud, aucun tracker, aucun outil publicitaire, aucune transmission des notes ou des conversations.

## Protections en place

- **CSP stricte** : seuls les scripts et styles du site lui-même sont autorisés (`script-src 'self'`, `object-src 'none'`, `form-action 'none'`…).
- **Anti-XSS** : tout contenu utilisateur est affiché via `textContent`, jamais interprété comme HTML ; aucun `eval`, aucun code importé exécuté.
- **Validation des imports** : structure vérifiée, limites de taille (2 Mo) et de longueur, dates au format strict, empreinte SHA-256 vérifiée quand présente, confirmation avant tout remplacement.
- **Service worker** : limité aux requêtes GET de la même origine.
- **Chiffrement facultatif des sauvegardes** : AES-GCM 256 bits, clé dérivée par PBKDF2 (150 000 itérations). Le mot de passe n'est jamais stocké ni transmis.
- **Aucun secret** dans le code ou le dépôt ; aucune clé API.

## Limites honnêtes

- Le stockage local du navigateur **n'est pas chiffré** : une personne ayant accès à l'appareil déverrouillé peut lire les données. La protection repose sur le verrouillage de l'appareil.
- Une sauvegarde exportée **non chiffrée** est lisible par quiconque obtient le fichier. Utilise l'export chiffré pour les sauvegardes sensibles.
- Si le mot de passe d'une sauvegarde chiffrée est perdu, elle est **irrécupérable** (aucune copie n'existe ailleurs).
- GitHub Pages, comme tout hébergeur, voit les requêtes de fichiers publics de l'application, mais ne reçoit aucune donnée personnelle : l'application n'envoie rien.
- La sécurité du navigateur et du système d'exploitation est hors du contrôle de TON-DOT.
- Les notifications système sur iOS ne sont pas garanties application fermée ; les rappels fiables sont ceux affichés dans l'application.

TON-DOT ne prétend pas être « sécurisé à 100 % » : ces protections réduisent les risques connus, sans pouvoir les éliminer tous.

## IA locale (WebLLM)

- Le modèle Qwen2.5-0.5B-Instruct-q4f16_1-MLC s'exécute sur l'appareil via WebGPU : aucune conversation, note, tâche ou document n'est transmis à Hugging Face, MLC ou tout autre tiers.
- Seul le téléchargement initial des fichiers du modèle (environ 276 Mo, sur activation manuelle uniquement) contacte les origines officielles : cdn.jsdelivr.net (moteur WebLLM 0.2.89), huggingface.co et ses CDN de fichiers (cdn-lfs.huggingface.co, cas-bridge.xethub.hf.co), raw.githubusercontent.com (bibliothèque WebGPU). Ces requêtes ne contiennent aucune donnée personnelle.
- Le modèle est mis en cache sur l'appareil pour un usage hors ligne ; Safari peut effacer les données du site, auquel cas un nouveau téléchargement est proposé.
- L'IA ne lit les tâches/objectifs locaux que si la case d'autorisation est cochée, et ne crée des tâches qu'après confirmation explicite.
