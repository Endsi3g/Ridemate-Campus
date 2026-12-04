# HANDOFF.md — État du Projet, Journal des Décisions & Guide de Reconnexion Backend

**Branche active :** `dev/frontend` · **Branche commune (Kael & Reda) :** `dev/shared` · **Production :** `main`  
**Mode par défaut :** Frontend 100 % autonome en Mock Data (`NEXT_PUBLIC_USE_MOCK_DATA !== 'false'`)  
**Périmètre produit :** **RideMate CSSDA** — covoiturage **100 % gratuit (0 \$)** réservé exclusivement aux élèves (`@ele.cssda.gouv.qc.ca`) et au personnel (`@cssda.gouv.qc.ca`) du Centre de services scolaire des Affluents (20 établissements).  
**Workflow Git multi-agents :** [docs/GIT-WORKFLOW.md](docs/GIT-WORKFLOW.md)

---

## 1. Décisions d'Architecture Verrouillées

1. **Accès exclusif CSSDA + Inscription via Microsoft Teams** :
   - Validation stricte `isCssdaEmail()` (`@ele.cssda.gouv.qc.ca` et `@cssda.gouv.qc.ca`, toute autre adresse rejetée `403 cssda_domain_required` côté client, mock et API serveur).
   - Zéro OAuth Apple ou Google (`signInOAuth`, `AppleLogo`, `GoogleLogo` et imports `firebase/auth` supprimés).
   - Barrière d'authentification globale dans `AppShell` : redirige tout visiteur non connecté hors `/auth` et `/legal` vers `/auth?next=...`. Les lectures serveur (`GET /api/offers`, `GET /api/offers/[id]`, `GET /api/drivers/[id]`, `POST /api/routes/plan`) exigent `resolveAuthFromRequest` (`401`).
   - L'inscription sur `/auth` (onglet *S'inscrire (Teams)*) redirige vers Microsoft Teams (`NEXT_PUBLIC_CSSDA_TEAMS_SIGNUP_URL`, défaut `https://teams.microsoft.com`).
