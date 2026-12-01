# Guide Backend & Base de données — RideMate Campus (SaaS Production-Ready)

Ce guide reflète exactement les **22 routes API serveur (`app/api/**`)**, le schéma Drizzle complet (`src/db/schema.ts`), la couche sécurité (`middleware.ts`, `src/lib/*`), et la parité 100 % avec `HttpApiClient`.

---

## 1. Base de données PostgreSQL & Drizzle ORM

- **`src/db/index.ts`** : singleton `pg.Pool` sur `global._postgresPool`, supporte `DATABASE_URL` ou `SQL_HOST`/`SQL_PORT`/`SQL_USER`/`SQL_PASSWORD`/`SQL_DB_NAME`, TLS/SSL activé automatiquement en production (`PGSSLMODE`), `checkDbHealth()` (`SELECT 1`), et `withDbRetry()` pour les reconnexions transitoires (`57P01–57P03`, `08000–08006`, `ECONNRESET`).
- **Tables complètes (`src/db/schema.ts`, toutes en `timestamptz` avec index ciblés)** :
  - `schools` (index unique `google_place_id`)
  - `users` (inclut `vehicle_model`, `vehicle_color`, `default_seats`, `preferred_amenities`, `bio`, `verification_code` haché SHA-256, `verification_attempts`, `token_version`, `updated_at`, `deleted_at`)
  - `offers` (inclut `recurrence_days`, `return_offer_id`, `series_id`, `estimated_km`, `completed_at`, `updated_at` + index `(status, departure_time)`, `author_id`, `series_id`)
  - `bookings` (contrainte unique partielle active `(offer_id, passenger_id) WHERE status IN ('pending','accepted')` + `cancellation_kind`, `reviewed_by_passenger`)
  - `driver_reviews` (contrainte unique `(booking_id, reviewer_id)`)
  - `corridor_alerts`
  - `conversations` (`last_read_by_initiator_at`, `last_read_by_driver_at`) & `messages` (`message_type`, `system_meta` JSONB, `read_at`)
  - `favorites`, `blocks`, `reports`, `nurturing_leads` (`unsubscribed_at`)
- **Migrations CLI (`package.json`)** : `bun run db:generate`, `bun run db:migrate`, `bun run db:push`. Le seeding de développement est désactivé en production (`NODE_ENV === 'production'`).

---

## 2. Sécurité, Observabilité & Résilience Serveur

