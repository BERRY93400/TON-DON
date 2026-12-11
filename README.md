# TON-DOT — Assistant personnel

Application web (PWA) gratuite, privée et 100 % locale : action du jour, actions complètes, projets et objectifs, notes, assistant local, historique, calendrier, statistiques et sauvegardes (dont chiffrées). Aucun compte, aucun serveur, aucun coût.

**Application en ligne : https://berry93400.github.io/TON-DON/**

## Installation sur iPhone

1. Ouvre le lien dans Safari.
2. Touche **Partager** → **« Sur l'écran d'accueil »**.
3. TON-DOT s'installe comme une application et fonctionne hors ligne.

## Fonctions

- **Accueil** : action du jour, progression, priorités, échéances, projets, bilan du soir.
- **Actions** : échéance, priorité, durée, effort, domaine, projet lié, report, archivage, filtres.
- **Projets** : objectifs 7/30/90 jours, étapes, plan d'actions automatique local, progression.
- **Notes** : catégories, recherche, lien projet, import de documents texte (.txt, .md) lus localement.
- **Assistant** : moteur local à règles en français (ajouter, terminer, résumé, demain, priorités, retards, décomposer, recherche). Ce n'est pas une IA générative et rien n'est transmis.
- **Suivi** : statistiques, calendrier, historique, séries de jours actifs.
- **Réglages** : profil, thèmes clair/sombre, rappels, sauvegarde JSON (compatibles V2/V3) et sauvegarde chiffrée AES-GCM facultative.

## Confidentialité

Toutes les données restent dans le stockage local du navigateur, sur l'appareil. Voir `SECURITE.md`.

## Documentation

- `GUIDE_UTILISATEUR.md` — mode d'emploi.
- `ARCHITECTURE.md` — structure technique.
- `SECURITE.md` — modèle de sécurité et limites.
- `GUIDE_SAUVEGARDE.md` — export, import, chiffrement.
- `CHANGELOG.md` — historique des versions.

## Tests

`node tests/test_tondot.js` — 33 tests automatisés (migration, statistiques, sauvegardes, chiffrement, sécurité statique).