2. **Territoire CSSDA complet (`ridemate_mock_store_v5`)** :
   - 20 établissements officiels du CSSDA (CFP des Riverains, CFP des Moulins Terrebonne & Mascouche, SAE des Affluents, Centres FGA L'Avenir & La Croisée, et 14 écoles secondaires dont Félix-Leclerc, Jean-Baptiste-Meilleur, Armand-Corbeil, des Rives, Le Prélude, etc.) + 8 pôles publics Exo/Lanaudière-Sud.
   - Carte recentrée sur `[-73.58, 45.73]` avec polylignes locales pré-calculées.
3. **Zéro prix partout (0 \$)** :
   - Suppression totale des montants `$` / `CAD`, estimateurs d'essence, sélecteur `costShareMode` (forcé à `'free'`), champ `fuelLPer100Km` et cases `settledOffApp`.
   - `/my-offers/ledger` transformé en **Carnet de trajets & impact** (Trajets, Km partagés, CO₂ évité, Taux d'occupation %) avec export CSV UTF-8 BOM et JSON sans aucune colonne monétaire.
4. **Refonte UI/UX Linear × Vercel × Uber × Waze sur `shadcn/ui` (`base-nova`)** :
   - Conservation intégrale des tokens Section 0 (`#F7F8FA` / `#0B0D11`, terracotta `#2563EB` / `#6B9BFF`, `Fraunces` / `Inter` / `JetBrains Mono`).
   - Desktop : `Sidebar` pliable (`variant="inset"`), `Breadcrumb`, palette `⌘K` (`CommandDialog`), vue scindée Liste + Carte, tableau `Table` sur le carnet d'impact.
   - Auth : `login-05` officiel avec `Tabs`, `Field`, `InputOTP` (6 cases), `MicrosoftTeamsLogo`.
   - Mobile & Conduite : accueil Uber « Où allez-vous ? », barre 5 onglets, cockpit conducteur plein écran avec **Waze** (`WazeLogo`) + **Google Maps** (`GoogleMapsLogo`) et `Sheet` sécurité 911.
5. **Frontière API unique (`RideMateApiClient`) & Backend unifié** :
   - **Docker PostgreSQL local (`docker-compose.yml`, `docker/init-db.sql`)** : PostgreSQL 16 prêt en 1 commande (`docker compose up -d`) pour `ridemate_campus` et `ridemate_campus_test`, avec schéma unifié (`showSchoolOnProfile`, `allowDirectMessages`, `sameSchoolOnly`, `hideAvatarPublicly`, `offers.costShareMode = 'free'`).
   - **API & Sécurité unifiées (`dev/frontend` + `dev/reda`)** : `/api/openapi.json` (OpenAPI 3.1.0), `/api/auth/login` (CSSDA OTP/pilote + HttpOnly cookie, OAuth Google/Apple rejeté `403`), `/api/offers/[id]/reserve` (adaptateur canonique sur `bookings`), `/api/routes` (`GET`) & `/api/routes/plan` (`POST`) via `src/lib/routing-service.ts`, CORS configuré dans `middleware.ts`, pagination curseur (`offers`, `conversations`), `GET /api/blocks`, `POST /api/favorites` toggle.
   - **Répertoire CSSDA fermé & Contrôles Loi 25** : `GET /api/schools` groupé (`secondary` / `cfp` / `cea` + `<optgroup>` dans `ProfileView` et `AuthAndOnboardingFlow`), `POST /api/schools` & `registerSchool` verrouillés (`403 school_creation_disabled`), 4 contrôles Loi 25 sur `/profile` en mode Mock & HTTP.
   - Aucun composant client n'appelle `fetch('/api/...')`, `pg`, `firebase` ou `@google/genai` directement.
   - Reconnexion backend en une seule variable d'environnement (`NEXT_PUBLIC_USE_MOCK_DATA=false`).

---

## 2. Suivi d'Avancement — Refonte CSSDA × shadcn/ui

| # | Étape | Statut | Vérification |
|---|---|---|---|
| 1 | Correctifs lint (`button.tsx`, `ContactBookingFlow.tsx`) + installation de 30+ composants `shadcn/ui` (`base-nova`) & logos Teams/Waze | Terminé | `components/ui/*`, `BrandLogos.tsx` |
| 2 | Contrôle d'accès CSSDA strict (`isCssdaEmail`), 20 établissements + 8 pôles Lanaudière-Sud, store `v5` et routes serveur verrouillées | Terminé | `ridemate-rules.ts`, `seed-data.ts`, `mock-client.ts`, `app/api/**` |
| 3 | Dictionnaires FR/EN 100 % gratuits, Teams, Sidebar & `⌘K` | Terminé | `i18n-parity.test.ts` (3/3) |
| 4 | `AppShell` (Sidebar Linear + Breadcrumb + barre 5 onglets + barrière CSSDA), `CommandPalette` (`⌘K`), primitives shadcn | Terminé | `AppShell.tsx`, `CommandPalette.tsx`, `DemoPersonaBar.tsx` |
| 5 | `/auth` sur `login-05` (`InputOTP` + onglet Teams, 0 Apple/Google) & `/legal` CSSDA | Terminé | `login-form.tsx`, `AuthAndOnboardingFlow.tsx`, `LegalView.tsx` |
| 6 | Refonte `/` (hub Uber CSSDA), `/offers` (0 \$ + 20 écoles), `/offers/[id]`, `/favorites`, `/planner` | Terminé | Zéro prix / zéro mention Montréal |
| 7 | Refonte Conducteur : `/my-offers/[id]/live` (Waze + Google Maps + `Sheet`), `/my-offers/ledger` (`Table` 0 \$), `DriverRideClosureModal`, `DriverReadinessCard`, `PublishOfferForm`, `ProfileView`, `DriverBroadcastSheet`, `DriverIncomingRequestSheet` | Terminé | Zéro `costShareMode` / `fuelLPer100Km` / `settledOffApp` |
| 8 | Tests, build, audit statique & documentation | Terminé | `tsc --noEmit` (0 err), `eslint .` (0 err, 0 warn), `bun test` (**40/40 pass**), `next build` (**20/20 pages OK**) ; QA Chrome live prête dès activation `chrome://inspect/#remote-debugging` |

---

## 3. Guide de Reconnexion Backend (`NEXT_PUBLIC_USE_MOCK_DATA=false`)

```env
NEXT_PUBLIC_USE_MOCK_DATA=false
NEXT_PUBLIC_CSSDA_TEAMS_SIGNUP_URL=https://teams.microsoft.com/...
SQL_HOST=127.0.0.1
SQL_PORT=5432
SQL_USER=postgres
SQL_PASSWORD=ridemate_dev_password
SQL_DB_NAME=ridemate_campus
PGSSLMODE=disable
SESSION_SIGNING_SECRET=<openssl rand -hex 32>
ADMIN_EMAILS=admin@cssda.gouv.qc.ca
ALLOW_PILOT_LOGIN=false
CORS_ALLOWED_ORIGINS=*
RESEND_API_KEY=...
# Optionnel :
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=...
GEMINI_API_KEY=...
```

1. Démarrer PostgreSQL local (`docker compose up -d`) puis appliquer le schéma via `bun run db:push` (ou `bun run db:generate && bun run db:migrate`).
2. Vérifier `GET /api/health` (`ok: true`, `status: "ok"`, `database: "connected"`) et `GET /api/openapi.json`.
3. Vérifier qu'une adresse non-CSSDA (`@gmail.com`) retourne bien `403 cssda_domain_required` sur `POST /api/auth/login` et `POST /api/auth/school-verify`, et qu'une requête anonyme sur `GET /api/offers` retourne `401 unauthorized`.

---

## 4. Déploiement Cloudflare Workers & Infrastructure Neon (`vinext` + Wrangler)

- **Configuration Cloudflare** : `vite.config.ts` (`vinext` + `@cloudflare/vite-plugin`) et `wrangler.jsonc` (`name: "ridemate-campus"`, `compatibility_flags: ["nodejs_compat"]`, `NEXT_PUBLIC_USE_MOCK_DATA: "false"` connecté à Neon en ligne).
- **URL Cloudflare Workers (Live Neon)** : `https://ridemate-campus.theminervabrand.workers.dev`
- **Services Neon (`neon.ts`, projet `Ridemates` / `sparkling-smoke-72804395`, branche `production`)** :
  - **Lakebase Postgres (`DATABASE_URL` / `DATABASE_URL_UNPOOLED`)** : schéma Drizzle poussé via connexion directe (`src/db/drizzle.config.ts`), pool isolé par requête dans Workers (`src/db/index.ts`), 20 établissements CSSDA + comptes pilotes.
  - **Object Storage (`uploads`, `src/lib/neon-storage.ts`, `app/api/storage/uploads/route.ts`)** : stockage S3 compatible (`forcePathStyle: true`) avec URLs présignées et contrôle d'appartenance.
  - **Neon Functions (`hello.ts`, `src/lib/neon-functions.ts`)** : fonction santé Postgres déployée sur `https://br-restless-credit-bel6g3x3-hello.compute.c-9.us-east-2.aws.neon.tech/`.
  - **Neon Realtime (`src/lib/neon-realtime.ts`, `app/api/realtime/offers/route.ts`)** : scellement de requêtes Drizzle (`@neon/realtime` + `@neon/realtime-drizzle`) et push WebSocket en direct.
  - **Neon AI Gateway (`src/lib/gemini.ts`, `app/api/grounding/*`)** : priorité à `NEON_AI_GATEWAY_BASE_URL` / `NEON_AI_GATEWAY_TOKEN` avec repli déterministe CSSDA automatique (crédits IA prépayés requis côté Neon Billing pour activer les modèles).

```bash
neon deploy            # Déploie hello.ts et synchronise .env.local
bun run db:push        # Pousse le schéma Drizzle via DATABASE_URL_UNPOOLED
bun run build:vinext   # Compile l'app complète pour Cloudflare Workers dans dist/
bun run deploy:vinext  # Déploie sur Cloudflare Workers (via dist/server/wrangler.json)
```

---

## 5. Commandes Rapides

```bash
bun run dev          # Démarre en mode Mock autonome sur http://localhost:3000
bun run typecheck    # TypeScript strict (tsc --noEmit)
bun run lint         # ESLint flat config
bun test             # 57 tests unitaires + intégration + E2E + résilience + Neon helpers
bun run build        # Build production Next.js App Router (sans backend)
bun run build:vinext # Build production Cloudflare Workers (vinext)
```

Voir [docs/GIT-WORKFLOW.md](docs/GIT-WORKFLOW.md) pour synchroniser `dev/frontend` et `dev/reda` via `dev/shared` avant de créer une PR vers `main`.
