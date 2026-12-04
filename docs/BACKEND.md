# Guide Backend & Base de données — RideMate Campus (CSSDA Production-Ready)

Ce guide reflète l'architecture serveur unifiée (`dev/frontend` + apports backend `dev/reda`) : PostgreSQL/Drizzle, **27 routes API (`app/api/**`)**, sécurité CSSDA stricte, contrôles Loi 25, spécification OpenAPI 3.1 et parité 100 % avec `HttpApiClient` / `MockApiClient`.

---

## 1. Base de données PostgreSQL & Drizzle ORM

- **Développement local Docker (`docker-compose.yml`, `docker/init-db.sql`)** : démarre PostgreSQL 16 (`ridemate_campus` et `ridemate_campus_test`) sur `127.0.0.1:5432` avec identifiants alignés sur `.env.example`.
- **`src/db/index.ts`** : singleton `pg.Pool` sur `global._postgresPool`, supporte `DATABASE_URL` ou `SQL_*` (avec garde `Number.isFinite` sur `SQL_PORT`), TLS configuré via `PGSSLMODE`, `checkDbHealth()` (`{ ok, latencyMs }`), `closePool()`, et `withDbRetry()` (`src/db/db-retry.test.ts`).
- **Tables complètes (`src/db/schema.ts`, toutes en `timestamptz`)** :
  - `schools` (20 établissements CSSDA, index unique `google_place_id`).
  - `users` (profil complet conducteur, préférences, `verification_code` HMAC-SHA256, `verification_attempts`, `token_version`, **4 contrôles Loi 25** : `show_school_on_profile`, `allow_direct_messages`, `same_school_only`, `hide_avatar_publicly`, index `users_school_email_idx`, `users_school_id_idx`, `users_deleted_at_idx`).
  - `offers` (défaut `cost_share_mode = 'free'`, récurrence, aller-retour, `series_id`, `trip_phase`, `approved_meeting_spots`).
  - `bookings` (source canonique unique des réservations — contrainte partielle active `(offer_id, passenger_id) WHERE status IN ('pending','accepted')`).
  - `driver_reviews`, `passenger_reviews`, `ride_templates`, `offer_waitlist`, `driver_ledger_entries`, `regular_riders`, `driver_mutation_receipts`, `corridor_alerts`.
  - `conversations`, `messages` (`message_type`, `system_meta`, `read_at`), `favorites`, `blocks`, `reports`, `nurturing_leads`.
- **Pagination curseur & helpers (`src/db/repository.ts`)** : `paginateByCursor` (1..50), `resolvePublicAuthorSchoolName` (masquage `'CSSDA Vérifié'`), `getBlockedUsersDetails`, `listAllSchools` enrichi (`nameFr`, `nameEn`, `category`, `categoryLabel`), `resetSeedCacheForTests`.

---

## 2. Sécurité, CORS, Rate Limiting & OpenAPI

- **`middleware.ts` & `src/lib/rate-limit.ts`** :
  - Rate limiter glissant borné Edge-safe (5 paliers, max 5 000 clés, `429` + `X-RateLimit-*`).
  - CORS `/api/*` (`resolveCorsOrigin`, `applyCorsHeaders`, préflight `OPTIONS 204`, `Access-Control-Allow-Credentials: true` uniquement pour origines explicites).
  - En-têtes de sécurité (`CSP`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, `x-request-id` / `X-Request-ID`).
- **`src/lib/auth-server.ts`** :
  - Accès strictement CSSDA (`@cssda.gouv.qc.ca` et `@ele.cssda.gouv.qc.ca`, zéro OAuth Google/Apple).
  - Double transport `HttpOnly` cookie `rm_session` + `Authorization: Bearer rm_...`, révocation `tokenVersion`, OTP haché avec verrouillage 5 essais, `allowReactivateDeleted`.
  - `SESSION_SIGNING_SECRET` ≥ 32 car. obligatoire en production ; `ADMIN_EMAILS` défaut `admin@cssda.gouv.qc.ca`.
- **`src/lib/routing-service.ts`** : calcul d'itinéraires OSRM → Google Routes v2 → Haversine avec cache borné 500 entrées et défauts CSSDA (Gare Exo Repentigny → CFP des Riverains).
- **`src/lib/logger.ts`** : masquage récursif des PII/jetons + filtrage `LOG_LEVEL`.
- **`src/lib/openapi-spec.ts`** : spécification OpenAPI 3.1.0 servie sur `GET /api/openapi.json`.

---

## 3. Inventaire des Routes API (`app/api/**`)

