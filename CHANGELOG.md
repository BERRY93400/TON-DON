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

## IA locale WebLLM (2026-12-11)

- Intégration du modèle Qwen2.5-0.5B-Instruct-q4f16_1-MLC via WebLLM 0.2.89 (WebGPU, 100 % sur l'appareil).
- Activation manuelle avec consentement, progression de téléchargement (~276 Mo), indicateur d'état, annulation de génération, réponses progressives, suppression du modèle.
- Contexte local (tâches/objectifs) uniquement avec autorisation explicite ; création de tâches proposées par l'IA uniquement après confirmation.
- Repli automatique sur l'assistant à règles si WebGPU ou le modèle est indisponible.
- CSP limitée aux origines officielles du moteur et du modèle.

## v22–v24 — 2026-12-11 (chargement IA locale validé sur iPhone)
- v22 : téléchargement du modèle par morceaux Range de 8 Mo vers OPFS (reprise, 3 essais par morceau, vérification de taille), service local des fichiers par le service worker — contourne l'échec Safari « Failed to store params_shard_N.bin : Load failed » sur les gros fichiers.
- v23 : ligne « Version/build », ligne « Stockage » en direct, journal des 10 dernières étapes.
- v24 : masquage de l'aide Safari quand l'IA est prête.
- Validation : modèle chargé et première génération française réelle sur iPhone (Safari, 2026-12-11 22:39).

## Mission globale (2026-12-12)
- LOT 1 : audit complet (`AUDIT-LOT1.md`) — architecture saine, aucun secret, CSP stricte.
- LOT 2-5 (v42) : interface missions, cerveau FR/AR/EN, mémoire persistante contrôlée, historique des conversations, missions décomposées en étapes avec rapport.
- LOT 6-8 (v43) : agent programmeur local (analyse statique, détection de secrets/XSS/eval, suggestions de tests), GitHub lecture seule via API publique (dépôts, fichiers, commits préparés jamais automatiques), lecture PDF/.txt/.md locale avec résumé.
- LOT 9 : tests étendus — 59/59 verts (44 base + 15 lots 2-8).
- LOT 10 : publication v43 sur GitHub Pages, fichier unique régénéré.
