# Architecture Technique — RideMate CSSDA

Ce document présente l'architecture **Next.js 15 App Router** de RideMate CSSDA et la frontière unique `RideMateApiClient` permettant d'exécuter exactement la même interface en mode **Mock autonome (`localStorage`)**, sur **Cloudflare Workers + Neon**, ou sur un **VPS Linux PostgreSQL**.

---

## 1. Flux de données & Frontière API unique

```text
[Navigateur / PWA]
   │
   ├─ app/layout.tsx (Zero-FOUC Theme Script + Inter/Mono + OG Metadata + AppProviders)
   │    └─ AppShell (Sidebar Attio desktop, Header/Footer SaaS public, Mobile 5-Tab Bar, ⌘K Palette)
   │         └─ Routes App Router (/, /auth, /trajets, /trajets/[id], /planner, /publish, /my-offers, /messages, ...)
   │
   ├─ Store & Hooks réactifs (RideMateStoreProvider + ToastProvider + AnalyticsProvider)
   │    ├─ RideMateApiClient (lib/api/client.ts)
   │    │    ├─ [NEXT_PUBLIC_USE_MOCK_DATA !== 'false'] ──► MockApiClient ──► ridemate_mock_store_v5 (localStorage)
   │    │    └─ [NEXT_PUBLIC_USE_MOCK_DATA === 'false'] ──► HttpApiClient ──► /app/api/* (Cookies HttpOnly + Bearer)
   │    │                                                                      ├─ Drizzle ORM + withDbRetry() ──► PostgreSQL
   │    │                                                                      ├─ Resend HTTP API (OTP & alertes covoiturage)
   │    │                                                                      └─ S3 / Neon Object Storage (uploads)
   │    └─ Neon Realtime WebSocket (lib/realtime-chat.ts) ──► POST /api/realtime/conversations/[id] (requête scellée)
   │
   └─ Cartographie offline-ready
        └─ MapLibre GL + worker local (/maplibre-gl-worker.mjs) + OSRM / polylignes Lanaudière-Sud
```

---

## 2. Séparation en 4 couches

1. **Règles métier pures (`lib/ridemate-rules.ts`)** :
   - Validation stricte CSSDA (`isCssdaEmail` pour `@ele.cssda.ca`, `@cssda.ca`, `@ele.cssda.gouv.qc.ca`, `@cssda.gouv.qc.ca`), validation d'offres 0 \$, machine à états des réservations, annulation précoce/tardive, avis vérifiés, blocages, anti-spam, masquage PII (`sanitizePublicUser`), score de préparation conducteur (`computeDriverReadiness`), géographie Haversine et récurrence DST `America/Toronto`.
2. **Frontière API (`lib/api/` & `lib/mock/`)** :
   - `lib/api/types.ts` et `lib/api/client.ts` exposent `RideMateApiClient` et `ApiError` (incluant `retryAfterSeconds`).
   - `lib/mock/store.ts` maintient le store versionné `ridemate_mock_store_v5` avec récupération de corruption JSON et simulateur de résilience.
   - `lib/api/http-client.ts` dialogue avec `app/api/*` via cookies `HttpOnly` (`credentials: 'same-origin'`) et jeton Bearer signé HMAC-SHA256.
3. **Couche UI (`app/*`, `components/*`, `lib/realtime-chat.ts`, `lib/notifications.ts`)** :
   - Aucun composant client n'importe `pg`, `src/db/*` ni `@google/genai` et n'appelle `fetch('/api/...')` directement.
   - Synchronisation live des messages via `lib/realtime-chat.ts` (dégradation silencieuse si Realtime n'est pas configuré).
4. **Couche serveur (`src/` & `app/api/`)** :
   - Pool PostgreSQL compatible Node et Cloudflare Workers (`src/db/index.ts`), Drizzle ORM (`src/db/schema.ts`), flux d'auth partagés (`src/lib/auth-flows.ts`), courriels Resend (`src/lib/mailer.ts`, `src/lib/notifications.ts`), requêtes scellées Neon Realtime (`src/lib/neon-realtime.ts`) et routage (`src/lib/routing-service.ts`).

---

## 3. Sécurité, Confidentialité (Loi 25) & Résilience

- **Zéro fuite de secret ou de code OTP** : aucune clé serveur transmise aux props client ; `ALLOW_DEV_OTP_PREVIEW=false` en production empêche toute exposition de `previewCode`.
- **Zéro PII publique** : `sanitizePublicUser()` et `resolvePublicAuthorSchoolName()` appliquent les 4 toggles Loi 25 côté serveur.
- **Verrous de concurrence** : transactions `FOR UPDATE` sur réservations, acceptations et promotions de liste d'attente.
- **Portabilité totale** : déploiement identique sur Cloudflare Workers (`vite.config.ts`, `wrangler.jsonc`) ou serveur Linux autonome (`output: 'standalone'`, `bun run build`).