### Observabilité & Documentation
- **`GET /api/health`** : état de santé hybride (`ok`, `status`, `mode`, `database`, `db`, `latencyMs`, `dbLatencyMs`, `uptimeSeconds`).
- **`GET /api/openapi.json`** : spécification OpenAPI 3.1.0 cacheable (`s-maxage=300`).

### Authentification, Profil & Loi 25
- **`POST /api/auth/login`** : connexion unifiée CSSDA (`provider: 'email' | 'pilot'`, rejette `google`/`apple` avec `403 oauth_provider_disabled`), dépose cookie `rm_session` et retourne `{ token, user, blockedUsers }`.
- **`POST /api/auth/school-verify`** : flux OTP historique (`pilot | request | confirm | verify`).
- **`POST /api/auth/logout`** : rotation `tokenVersion` + suppression cookie `rm_session`.
- **`GET / PATCH / DELETE /api/auth/me`** : profil + 4 toggles Loi 25 (`showSchoolOnProfile`, `allowDirectMessages`, `sameSchoolOnly`, `hideAvatarPublicly`) + effacement transactionnel Loi 25.
- **`GET /api/auth/me/export`** : export JSON téléchargeable (`Content-Disposition: attachment; filename="ridemate-mes-donnees.json"`, `lawCompliance`, `privacySettings`, toutes tables liées).

### Offres, Réservations & Suite Conducteur
- **`GET / POST /api/offers`** *(auth `401`)* : filtres (`departure`, `destination`, `date`, `sameSchool=1`, `schoolId`, `minSeats`, `cursor`, `limit`) + pagination `{ offers, nextCursor, hasMore }` + création récurrente / aller-retour.
- **`GET / PATCH / DELETE /api/offers/[id]`** *(auth `401`)* : détail, `seatDelta`, `action: 'complete'`, suppression douce avec annulation des réservations.
- **`GET / POST / DELETE /api/offers/[id]/reserve`** *(auth `401`)* : adaptateur de compatibilité adossé à la table canonique `bookings` (aucune désynchronisation des places).
- **`GET / POST /api/bookings`**, **`PATCH /api/bookings/[id]`** *(auth `401`)* : cycle complet `pending → accepted | declined | cancelled | completed`.
- **`/api/driver/**`** *(auth `401`)* : `readiness`, `templates`, `demand`, `series/[seriesId]`, `offers/[id]/broadcast|boarding|trip-phase|waitlist`, `ledger`, `regulars`, `reviews/passenger|reply`.

### Répertoire CSSDA, Messagerie, Sécurité & Routage
- **`GET / POST /api/schools`** : 20 établissements CSSDA classés par catégorie (`?category=&locale=`, retourne `{ schools, categories }`) ; `POST` verrouillé (`403 school_creation_disabled`).
- **`POST /api/schools/verify`** : recherche locale dans les 20 établissements CSSDA ; `register` verrouillé (`403 school_creation_disabled`).
- **`GET / POST /api/conversations`**, **`GET / POST /api/conversations/[id]/messages`**, **`POST /api/conversations/[id]/read`** : vérifie `allowDirectMessages` (`403 messages_disabled_by_user`), pagination curseur, compteurs non lus.
- **`GET / POST / DELETE /api/favorites`** : supporte `{ offerId, action: 'toggle' }`.
- **`GET / POST / DELETE /api/blocks`** : liste détaillée, vérification d'existence (`404`), blocage/déblocage.
- **`GET / POST / PATCH /api/reports`** : modération admin, vérification cible (`404`), retourne `caseRef` + `caseReference`.
- **`GET /api/routes`** & **`POST /api/routes/plan`** *(auth `401`)* : itinéraires OSRM + fallback CSSDA via `routing-service.ts`.
- **`GET / POST /api/nurturing`** : exige `isCssdaEmail()` (`403 cssda_domain_required`).
- **`POST /api/grounding/campus-info`** & **`POST /api/grounding/meeting-spots`** : aide contextuelle via Neon AI Gateway (`NEON_AI_GATEWAY_BASE_URL`), `GEMINI_API_KEY` ou repli déterministe CSSDA.
- **`POST / GET / DELETE /api/storage/uploads`** : téléversement JPEG/PNG/WebP authentifié vers Neon Object Storage (`uploads`, URLs présignées S3 `forcePathStyle: true`).
- **`POST /api/realtime/offers`** : scellement de requête Drizzle (`@neon/realtime` + `@neon/realtime-drizzle`) pour flux d'offres en direct.
- **Neon Function `hello.ts`** : endpoint santé connecté à PostgreSQL (`attachDatabasePool`) géré via `neon.ts`.
