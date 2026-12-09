# HANDOFF.md — État du Projet, Journal des Décisions & Guide de Reconnexion

**Branche active :** `dev/frontend` · **Branche commune (Kael & Reda) :** `dev/shared` · **Production :** `main`  
**URL en ligne (Cloudflare Workers + Neon) :** `https://ridemate-campus.theminervabrand.workers.dev`  
**Mode local par défaut :** Mock autonome (`NEXT_PUBLIC_USE_MOCK_DATA !== 'false'`) · **Production :** PostgreSQL réel (`NEXT_PUBLIC_USE_MOCK_DATA=false`)  
**Périmètre produit :** **RideMate CSSDA** — covoiturage **100 % gratuit (0 \$)** réservé exclusivement aux élèves (`@ele.cssda.ca`, `@ele.cssda.gouv.qc.ca`) et au personnel (`@cssda.ca`, `@cssda.gouv.qc.ca`) du Centre de services scolaire des Affluents (20 établissements).  
**Documentation :** [docs/GIT-WORKFLOW.md](docs/GIT-WORKFLOW.md) · [docs/tutoriel/Tutoriel-RideMate-CSSDA.pdf](docs/tutoriel/Tutoriel-RideMate-CSSDA.pdf)

---

## 1. Décisions d'Architecture Verrouillées

1. **Accès exclusif CSSDA + OTP réel Resend + Inscription Teams** :
   - Validation stricte `isCssdaEmail()` sur les 4 domaines officiels (`@ele.cssda.ca`, `@cssda.ca`, `@ele.cssda.gouv.qc.ca`, `@cssda.gouv.qc.ca` et sous-domaines directs) ; toute autre adresse rejetée `403 cssda_domain_required` côté client, mock et API serveur.
   - Zéro OAuth Apple ou Google (`POST /api/auth/login` rejette `403 oauth_provider_disabled`).
   - **OTP réel via Resend** (`src/lib/auth-flows.ts`, `src/lib/mailer.ts`) : courriel HTML + texte, `ALLOW_DEV_OTP_PREVIEW="false"` en production (zéro fuite de `previewCode` et zéro préremplissage client), erreur explicite `503 email_delivery_unavailable` si `RESEND_API_KEY` est absente, **délai anti-spam global de 45 s** (`429 otp_cooldown_active` avec `retryAfterSeconds` + compte à rebours live dans `AuthAndOnboardingFlow.tsx` / `login-form.tsx`).
   - Bouton **Compte démo (Alex)** clairement séparé (`ALLOW_PILOT_LOGIN="true"` / `NEXT_PUBLIC_ALLOW_PILOT_LOGIN="true"` en prévisualisation ; à passer à `false` en production fermée).
   - Onglet *S'inscrire (Teams)* redirigé vers Microsoft Teams (`NEXT_PUBLIC_CSSDA_TEAMS_SIGNUP_URL`).
2. **Territoire CSSDA complet (`ridemate_mock_store_v5`) & CFP des Riverains** :
   - 20 établissements officiels du CSSDA + 8 pôles Exo/Lanaudière-Sud, sélecteur interactif `CssdaPlaceCombobox` (recherche sans accents, catégories, adresse libre).
   - Section vitrine **Au cœur du CFP des Riverains** sur `/` avec 3 photos locales servies par Cloudflare (`public/images/cfp-riverains-facade.jpg`, `cfp-riverains-labs.webp`, `cfp-riverains-hall.webp`).
   - Carte MapLibre GL recentrée sur `[-73.58, 45.73]`, zoom molette direct sans `Ctrl` (`cooperativeGestures: false`), worker auto-hébergé (`/maplibre-gl-worker.mjs`).
3. **Zéro prix partout (0 \$)** :
   - Aucun montant `$` / `CAD`, `costShareMode` forcé à `'free'`, `/my-offers/ledger` dédié au **Carnet d'impact** (Trajets, Km partagés, CO₂ évité, Occupation %) avec export CSV UTF-8 BOM et JSON.
