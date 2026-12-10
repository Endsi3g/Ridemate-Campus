# Guide Complet d'Installation & Configuration — PlanetHoster N0C (`mg.n0c.com`)

Ce document explique étape par étape comment installer, configurer, sécuriser et mettre en ligne **RideMate Campus (CSSDA)** sur **PlanetHoster N0C** (`https://mg.n0c.com`), avec **PostgreSQL**, **Node.js (Passenger)** ou **Docker**.

---

## 1. Prérequis sur N0C

Avant de commencer dans votre tableau de bord **N0C (`mg.n0c.com`)** :
1. Un nom de domaine ou sous-domaine configuré dans **Domaines → Gestion des domaines** avec le certificat SSL Let's Encrypt activé (**Domaines → Certificats SSL** → forcer HTTPS).
2. Accès **Bases de données → PostgreSQL** (ou une URL PostgreSQL externe comme Neon).
3. Accès **Langages → Node.js** (avec **Node.js 20 LTS** ou **22 LTS**).
4. Accès **Terminal** N0C (ou **SSH**) pour installer les paquets, lancer le build et appliquer les migrations Drizzle.
5. *(Recommandé pour les courriels OTP)* Une clé API **Resend** (`RESEND_API_KEY`) avec un domaine expéditeur vérifié (`MAIL_FROM`).

---

## 2. Créer la base de données PostgreSQL dans N0C

1. Dans N0C, ouvrez **Bases de données → PostgreSQL**.
2. Créez une nouvelle base de données (ex. `nwsnvcctmg_ridemate`) et un utilisateur PostgreSQL dédié avec un mot de passe fort.
3. Associez l'utilisateur à la base de données avec **tous les privilèges (`ALL PRIVILEGES`)**.
4. Notez exactement :
   - **Hôte :** `127.0.0.1` (ou `localhost`)
   - **Port :** `5432`
   - **Nom de la base :** `nwsnvcctmg_ridemate`
   - **Utilisateur :** `nwsnvcctmg_user`
   - **Mot de passe :** `<votre_mot_de_passe>`

> [!IMPORTANT]
> Sur N0C, PostgreSQL local n'utilise généralement pas TLS sur `127.0.0.1`. Définissez impérativement **`PGSSLMODE=disable`** dans votre `.env` si la base est sur le même serveur N0C (sinon `NODE_ENV=production` tente TLS par défaut). Utilisez `PGSSLMODE=require` uniquement pour une base distante (ex. Neon).

---

## 3. Déployer le code source sur N0C

Ouvrez le **Terminal N0C** (ou connectez-vous en SSH) et placez-vous dans votre répertoire utilisateur (ex. `/home/nwsnvcctmg`):

```bash
cd ~
git clone -b dev/shared https://github.com/Endsi3g/Ridemate-Campus.git ridemate-campus
cd ridemate-campus
```

*(`dev/shared` contient la fusion Kael + Reda. Une fois validée par PR, passez à `-b main`.)*

> Domaines courriel CSSDA acceptés à l'inscription : `@ele.cssda.ca`, `@cssda.ca`, `@ele.cssda.gouv.qc.ca`, `@cssda.gouv.qc.ca`.

---

## 4. Configurer les variables d'environnement (`.env`)

Créez le fichier `.env` à la racine (`/home/nwsnvcctmg/ridemate-campus/.env`) :

```bash
cp .env.example .env
```

Générez d'abord un secret HMAC fort de 64 caractères hexadécimaux (obligatoire en production, minimum 32 caractères) :

```bash
openssl rand -hex 32
```

Éditez ensuite `.env` (via **Fichiers** dans N0C ou `nano .env`) avec ces valeurs adaptées à la production N0C :

