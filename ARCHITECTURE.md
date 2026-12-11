# Architecture TON-DOT

## Vue d'ensemble

PWA statique sans serveur, hébergée gratuitement sur GitHub Pages. Aucune dépendance externe, aucun appel réseau applicatif.

| Fichier | Rôle |
|---|---|
| `index.html` | Interface : 7 vues (Accueil, Actions, Projets, Notes, Assistant, Suivi, Réglages) |
| `style.css` | Styles, thèmes clair/sombre, navigation basse mobile |
| `app.js` | Logique complète : état, migration, rendu, assistant local, sauvegarde, chiffrement |
| `sw.js` | Service worker : cache hors ligne, même origine uniquement |
| `manifest.webmanifest` | Installation PWA |
| `icon-192.png`, `icon-512.png` | Icônes |
| `tests/test_tondot.js` | Tests automatisés (Node) |

## Données

- Stockage : `localStorage`, clé `tondot`, un objet JSON versionné (`version: 4`).
- Contenu : action du jour, actions (priorité, échéance, durée, effort, domaine, projet, archivage, reports), projets/objectifs (étapes, progression), notes, historique daté, bilans quotidiens, profil.
- Migration : `migrate()` transforme les états V2/V3 en V4 sans perte (champs ajoutés avec valeurs par défaut, historique et notes conservés).
- IndexedDB a été étudié : le volume de données personnelles reste très inférieur à la limite typique de localStorage (~5 Mo) ; localStorage est conservé pour sa simplicité et sa fiabilité, avec export JSON comme filet de sécurité. Une migration IndexedDB serait envisageable si les documents importés devenaient volumineux.

## Assistant local

Moteur de règles en français (`assistantReply`) : reconnaissance d'intentions par motifs (ajouter, terminer, résumé, demain, priorités, retards, décomposer, compter, rechercher) et réponses calculées depuis l'état local. Aucun modèle externe, aucune transmission. Une IA externe éventuelle devrait être facultative, désactivée par défaut et activée uniquement avec consentement explicite — non implémentée dans cette version.

## Sauvegarde

- Export JSON v4 avec empreinte d'intégrité SHA-256.
- Import validé (structure, limites de taille et de longueur), confirmation avant remplacement, migration V2/V3 → V4.
- Export chiffré facultatif : PBKDF2 (150 000 itérations, SHA-256) + AES-GCM 256 bits via WebCrypto. Le mot de passe n'est jamais stocké.

## Mise à jour

Le service worker versionne son cache (`tondot-v5`) : à chaque publication, l'ancien cache est remplacé et la nouvelle version se charge à la réouverture, sans toucher aux données locales.