4. **UI/UX Attio × SaaS × Mobile (`shadcn/ui` `base-nova`)** :
   - Tokens Section 0 (`#F7F8FA` / `#171717`, accent unique `#2563EB` / `#3b82f6`, `Inter` / `JetBrains Mono`) et mise à l'échelle fluide grands écrans (`15px` → `16px` à `1280px` → `17px` à `1680px`, conteneurs `max-w-7xl 2xl:max-w-[1440px]`).
   - Desktop connecté : **barre latérale style Attio** (`AppShell.tsx`, `NavGroup.tsx`) avec menu workspace, barre `Rechercher ⌘K` + raccourci publier, navigation plate, groupe repliable badgé, raccourcis `+ Nouveau trajet` / `+ Nouveau message` et pilule réelle `Profil campus X/5` (`computeDriverReadiness`).
   - Landing publique : en-tête responsive sans débordement `375px`, grille d'accès rapide par établissement et **pied de page SaaS 4 colonnes**.
   - Messagerie : édition & suppression douce (`messages.edited_at`, `messages.deleted_at`), synchronisation **temps réel WebSocket** (`lib/realtime-chat.ts` + badge **En direct**), modèles rapides, notifications navigateur/PWA (`lib/notifications.ts`) et liste d'attente complète (`OfferDetail.tsx`).
   - SEO / Partage : image OpenGraph statique `public/og-image.png` (1200×630) servie avec l'URL publique `NEXT_PUBLIC_APP_URL`.
