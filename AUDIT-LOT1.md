# LOT 1 — Audit du projet TON-DOT (2026-12-12)

## Architecture existante
- PWA statique 100 % locale, aucun serveur, aucun compte : `index.html` (297 lignes), `app.js` (890), `ai.js` (483), `ai-worker.js`, `sw.js`, `style.css`.
- Données : localStorage (état v4, SHA-256, export chiffré AES-GCM facultatif) ; modèle IA en OPFS.
- IA locale : WebLLM 0.2.89 (jsDelivr), Qwen2.5 0,5B/1,5B via WebGPU, moteur en Web Worker, repli règles en français.
- Publication : GitHub Pages (dépôt public BERRY93400/TON-DON), fichier unique `ton-dot-complet.html` généré.
- Tests : `tests/test_tondot.js`, 44/44 verts ; validation iPhone 8/8 (v39, v41).

## Fonctionnalités opérationnelles (prouvées)
Tableau de bord, actions avec filtres, projets/objectifs 7-30-90 jours, notes + import .txt/.md, assistant règles + IA locale, historique/calendrier/statistiques/séries, rappels internes, sauvegarde/restauration, thèmes, hors ligne complet, auto-test 8 points.

## Sécurité — constats
- Aucun secret, clé API ni mot de passe dans le code (recherche effectuée le 2026-12-12).
- CSP stricte : `default-src 'self'`, connect-src limité à jsDelivr/Hugging Face/raw.githubusercontent, `object-src 'none'`, `form-action 'none'`.
- Aucune transmission de données : les seuls appels réseau sont le téléchargement du modèle et de la bibliothèque WebLLM.
- Points de vigilance : dépôt public (normal pour GitHub Pages gratuit) ; pas d'authentification (inutile en local-first) ; les données vivent dans le navigateur (sauvegarde exportable chiffrée fournie).

## Dépendances
- WebLLM 0.2.89 (CDN jsDelivr, épinglé) ; modèles Qwen2.5 MLC (Hugging Face). Aucune autre dépendance. Risque : CDN indisponible → l'assistant à règles prend le relais (déjà prévu).

## Bugs / limites connus
- WebGPU absent des navigateurs intégrés (message explicatif en place).
- Modèle 1,5B lent sur anciens appareils (repli automatique 0,5B en place).
- Pas encore : conversations persistantes multi-langues, missions décomposées, agent programmeur, GitHub, lecture PDF.

## Améliorations prioritaires (ordre des lots)
1. LOT 2 : interface missions + historique visible.
2. LOT 3 : cerveau conversationnel FR/AR/EN (détection de langue, réponses adaptées).
3. LOT 4 : mémoire persistante contrôlée (faits retenus, visibles, effaçables) + historique des conversations sauvegardé.
4. LOT 5 : missions décomposées en étapes cochables avec rapport.
5. LOT 6 : agent programmeur local (analyse de code collé/importé, génération de tests, propositions — sans exécution arbitraire sur l'iPhone).
6. LOT 7 : GitHub lecture seule via API publique (dépôts publics, sans token) ; écriture = préparation de commits à valider, jamais d'envoi automatique ; OAuth = geste du propriétaire, token jamais stocké en clair.
7. LOT 8 : lecture de documents (.txt/.md déjà ; PDF via extraction locale limitée, à évaluer en gratuit).
8. LOT 9-10 : tests étendus, optimisation, publication.

## Contraintes rappelées
Budget 0 €, aucun service payant, aucune fausse fonctionnalité, tests réellement exécutés, données préservées, aucun secret publié.
