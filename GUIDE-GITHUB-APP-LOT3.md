# Guide Lot 3 — Créer ta GitHub App pour TON-DOT (gratuit, ~10 minutes)

Objectif : permettre à TON-DOT de créer une branche `tondot/…` et une Pull
Request sur **un seul dépôt de démonstration**, après ton approbation.
Budget 0 €, aucune carte, aucun secret dans le navigateur.

## ⚠️ Le point technique à connaître d'abord

GitHub bloque les appels directs du navigateur vers ses pages de connexion
(`github.com/login/…`, pas d'en-têtes CORS). TON-DOT, qui est une page web,
ne peut donc pas terminer la connexion tout seul. La solution gratuite :
un **mini-relais** personnel (Cloudflare Worker gratuit, aucun secret, il ne
transmet que 2 adresses précises et ne conserve rien). Le code est fourni
dans `proxy/auth-relay-worker.js`. Sans ce relais, la connexion échouera
avec un message clair — c'est une limite de GitHub, pas un bug de TON-DOT.
Tout le reste (branche, commit, Pull Request) passe par `api.github.com`,
qui accepte les appels du navigateur.

## Étape 1 — Créer le dépôt de démonstration (2 min)

1. Sur github.com, bouton **+** en haut à droite → **New repository**.
2. Nom : `tondot-demo`. Visibilité : **Public** (ou Private, les deux marchent).
3. Coche **Add a README file**. Crée le dépôt.
4. Ne mets rien d'important dedans : c'est le terrain d'essai du lot 3.

## Étape 2 — Créer la GitHub App (5 min)

1. GitHub → ton avatar → **Settings** → tout en bas à gauche
   **Developer settings** → **GitHub Apps** → **New GitHub App**.
2. **GitHub App name** : `TON-DOT Broklin` (si pris, ajoute un chiffre).
3. **Homepage URL** : `https://berry93400.github.io/TON-DON/`
4. **Callback URL** : laisse vide. **Webhook** : décoche **Active**
   (aucun webhook nécessaire).
5. Coche **Enable Device Flow** (indispensable : c'est la connexion par code,
   sans secret).
6. **Permissions → Repository permissions**, exactement ceci, rien d'autre :
   - **Contents** : Read and write
   - **Pull requests** : Read and write
   - **Metadata** : Read-only (obligatoire, déjà coché)
   - Tout le reste : **No access**.
7. **Where can this GitHub App be installed?** : **Only on this account**.
8. Clique **Create GitHub App**.
9. Sur la page de l'App, note le **Client ID** (commence par `Iv23li…` ou
   `Iv1.…`). C'est public, tu le colleras dans TON-DOT. **Ne génère aucun
   client secret, ne crée aucune clé privée** : TON-DOT n'en a pas besoin.

## Étape 3 — Installer l'App sur le seul dépôt démo (1 min)

1. Dans la page de l'App, menu de gauche **Install App** → **Install**
   à côté de ton compte.
2. Choisis **Only select repositories** → sélectionne **uniquement**
   `tondot-demo`. Pas TON-DON, pas tes autres dépôts.
3. **Install**. Tu peux vérifier ensuite dans
   Settings → Applications → Installed GitHub Apps.

## Étape 4 — Créer le mini-relais gratuit (3 min, sans carte)

1. Crée un compte gratuit sur dash.cloudflare.com (plan Free, **aucune carte**
   demandée pour Workers Free ; si une carte est exigée, arrête et dis-le).
2. **Workers & Pages** → **Create** → **Create Worker** → nom `tondot-auth`
   → **Deploy** (le code d'exemple par défaut, on le remplace après).
3. **Edit code** : efface tout, colle le contenu de
   `proxy/auth-relay-worker.js`, puis **Deploy**.
4. Note l'adresse du Worker, du type
   `https://tondot-auth.ton-compte.workers.dev`.
   Le relais n'accepte que les requêtes venant de
   `https://berry93400.github.io` et que les 2 adresses de connexion
   GitHub. Il ne stocke rien.

## Étape 5 — Connecter TON-DOT (2 min, sur ton iPhone)

1. Ouvre TON-DOT depuis l'**icône** de l'écran d'accueil, onglet Assistant,
   panneau **« 🔐 GitHub écriture (Lot 3) »**.
2. Colle le **Client ID**, l'adresse du **relais**, choisis un
   **code personnel** (6 caractères minimum, retiens-le : il chiffre le
   jeton sur ton iPhone, il n'est stocké nulle part).
3. Touche **« Se connecter à GitHub »** : un code court s'affiche.
4. Ouvre `github.com/login/device` (Safari ou l'app GitHub), saisis le code,
   autorise l'App.
5. TON-DOT affiche « ✅ Connecté » et la liste des dépôts autorisés :
   tu dois y voir **uniquement** `BERRY93400/tondot-demo`.

## Étape 6 — Premier essai complet (dépôt démo uniquement)

1. Agent développeur : mission sur un fichier d'exemple, Décomposer,
   Proposer, vérifie le diff, **Approuver**.
2. Panneau Lot 3 : dépôt cible `BERRY93400/tondot-demo`, coche la
   confirmation, touche **« Créer la branche + Pull Request »**.
3. TON-DOT crée la branche `tondot/…`, le commit et la Pull Request, et
   t'affiche le lien. **La fusion reste ton geste** dans GitHub.

## Sécurité et révocation

- Permissions minimales : Contents lecture/écriture, Pull requests
  lecture/écriture, Metadata lecture. Aucune administration, aucune
  suppression de dépôt possible.
- TON-DOT refuse par construction : écriture sur `main`, suppression de
  fichier, force-push, dépôt hors installation, écriture sans ton
  approbation et sans diff affiché.
- Jeton chiffré sur l'iPhone (AES-GCM, code personnel), jamais affiché,
  jamais dans le code publié, jamais dans le chat.
- **Révoquer** : bouton « Déconnexion / effacer le jeton » dans TON-DOT,
  et/ou GitHub → Settings → Applications → ton App → **Revoke** /
  désinstaller du dépôt. Après révocation, plus aucune écriture possible.
- Le jeton utilisateur expire (~8 h) et se renouvelle automatiquement
  pendant ~6 mois ; ensuite, reconnexion par code (étape 5).
