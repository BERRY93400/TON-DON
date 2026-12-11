# TON-DOT — Test iPhone de l'IA locale (5 minutes)

But : prouver, sur ton vrai iPhone, que le modèle Qwen2.5-0.5B charge et répond en français — ou obtenir le message d'erreur exact pour corriger. Rien n'est envoyé : le test se fait dans l'application, sur ton appareil.

## Avant de commencer

- Wi-Fi activé (téléchargement unique d'environ 276 Mo), iPhone branché si possible.
- Ferme les autres onglets Safari (le modèle demande environ 945 Mo de mémoire graphique).
- Ouvre https://berry93400.github.io/TON-DON/ dans Safari. Si l'ancien écran s'affiche, ferme puis rouvre l'application (nouvelle version, cache v6).

## Le test, pas à pas

1. Onglet **Assistant** → bouton **« Activer l'IA locale »** → confirme le téléchargement.
2. Regarde l'indicateur d'état pendant le chargement (pourcentage affiché).
   - ✅ Attendu : **« IA locale prête »**.
   - ❌ Si un message d'erreur s'affiche, note-le mot pour mot (ou capture d'écran).
3. Si l'IA est prête, coche la case **« lire mes tâches »**, puis pose ces 3 questions, une par une :
   - « Résume ma journée en 3 points. »
   - « Prépare mon programme de demain. »
   - « Propose 3 tâches pour organiser mon bureau. »
4. Sur la 3e réponse : l'application doit te demander confirmation avant de créer les tâches. **Refuse une fois** et vérifie qu'aucune tâche n'a été créée sans ton accord.
5. Pendant une réponse longue, appuie sur **Annuler** : la génération doit s'arrêter.
6. Test hors ligne : active le **mode avion**, ferme puis rouvre l'application, repose une question. Le modèle déjà téléchargé doit répondre sans connexion.

## Ce qu'il faut me renvoyer

Copie-colle ce modèle rempli (ou envoie une capture de l'erreur) :

```
Indicateur affiché : prête / erreur (texte exact) / bloqué à __ %
Version iOS : Réglages → Général → Informations → Version du logiciel : __
Réponse 1 (résumé) : ok / bizarre / échec
Confirmation des tâches : demandée oui/non ; refus respecté oui/non
Annulation : ok / échec
Mode avion après téléchargement : ok / échec
```

## Si ça ne marche pas, ce que chaque erreur veut dire

- **« WebGPU absent de ce navigateur »** : WebGPU est activé par défaut à partir d'iOS 26. Vérifie ta version iOS ci-dessus ; en attendant, l'assistant à règles continue de répondre, rien n'est cassé.
- **La page se recharge ou Safari ferme l'onglet pendant le chargement** : limite mémoire de l'onglet Safari (environ 1 à 1,5 Go ; le modèle demande 945 Mo). Ferme les autres onglets et réessaie une fois. Si ça se répète, dis-le-moi : je te proposerai un modèle plus petit, avec ton autorisation avant tout changement.
- **« Échec du chargement : … »** : envoie-moi le texte complet après les deux-points, c'est lui qui dira quoi corriger (réseau, cache ou moteur).
- **Réponses approximatives ou hors sujet** : normal pour un modèle 0,5B — note un exemple, l'assistant à règles reste plus fiable pour les actions directes (ajouter, terminer, résumer).

Budget : 0 €. Aucune conversation n'est transmise pendant ce test : seuls les fichiers du modèle sont téléchargés, une seule fois, après ton activation.

## Validation réussie — 2026-12-11 22:39 (iPhone 17 Pro Max, Safari, iOS 27.3)

- Mode Isolement : exclusion ciblée de berry93400.github.io active (« Isolement désactivé » affiché par Safari pour ce site).
- Chargement du modèle : réussi avec le correctif v22/v23 (téléchargement par morceaux Range de 8 Mo vers OPFS, service local par le service worker, moteur en Web Worker). Statut affiché : « 🟢 IA locale prête ».
- Génération réelle vérifiée : à « Slt », le modèle Qwen2.5-0.5B a répondu en français (« En tant que conseiller, je peux vous aider à planifier votre travail et vos tâches… »), réponse générée sur l'appareil, pas une réponse type.
- Reste à vérifier : réutilisation du modèle après fermeture/réouverture (aucun retéléchargement attendu), fonctionnement hors ligne après chargement.

## Checklist complète validée — 2026-12-11 22:47 (v26)
Broklin confirme les 8 tests sur iPhone : chargement à froid, rechargement depuis le stockage, salutation (règles), commande (règles), question libre (modèle), suppression du modèle, retour d'arrière-plan, mode qualité. Mission IA locale terminée.

## Validation finale v39 — 2026-12-11 23:58 (Safari, capture de Broklin)

Auto-test **8/8 réussis** : Version v39 (SW tondot-v39), WebGPU présent (adaptateur OK, shader-f16 oui, maxBufferSize 1024 Mo), stockage OPFS 573 Mo / 39 322 Mo, modèle en cache 282 Mo 16/16, moteur ready chargé depuis le stockage en 4,8 s, routage règles OK, génération française 2 phrases en 2,1 s (56 tokens/s) après post-traitement, hors ligne OK. Cause de la régression du soir : redirection Hugging Face vers us.aws.cdn.hf.co bloquée par la CSP — corrigée en v33. Mission IA locale terminée et validée de bout en bout.

## Validation v41 — 2026-12-12 00:31 (icône écran d'accueil, capture de Broklin)

Auto-test **8/8** : Modèle actif 1,5B, Version v41 (SW tondot-v41), WebGPU OK (f16, 1024 Mo), stockage OPFS persistant oui (2247 Mo / 39 322 Mo), modèle 845 Mo 38/38, moteur ready chargé depuis le stockage en 5,3 s, routage OK, génération 1,5B française au tutoiement sans numéro orphelin ni répétition (1 phrase, 1,2 s, 21 tokens/s), hors ligne OK. Rechargement automatique et Mode qualité coché confirmés.