```env
# === Mode Production Connecté PostgreSQL ===
NODE_ENV=production
NEXT_PUBLIC_USE_MOCK_DATA=false
NEXT_PUBLIC_APP_URL=https://covoiturage.votre-domaine.ca

# === PostgreSQL N0C ===
SQL_HOST=127.0.0.1
SQL_PORT=5432
SQL_USER=nwsnvcctmg_user
SQL_PASSWORD=VOTRE_MOT_DE_PASSE_POSTGRES
SQL_DB_NAME=nwsnvcctmg_ridemate
PGSSLMODE=disable

# (Ou utilisez une URL unique si base externe Neon/Cloud SQL :)
# DATABASE_URL=postgres://user:pass@host:5432/dbname
# PGSSLMODE=require

# === Sécurité & Accès CSSDA ===
SESSION_SIGNING_SECRET=COLLEZ_ICI_LE_SECRET_GENERE_PAR_OPENSSL
ADMIN_EMAILS=admin@cssda.gouv.qc.ca
ALLOW_PILOT_LOGIN=false
ALLOW_DEV_OTP_PREVIEW=false
ALLOW_RUNTIME_SEED=false
CORS_ALLOWED_ORIGINS=https://covoiturage.votre-domaine.ca
LOG_LEVEL=info

# === Envoi des codes OTP par courriel (Resend) ===
RESEND_API_KEY=re_xxxxxxxxxxxxx
MAIL_FROM="RideMate CSSDA <no-reply@votre-domaine.ca>"

# === Options facultatives (Carte / IA / Teams) ===
NEXT_PUBLIC_CSSDA_TEAMS_SIGNUP_URL=https://teams.microsoft.com
GEMINI_API_KEY=
GOOGLE_MAPS_API_KEY=
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=
```

> [!WARNING]
> En production publique sur N0C, vérifiez que `ALLOW_PILOT_LOGIN=false` et `ALLOW_DEV_OTP_PREVIEW=false` sont bien définis dès que `RESEND_API_KEY` est actif. Ne laissez `ALLOW_DEV_OTP_PREVIEW=true` que temporairement pour tester sans Resend.

---

## 5. Installer, migrer la base et compiler l'application

