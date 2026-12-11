# Changelog TON-DOT

## Version Finale (2026-12-11)

- Tableau de bord complet : action du jour, progression, priorités, échéances, projets, bilan quotidien.
- Profil et onboarding : domaines prioritaires, objectifs personnels/professionnels, rappels, temps disponible, thème clair/sombre.
- Actions complètes : échéance, priorité, durée, effort, domaine, projet lié, notes, report, modification, archivage, filtres.
- Projets et objectifs 7/30/90 jours : résultat attendu, étapes, plan d'actions automatique local, progression.
- Notes classées et recherchables, import de documents texte (.txt, .md) lus localement.
- Assistant local à règles en français (ajouter, terminer, résumé, demain, priorités, retards, décomposer, recherche) — aucune transmission, aucune IA générative prétendue.
- Rappels dans l'application (matin, échéances, retards, bilan du soir) ; notifications système facultatives avec limites iOS documentées.
- Statistiques étendues : en attente, reportées, objectifs atteints, temps estimé, par domaine.
- Sauvegarde v4 : intégrité SHA-256, export chiffré AES-GCM facultatif, migration V2/V3.
- Navigation mobile à 7 onglets, thèmes clair/sombre.
- 33 tests automatisés (`tests/test_tondot.js`), documentation complète.

## V3 (2026-12-11)

- Historique daté, calendrier mensuel, statistiques semaine/mois, séries de jours actifs, recherche, archivage/restauration, suppression confirmée.

## V2.1 (2026-12-11)

- Durcissement sécurité : CSP stricte, code séparé (`app.js`, `style.css`), limites d'import, service worker même origine.

## V2 (2026-12-11)

- Export/import JSON de sauvegarde avec confirmation et refus des fichiers invalides.

## V1 (2026-12-11)

- Action du jour, tâches, note rapide, mode hors ligne, installation PWA.