- **`middleware.ts` & `src/lib/rate-limit.ts`** :
  - Identifiant de corrélation `x-request-id` (UUID) sur chaque requête/réponse.
  - Rate limiter glissant borné en mémoire (max 5 000 clés, anti-DoS mémoire) avec paliers dédiés (`auth` 15/min, `grounding` 20/min, `routing` 30/min, `mutation` 60/min, `default` 120/min) renvoyant `429` + `Retry-After` + `X-RateLimit-*`.
  - En-têtes de sécurité (`CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `HSTS` en prod, `Cache-Control: no-store` sur `/api/*`).
- **`src/lib/auth-server.ts`** :
  - `SESSION_SIGNING_SECRET` (≥ 32 car.) obligatoire en production (fail-fast).
  - Double support `HttpOnly; SameSite=Lax; Secure` cookie (`rm_session`) + `Authorization: Bearer` (`rm_` HMAC-SHA256 ou Firebase ID Token).
  - Révocation serveur via `token_version` + refus absolu de ressusciter un compte supprimé (`deleted_at IS NOT NULL`).
  - OTP cryptographique (`crypto.randomInt`), stockage haché HMAC-SHA256, comparaison temps constant (`timingSafeEqual`), verrouillage après 5 essais, jamais de `previewCode` exposé en production.
  - Liste d'administrateurs lue uniquement côté serveur via `process.env.ADMIN_EMAILS`.
- **`src/lib/api-utils.ts`, `src/lib/logger.ts`, `src/lib/mailer.ts`, `src/lib/env.ts`** :
  - Validation Zod systématique (`parseJsonBody`), échappement `ILIKE` (`escapeLikePattern`), assainissement anti-injection de prompt (`sanitizePromptInput`), logger JSON structuré avec masquage automatique des PII/jetons, et envoi transactionnel Resend (`RESEND_API_KEY`).

---

## 3. Inventaire Exact des 22 Routes API (`app/api/**`)

### Observabilité
- **`GET /api/health`** *(public)* : sonde liveness/readiness (`mode`, `status`, latence DB `SELECT 1` en mode HTTP, `Cache-Control: no-store`).

### Authentification, Profil & Loi 25
- **`GET /api/auth/me`** *(auth)* : `{ user, schools, blockedUsers }` (profil complet incluant véhicule, préférences, bio).
- **`PATCH /api/auth/me`** *(auth)* : validation Zod complète (prénom, `schoolId` vérifié FK, véhicule, couleur, places par défaut, préférences, bio, avatar).
- **`DELETE /api/auth/me`** *(auth)* : effacement transactionnel Loi 25 — restitue les places des réservations acceptées, annule les trajets/réservations actifs, purge favoris/alertes/blocages/leads, incrémente `token_version`, anonymise l'utilisateur et efface le cookie.
- **`GET /api/auth/me/export`** *(auth)* : export portable JSON Loi 25 (`profile`, `offers`, `bookings`, `favorites`, `conversations`, `sentMessages`, `reviews`, `corridorAlerts`).
- **`POST /api/auth/logout`** *(auth optionnelle)* : rotation `token_version` et suppression du cookie `rm_session`.
- **`POST /api/auth/school-verify`** *(public, rate-limité)* : `pilot` (bloqué en prod sauf `ALLOW_PILOT_LOGIN=true`), `request` (OTP haché + envoi mail sans écraser un compte existant), `confirm` / `verify`.

### Offres & Réservations
- **`GET /api/offers`** *(auth optionnelle)* : offres publiques filtrables (insensible aux accents, date `America/Toronto`, pagination) ou personnelles (`?mine=1`).
- **`POST /api/offers`** *(auth)* : création avec support récurrence hebdomadaire (`mon..fri`) + aller-retour lié → `{ offers, offer }`.
- **`GET /api/offers/[id]`** *(auth optionnelle)* : offre normalisée respectant `deletedAt` et blocages bilatéraux.
- **`PATCH /api/offers/[id]`** *(auth, auteur/admin)* : `action: 'complete'` (transactionnelle + messages système), `seatDelta: -1 | 1` atomique, mise à jour rapide `seats`/`status` ou édition complète.
- **`DELETE /api/offers/[id]`** *(auth, auteur/admin)* : soft-delete transactionnel annulant les réservations actives avec message système horodaté aux passagers.
- **`GET /api/bookings`** & **`POST /api/bookings`** *(auth)* : liste des réservations passager/conducteur et demande transactionnelle (validation `validateBookingRequest`, upsert conversation, message système `booking_requested`).
- **`PATCH /api/bookings/[id]`** *(auth, participant)* : transitions `accept | decline | cancel | complete` via `applyBookingTransition` + `classifyCancellationTiming` avec ajustement atomique des places et message système.

### Conducteurs, Avis, Messagerie, Favoris & Alertes
- **`GET /api/drivers/[id]`** *(auth optionnelle)* : profil agrégé réel (`DriverTrackRecord`) depuis les offres complétées et avis vérifiés.
- **`POST /api/drivers/[id]/reviews`** *(auth)* : avis vérifié strictement contrôlé par `canLeaveVerifiedReview`.
- **`GET /api/conversations`**, **`POST /api/conversations`** *(auth)* : requêtes groupées sans N+1, inclut `unreadCount`, `booking`, `peer` sanitisé.
- **`GET /api/conversations/[id]/messages`**, **`POST /api/conversations/[id]/messages`** *(auth, participant)* : messages texte et `system_booking` (`systemMeta`, `readAt`).
- **`POST /api/conversations/[id]/read`** *(auth, participant)* : persiste les accusés de lecture.
- **`GET / POST / DELETE /api/favorites`** *(auth)* & **`GET / POST / DELETE /api/corridor-alerts`** *(auth)*.

### Sécurité, Écoles, Routage & Grounding IA
- **`POST / DELETE /api/blocks`** *(auth)* & **`GET / POST / PATCH /api/reports`** *(auth / admin, Zod, `caseRef`, sans fuite `authorId`)*.
- **`GET /api/schools`** & **`POST /api/schools/verify`** (`register` authentifié, zéro confiance auto sur `emailDomain`, échappement `ILIKE`).
- **`POST /api/routes/plan`** (cache borné 500 entrées, OSRM + fallback Google Routes v2 + Haversine).
- **`GET / POST /api/nurturing`** (format `NurturingStep` aligné, sans fuite de ligne `lead` brute).
- **`POST /api/grounding/campus-info`** & **`POST /api/grounding/meeting-spots`** (`GEMINI_MODEL`, anti-injection de prompt et repli déterministe Québec si `GEMINI_API_KEY` est absente).