Dans le **Terminal N0C**, dans `/home/nwsnvcctmg/ridemate-campus` (en utilisant l'environnement Node.js 20+ configuré dans N0C) :

```bash
# 1. Installer les dépendances
npm install --legacy-peer-deps

# 2. Copier le worker MapLibre pour la carte interactive
node scripts/copy-maplibre-worker.mjs

# 3. Appliquer les migrations SQL Drizzle (crée les 18 tables dont users.last_name et offers.non_smoking)
npm run db:migrate

# 4. Peupler les 20 écoles du CSSDA (et pilotes initiaux si besoin)
npm run db:seed

# 5. Compiler Next.js pour la production
NODE_OPTIONS="--max-old-space-size=2048" npm run build
```

> [!TIP]
> **Si la RAM ou la limite CloudLinux `NPROC` (`spawn node EAGAIN`) d'un plan mutualisé N0C bloque `npm run build`** : ne laissez jamais un `npm run build` interrompu sur le serveur (il vide `.next/static`). Compilez localement (`npm run build`) puis transférez `.next` (hors `.next/cache`) sur N0C et exécutez `touch tmp/restart.txt`.

---

## 5-bis. Migrer les données existantes (Neon → PostgreSQL N0C)

À faire APRÈS `npm run db:migrate` (les tables doivent exister sur N0C).

**Méthode A — Fichier SQL portable** (depuis un poste ayant accès à Neon) :

```bash
DATABASE_URL_UNPOOLED="<url_neon>" npm run db:export-planethoster   # génère backups/planethoster-data.sql
```

Transférez `backups/planethoster-data.sql` sur N0C (Fichiers ou PhpPgAdmin), puis :

```bash
npm run db:import-planethoster
# ou : psql -h 127.0.0.1 -U <user> -d <db> -f backups/planethoster-data.sql
```

**Méthode B — Clonage direct (1 commande, depuis N0C)** :

```bash
SOURCE_DATABASE_URL="<url_neon>" npm run db:clone-planethoster
```

> [!WARNING]
> `backups/` est ignoré par Git : ce fichier contient de vraies données d'utilisateurs (Loi 25). Ne le commitez jamais et supprimez-le après import.

---

## 6. Configurer l'application dans N0C → Langages → Node.js

1. Dans **N0C (`mg.n0c.com`)**, allez dans **Langages → Node.js**.
2. Cliquez sur **Créer** (ou **Modifier** votre application) et renseignez :
   - **Version Node.js :** `20.x` (recommandé, ou `22.x`)
   - **Mode d'application :** `Production`
   - **Répertoire de l'application (App Root) :** `ridemate-campus` (ou `/home/nwsnvcctmg/ridemate-campus`)
   - **URL / Domaine de l'application :** sélectionnez votre domaine/sous-domaine (ex. `covoiturage.votre-domaine.ca`)
   - **Fichier de démarrage (Boot / Startup File) :** `server.js` *(fourni à la racine du dépôt ; charge `.env` et écoute automatiquement sur `process.env.PORT` injecté par Passenger)*
3. Dans la section **Variables d'environnement** de l'interface Node.js N0C (si vous souhaitez les doubler dans l'UI N0C) :
   - `NODE_ENV` = `production`
   - `NEXT_PUBLIC_USE_MOCK_DATA` = `false`
4. Cliquez sur **Enregistrer**, puis cliquez sur **Redémarrer (Restart)** l'application Node.js.

---

## 7. Vérifier le bon fonctionnement après déploiement

1. **Test de santé serveur & base de données :**
   Ouvrez `https://covoiturage.votre-domaine.ca/api/health` dans votre navigateur.
   Vous devez obtenir :
   ```json
   {
     "ok": true,
     "status": "ok",
     "mode": "http",
     "database": "connected",
     "db": "connected"
   }
   ```
2. **Test d'authentification CSSDA :**
   - Une adresse personnelle (`@gmail.com`) doit être rejetée (`403 cssda_domain_required`).
   - Une adresse élève (`@ele.cssda.gouv.qc.ca`) ou personnel (`@cssda.gouv.qc.ca`) doit recevoir un code OTP à 6 chiffres et créer le compte avec `firstName`, `lastName`, `schoolId` et `emailVerified: true`.
3. **Test de trajet & préférences :**
   - Créez un trajet avec lieu de départ, destination, date/heure et préférence **Non-fumeur** (`nonSmoking: true` / `non_fumeur`) et vérifiez qu'il apparaît sur `/trajets`.
4. **Spécification API :**
   - Vérifiez `https://covoiturage.votre-domaine.ca/api/openapi.json`.

---

## 8. Option Alternative : Déploiement Docker (VPS / Cloud PlanetHoster)

Si votre offre PlanetHoster est un **HybridCloud / VPS** avec Docker et Docker Compose disponibles :

1. Copiez `.env.example` vers `.env` et remplissez `SESSION_SIGNING_SECRET`, `SQL_PASSWORD`, `NEXT_PUBLIC_APP_URL` et `RESEND_API_KEY`.
2. Lancez la pile complète (`ridemate-campus-postgres` + `ridemate-campus-app`, migrations automatiques incluses via `scripts/migrate-entrypoint.mjs`) :
   ```bash
   docker compose up -d --build
   ```
3. Vérifiez l'état de santé des deux conteneurs :
   ```bash
   docker compose ps
   docker logs ridemate-campus-app --tail 50
   ```
4. Configurez votre proxy inverse HTTPS (N0C / Nginx / Apache) vers `http://127.0.0.1:3000`.

---

## 9. Procédure de mise à jour sur N0C

Lorsqu'une nouvelle version est poussée sur GitHub :

```bash
cd ~/ridemate-campus
git fetch origin
git pull origin dev/shared   # ou main après PR validée
npm install --legacy-peer-deps
npm run db:migrate
NODE_OPTIONS="--max-old-space-size=2048" npm run build
```

Puis dans **N0C → Langages → Node.js**, cliquez sur **Redémarrer** pour charger la nouvelle version.
