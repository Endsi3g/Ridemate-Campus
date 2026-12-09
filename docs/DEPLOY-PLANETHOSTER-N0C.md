# Déploiement sur PlanetHoster N0C (PostgreSQL N0C ou Supabase + Node.js / Docker)

Ce guide correspond exactement au panneau **PlanetHoster N0C** (`Version 7.1.x`) visible sur votre serveur.

---

## Option A — Base PostgreSQL intégrée à N0C (`127.0.0.1:5432`)

Depuis l'écran **Bases de données → PostgreSQL** de N0C :

1. **Créer la base de données** :
   - Cliquez sur **Créer** à droite de *BASES DE DONNÉES ACTUELLES*.
   - Nommez la base (ex. `nwsmvcctmg_ridemate`).
2. **Créer l'utilisateur PostgreSQL** :
   - Cliquez sur **Créer** à droite de *UTILISATEURS ACTUELS*.
   - Créez l'utilisateur (ex. `nwsmvcctmg_app`) avec un mot de passe fort, cochez l'accès à la base `nwsmvcctmg_ridemate`, puis cliquez sur **Synchroniser les octrois**.
3. **Chaîne `DATABASE_URL` locale N0C** (détection automatique sans SSL dans `src/db/index.ts`) :
   ```env
   DATABASE_URL="postgresql://nwsmvcctmg_app:VOTRE_MOT_DE_PASSE@127.0.0.1:5432/nwsmvcctmg_ridemate"
   PGSSLMODE="disable"
   ```

## Option B — Base PostgreSQL externe sur Supabase (région `ca-central-1` Montréal)

Si vous préférez héberger la base sur **Supabase** tout en hébergeant le front/API sur PlanetHoster :

```env
DATABASE_URL="postgresql://postgres.<PROJECT_REF>:<PASSWORD>@aws-0-ca-central-1.pooler.supabase.com:6543/postgres"
DATABASE_URL_UNPOOLED="postgresql://postgres.<PROJECT_REF>:<PASSWORD>@aws-0-ca-central-1.pooler.supabase.com:5432/postgres"
PGSSLMODE="require"
```
`src/db/index.ts` active automatiquement TLS compatible avec le pooler Supabase.

---

## Lancement de l'application sur PlanetHoster N0C

### Mode 1 — Via le gestionnaire Node.js intégré à N0C (`</> Langages → Node.js`)

1. Dans N0C, ouvrez **`</> Langages` → `Node.js`** → **Créer une application** :
   - **Version Node.js** : `22` (ou `20`)
   - **Mode** : `Production`
   - **Domaine** : sélectionnez le domaine de production CSSDA
   - **Fichier de démarrage (`Application startup file`)** : `server.js`
2. Ajoutez les variables d'environnement dans l'interface N0C (ou dans un fichier `.env.production` à la racine) à partir de `.env.production.example` :
   - `NEXT_PUBLIC_USE_MOCK_DATA=false`
   - `NEXT_PUBLIC_ALLOW_PILOT_LOGIN=false` (ou `true` pendant les tests)
   - `NEXT_PUBLIC_APP_URL=https://votre-domaine-production.ca`
   - `DATABASE_URL=...` (Option A N0C ou Option B Supabase)
   - `SESSION_SIGNING_SECRET=...` (64 caractères hex aléatoires)
   - `RESEND_API_KEY=...` et `MAIL_FROM=...`
3. En SSH (ou Terminal N0C) dans le dossier de l'application :
   ```bash
   npm install --legacy-peer-deps
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   npm run build:n0c
   ```
4. Cliquez sur **Redémarrer** dans **`</> Langages → Node.js`**, puis vérifiez `https://votre-domaine-production.ca/api/health` (`"database": "connected"`).

### Mode 2 — Via Docker sur VPS HybridCloud (accès root SSH)

Si Reda déploie via Docker sur le VPS :

```bash
cp .env.production.example .env
# Éditer .env avec DATABASE_URL (Supabase ou conteneur postgres) et NEXT_PUBLIC_APP_URL
docker compose up -d --build
```
