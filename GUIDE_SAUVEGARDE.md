# Guide de sauvegarde et de restauration

## Exporter

1. Onglet **Réglages** → section **Sauvegarde**.
2. **Exporter** : télécharge `ton-dot-sauvegarde-AAAA-MM-JJ.json` (format v4, avec empreinte d'intégrité SHA-256).
3. **Exporter une sauvegarde chiffrée** : choisis un mot de passe (8 caractères minimum, confirmé deux fois). Le fichier est chiffré en AES-GCM ; le mot de passe n'est jamais stocké.

Range le fichier dans un endroit sûr (Fichiers iCloud, ordinateur…). Une sauvegarde non chiffrée est lisible par quiconque l'obtient.

## Importer / restaurer

1. **Importer** → choisis le fichier JSON.
2. Si le fichier est chiffré, entre ton mot de passe.
3. TON-DOT vérifie la structure et l'intégrité, puis demande confirmation avant de remplacer tes données.
4. Les anciennes sauvegardes **V2 et V3** sont acceptées et migrées automatiquement ; si une sauvegarde V2 n'a pas d'historique, ton historique actuel est conservé.

## Refus de fichiers

Un fichier est refusé proprement (données actuelles intactes) s'il est : JSON invalide, d'une autre application, trop volumineux (> 2 Mo), mal formé, modifié (empreinte incorrecte) ou déchiffrable uniquement avec un mauvais mot de passe.

## Recommandations

- Exporte une sauvegarde après chaque semaine d'utilisation active.
- Préfère l'export chiffré si le fichier quitte ton téléphone.
- Teste une restauration sur un navigateur secondaire avant d'en avoir vraiment besoin.