5. **Frontière API unique (`RideMateApiClient`) & Backend durci (PR #1 & PR #2 mergées)** :
   - Aucun composant UI n'appelle `fetch('/api/...')`, `pg` ou `@google/genai` directement.
   - Verrous SQL `FOR UPDATE` sur réservations et liste d'attente, pilote hybride `@neondatabase/serverless` sur Cloudflare Workers (`drizzle-orm/neon-http` sans socket TCP pour les requêtes + `Pool` WebSocket isolé pour `db.transaction`), auto-récupération des chunks en déploiement (`lib/chunk-recovery.ts`), rotation `tokenVersion`, confidentialité Loi 25 appliquée côté serveur, alertes courriel de covoiturage (`src/lib/notifications.ts`), endpoint temps réel `POST /api/realtime/conversations/[id]`, script CLI `bun run db:seed` (`scripts/seed-db.ts`), OpenAPI 3.1.0 (`/api/openapi.json`).

---

## 2. Suivi d'Avancement

| # | Bloc | Statut | Vérification |
|---|---|---|---|
| 1 | Refonte CSSDA 0 \$ × `shadcn/ui`, 20 établissements, Loi 25, cockpit conduite Waze/Maps | Terminé | `ridemate-rules.ts`, `AppShell.tsx`, `app/api/**` |
| 2 | Infrastructure Neon (Postgres, Storage S3, Functions, Realtime, AI Gateway) & Cloudflare Workers (`vinext`) | Terminé | `/api/health` (`connected`), 12 secrets Wrangler |
| 3 | PR #1 (backend durci `dev/reda` → `main`) & PR #2 (chat temps réel, alertes courriel, cooldown OTP 45 s, `db:seed`) | Terminé (MERGED) | PR #1 (`687cc77`), PR #2 (`f2ec4d5` dans `dev/shared`) |
| 4 | Domaines `@ele.cssda.ca` / `@cssda.ca`, OTP Resend + bouton Démo séparé, polish `/auth` | Terminé | `@gmail.com` → `403`, `@ele.cssda.ca` → `503` sans `previewCode`, démo → `200` |
| 5 | Sidebar Attio, Footer SaaS, mise à l'échelle grands écrans, photos CFP des Riverains, fix mobile `375px` & `og:image` prod | Terminé | Captures live `1600px`, `OG_PROD: true` |
| 6 | Chat temps réel WebSocket en direct (`@neon/realtime/client`) + origine Neon autorisée | Terminé | Push live vérifié : insert, edit (`edited_at`) & delete (`deleted_at`) |
| 7 | Guide PDF utilisateur complet avec vraies captures HD + déploiement PlanetHoster N0C / Supabase / Docker | Terminé | [Tutoriel-RideMate-CSSDA.pdf](docs/tutoriel/Tutoriel-RideMate-CSSDA.pdf) & [DEPLOY-PLANETHOSTER-N0C.md](docs/DEPLOY-PLANETHOSTER-N0C.md) |
| 8 | Décisions réunion CSSDA : accueil sans transporteurs externes, fonctionnement dès `/auth`, switcher Passager ⇄ Conducteur, `/planner` simulation pure, ETA `~XX min`, récurrence 3–4 sem. & attente 15 min | Terminé | `tsc --noEmit` (0 err), `eslint .` (0 err, 0 warn), `bun test` (**65 pass, 1 skip**), Playwright live (0 bug / 0 fuite transporteur), `build:n0c` & `deploy:vinext` OK |
| 9 | Fusion `dev/frontend` + `dev/reda` (`b4134a4`) : migration `0001_pretty_cammi` (`users.last_name`, `offers.non_smoking`), `DEPLOY.md` unifié PlanetHoster N0C, `server.js`, `Dockerfile`/`docker-compose.yml` & `scripts/migrate-to-planethoster.mjs` (`backups/planethoster-data.sql` exporté) | Terminé | `tsc --noEmit` (0 err), `eslint .` (0 err), `bun test` (**66 pass, 1 skip**), `next build` OK |

---

## 3. Déploiement Cloudflare Workers & Infrastructure Neon

- **URL Cloudflare Workers :** `https://ridemate-campus.theminervabrand.workers.dev`
- **Projet Neon :** `Ridemates` (`sparkling-smoke-72804395`), branche `production` (`br-restless-credit-bel6g3x3`, `aws-us-east-2`, Postgres 18) :
  - **Postgres** (`DATABASE_URL` / `DATABASE_URL_UNPOOLED`), **Object Storage** (`uploads`), **Functions** (`hello.ts`), **Realtime** (origines autorisées : `https://ridemate-campus.theminervabrand.workers.dev` et `http://localhost:3000`), **AI Gateway** (repli CSSDA déterministe si crédits IA à 0 \$).
- **Secrets Cloudflare déjà présents :** `DATABASE_URL`, `SESSION_SIGNING_SECRET`, `AWS_*` (4), `NEON_AI_GATEWAY_*` (2), `NEON_REALTIME_*` (2), `NEON_BRANCH_ID`, `NEON_FUNCTION_HOST_SUFFIX`.
- **Action restante pour activer les vrais courriels (OTP + alertes trajets) :**
  ```powershell
  bun x wrangler secret put RESEND_API_KEY
  bun x wrangler secret put MAIL_FROM
  ```

### Commande de déploiement Cloudflare (Windows PowerShell)
Toujours passer `NEXT_PUBLIC_APP_URL` au build pour que `og:image` et `canonical` pointent vers la production :
```powershell
$env:NEXT_PUBLIC_USE_MOCK_DATA = "false"
$env:NEXT_PUBLIC_ALLOW_PILOT_LOGIN = "true"
$env:NEXT_PUBLIC_APP_URL = "https://ridemate-campus.theminervabrand.workers.dev"
bun run build:vinext
bun run deploy:vinext
```

---

## 4. Commandes Rapides & Reconnexion Locale / VPS

```bash
bun run dev          # Mode Mock autonome sur http://localhost:3000
docker compose up -d # PostgreSQL 16 local (si NEXT_PUBLIC_USE_MOCK_DATA=false)
bun run db:push      # Aligne PostgreSQL sur src/db/schema.ts
bun run db:seed      # Seed CLI des 20 établissements CSSDA & pilote
bun x next typegen   # Regénère les types de routes Next.js (à faire après build:vinext)
bun run typecheck    # tsc --noEmit
bun run lint         # ESLint flat config
bun test             # 67 tests (unitaires, intégration, parité i18n, sécurité, Neon)
npm.cmd run build    # Build production Next.js standalone (Windows PowerShell)
npm.cmd run db:export-planethoster # Exporte la BD courante vers backups/planethoster-data.sql
```

Pour héberger sur **PlanetHoster N0C** (`mg.n0c.com` / Passenger / Docker) et migrer depuis Neon, suivre [DEPLOY.md](DEPLOY.md).  
Pour héberger sur un **VPS Linux** (Ubuntu, PostgreSQL Docker, Nginx, HTTPS, Resend, MinIO), suivre la Partie 3 du guide [docs/tutoriel/Tutoriel-RideMate-CSSDA.pdf](docs/tutoriel/Tutoriel-RideMate-CSSDA.pdf).  
Pour le workflow multi-développeurs (`dev/frontend`, `dev/reda` → `dev/shared` → `main`), consulter [docs/GIT-WORKFLOW.md](docs/GIT-WORKFLOW.md).
