# Architecture Technique — RideMate Campus

Ce document présente l'architecture **Next.js 15 App Router** de RideMate Campus et la frontière `RideMateApiClient` permettant de basculer sans réécriture entre le mode **Mock autonome (`localStorage`)** et le **Backend réel (PostgreSQL + Firebase + OSRM + Gemini)**.

---

## 1. Flux de données & Frontière API unique

```text
[Navigateur / PWA]
   │
   ├─ app/layout.tsx (Zero-FOUC Theme Script + Fonts + AppProviders)
   │    └─ AppShell (Sticky Header, Tablet/Mobile Safe-Area Nav, FullScreenMenu, DemoPersonaBar)
   │         └─ Routes App Router (/offers, /offers/[id], /planner, /publish, /my-offers, /messages, ...)
   │
   ├─ Store & Hooks réactifs (RideMateStoreProvider + ToastProvider + AnalyticsProvider)
   │    └─ RideMateApiClient (lib/api/client.ts)
   │         ├─ [NEXT_PUBLIC_USE_MOCK_DATA !== 'false'] ──► MockApiClient ──► ridemate_mock_store_v3 (localStorage)
   │         └─ [NEXT_PUBLIC_USE_MOCK_DATA === 'false'] ──► HttpApiClient ──► /app/api/* + Firebase Auth
   │                                                                             └─ Drizzle ORM + withDbRetry() ──► PostgreSQL
   │
   └─ Cartographie offline-ready
        └─ MapLibre GL + worker local (/maplibre-gl-worker.mjs) + polylignes pré-calculées / OSRM
```

---

## 2. Séparation des responsabilités

1. **Règles métier pures (`lib/ridemate-rules.ts`)** :
   - Validation d'offres, machine à états des réservations (`validateBookingRequest`, `applyBookingTransition`, `classifyCancellationTiming`), éligibilité d'avis vérifié (`canLeaveVerifiedReview`), estimation transparente d'essence SAAQ (`estimateFuelShareCad`), blocages, anti-spam, masquage PII (`sanitizePublicUser`), géographie Haversine et calibration Montréal.
   - Partagées à l'identique entre `MockApiClient`, les composants et les routes API serveur.
2. **Frontière API (`lib/api/` & `lib/mock/`)** :
   - `lib/api/types.ts` et `lib/api/client.ts` exposent l'interface unique `RideMateApiClient`.
   - `lib/mock/store.ts` maintient un store relationnel versionné (`v3`), sûr côté SSR, avec récupération de corruption JSON, auto-renouvellement des offres pilotes et simulateur de latence / erreur / hors ligne.
   - `lib/api/http-client.ts` appelle `/app/api/*` avec rafraîchissement Firebase `onIdTokenChanged`.
3. **Couche UI (`app/*`, `components/*`)** :
   - 16 routes dédiées App Router avec URLs partageables, filtres synchronisés dans les query params et métadonnées SEO/OG.
   - Aucun composant UI ne dépend de PostgreSQL, Firebase, Google Maps JS ni Gemini.
4. **Couche serveur (`src/` & `app/api/`)** :
   - Pool PostgreSQL Cloud SQL résilient (`withDbRetry()`), Drizzle ORM et vérification Bearer token (`src/lib/auth-server.ts`).

---

## 3. Sécurité, Confidentialité (Loi 25) & Résilience

- **Zéro fuite de clé serveur** : `app/page.tsx` ne transmet jamais `GOOGLE_MAPS_API_KEY` ni `GEMINI_API_KEY` aux composants client.
- **Zéro PII publique** : `sanitizePublicUser()` filtre systématiquement courriel, UID et champs sensibles.
- **Droit à la portabilité & à l'effacement (Loi 25)** : export JSON complet en 1 clic et suppression/anonymisation du compte (avec annulation des réservations actives et restitution des places).
- **Cartographie résiliente** : worker MapLibre auto-hébergé dans `public/maplibre-gl-worker.mjs`, `MapErrorBoundary` + gestion `map.on('error')` et fallback liste clair en mode hors ligne.
