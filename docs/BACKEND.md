# Guide Backend & Base de données — RideMate CSSDA

Ce guide décrit l'architecture serveur unifiée (`dev/frontend` + PR #1 & PR #2 de `dev/reda`) : PostgreSQL/Drizzle, **30+ routes API (`app/api/**`)**, sécurité CSSDA stricte, temps réel Neon, courriels Resend, contrôles Loi 25 et OpenAPI 3.1.

---

## 1. Base de données PostgreSQL & Drizzle ORM

- **Développement local Docker (`docker-compose.yml`, `docker/init-db.sql`)** : PostgreSQL 16 sur `127.0.0.1:5432`.
- **Production Neon (`neon.ts`)** : branche `production` (Postgres 18), schéma poussé via `DATABASE_URL_UNPOOLED` (`src/db/drizzle.config.ts`), requêtes runtime via `DATABASE_URL` poolé avec isolation par requête dans Workers (`src/db/index.ts`) et `withDbRetry()`.
- **CLI seed (`scripts/seed-db.ts`)** : `bun run db:seed` vérifie la santé DB puis initialise les 20 établissements CSSDA et le compte pilote.
- **Tables complètes (`src/db/schema.ts`, toutes en `timestamptz`)** :
  - `schools`, `users` (OTP HMAC-SHA256, `verification_attempts`, `token_version`, 4 toggles Loi 25), `offers` (`cost_share_mode = 'free'`, récurrence, `series_id`, `trip_phase`, `approved_meeting_spots`), `bookings` (contrainte partielle active unique par offre/passager), `offer_waitlist`, `driver_reviews`, `passenger_reviews`, `ride_templates`, `driver_ledger_entries`, `regular_riders`, `driver_mutation_receipts`, `corridor_alerts`.
  - `conversations`, `messages` (`message_type`, `system_meta`, `read_at`, `edited_at`, `deleted_at`), `favorites`, `blocks`, `reports`, `nurturing_leads`.

---

## 2. Sécurité, Auth OTP, Courriels & Rate Limiting

- **`middleware.ts` & `src/lib/rate-limit.ts`** : rate limiter glissant borné Edge-safe (5 paliers, `429` + `X-RateLimit-*`), CORS `/api/*`, en-têtes sécurité + `X-Request-ID`.
- **`src/lib/auth-flows.ts` & `src/lib/auth-server.ts`** :
  - Domaines autorisés : `@ele.cssda.ca`, `@cssda.ca`, `@ele.cssda.gouv.qc.ca`, `@cssda.gouv.qc.ca` (rejet `403 cssda_domain_required` sinon ; OAuth Google/Apple rejeté `403 oauth_provider_disabled`).
  - **Délai global anti-spam OTP de 45 s** (`429 otp_cooldown_active` + `retryAfterSeconds` + en-tête `Retry-After`).
  - **Envoi Resend HTML + texte** (`src/lib/mailer.ts`) : si `ALLOW_DEV_OTP_PREVIEW !== 'true'` et que `RESEND_API_KEY` est absente, le challenge est nettoyé et l'API renvoie `503 email_delivery_unavailable` sans jamais fuiter `previewCode`.
  - Double transport `HttpOnly` cookie `rm_session` + `Authorization: Bearer`, rotation `tokenVersion`, 5 tentatives OTP max.
- **`src/lib/notifications.ts`** : alertes courriel transactionnelles optionnelles (`notifyRideParticipantEmail`) lors d'une demande, réservation instantanée, acceptation, refus, annulation ou attribution depuis la liste d'attente (no-op silencieux sans `RESEND_API_KEY`).
- **Verrous SQL `FOR UPDATE`** : transactions atomiques sur réservations, acceptations et promotions de liste d'attente ; batching `serializeBookingRows` anti-N+1.

---

## 3. Inventaire des Routes API (`app/api/**`)

### Observabilité & Documentation
- **`GET /api/health`** : état de santé hybride (`ok`, `status`, `database`, `latencyMs`, `uptimeSeconds`).
- **`GET /api/openapi.json`** : spécification OpenAPI 3.1.0 (incluant `/api/realtime/offers` et `/api/realtime/conversations/{id}`).

### Authentification, Profil & Loi 25
- **`POST /api/auth/login`** & **`POST /api/auth/school-verify`** : flux CSSDA OTP (`45 s` cooldown) + pilote (`ALLOW_PILOT_LOGIN`), cookie `rm_session`.
- **`POST /api/auth/logout`** : rotation `tokenVersion` + suppression cookie.
- **`GET / PATCH / DELETE /api/auth/me`** & **`GET /api/auth/me/export`** : profil, 4 contrôles Loi 25, export JSON téléchargeable et effacement transactionnel.

### Offres, Réservations, Liste d'attente & Suite Conducteur
- **`GET / POST /api/offers`**, **`GET / PATCH / DELETE /api/offers/[id]`**, **`GET / POST / DELETE /api/offers/[id]/reserve`** *(auth `401`)*.
- **`GET / POST /api/bookings`**, **`PATCH /api/bookings/[id]`** *(auth `401`, alertes courriel `notifyRideParticipantEmail`)*.
- **`GET / POST / PATCH / DELETE /api/driver/offers/[id]/waitlist`** *(auth `401`)* : rejoindre, quitter (`DELETE`), lister et promouvoir (`PATCH` avec `FOR UPDATE` + alerte courriel).
- **`/api/driver/**`** *(auth `401`)* : `readiness`, `templates`, `demand`, `series/[seriesId]`, `offers/[id]/broadcast|boarding|trip-phase`, `ledger`, `regulars`, `reviews/passenger|reply`.

### Messagerie, Temps réel, Stockage & Services
- **`GET / POST /api/conversations`**, **`GET / POST /api/conversations/[id]/messages`**, **`PATCH / DELETE /api/conversations/[id]/messages/[messageId]`**, **`POST /api/conversations/[id]/read`** : vérification `allowDirectMessages` y compris sur les suivis, édition et suppression douce.
- **`POST /api/realtime/conversations/[id]`** *(auth `401`, participant vérifié `403`)* & **`POST /api/realtime/offers`** : requêtes Drizzle scellées (`@neon/realtime` + `@neon/realtime-drizzle`), retournent `503 realtime_unconfigured` si Realtime n'est pas configuré.
- **`POST / GET / DELETE /api/storage/uploads`** : téléversement JPEG/PNG/WebP S3 (`forcePathStyle: true`) vers Neon Object Storage ou MinIO.
- **`GET / POST /api/schools`**, **`POST /api/schools/verify`**, **`/api/favorites`**, **`/api/blocks`**, **`/api/reports`**, **`/api/routes`**, **`/api/routes/plan`**, **`/api/nurturing`**, **`/api/grounding/*`**.
- **Neon Function `hello.ts`** : endpoint santé connecté à PostgreSQL (`attachDatabasePool`).
