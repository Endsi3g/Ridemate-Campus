# HANDOFF.md — État du Projet, Journal des Décisions & Guide de Reconnexion Backend

**Branche active :** `dev/frontend`  
**Base Git synchronisée :** `origin/main` (`65628f4`)  
**Mode par défaut :** Frontend 100 % autonome en Mock Data (`NEXT_PUBLIC_USE_MOCK_DATA !== 'false'`)

---

## 1. Décisions d'Architecture Verrouillées (Interview `/grill-me` + Plan Directeur)

1. **Frontière API unique (`RideMateApiClient`)** : `MockApiClient` (store versionné `ridemate_mock_store_v3` sur `localStorage`) et `HttpApiClient` (Next.js `/api/*` + Firebase Auth) partagent exactement les mêmes types, codes d'erreur et règles métier.
2. **Migration Next.js App Router** : suppression du monolithe `components/RideMateApp.tsx` (2 449 lignes) et des 4 modales mortes (`OnboardingModal`, `SidebarDrawer`, `PWAInstallModal`, `ReportModal`) au profit de 16 routes dédiées, d'un `AppShell` persistant et de Providers légers.
3. **Identité éditoriale sublimée** : conservation de la palette Crème (`#FAF7F2`) / Sombre (`#121417`) + Accent Orange unique (`#C2410C` / `#FF7A2F`) + `Fraunces` / `Inter` / `JetBrains Mono`, avec application stricte de la Section 0 Project Tokens, des 15 règles Visual Design et du Système UX Opérationnel en 51 règles (Nielsen + WCAG POUR).
4. **Cycle complet de réservation de place** : machine à états stricte (`pending → accepted / declined / cancelled → completed → reviewed`), distinction annulation précoce (> 2h) vs tardive (≤ 2h), décrémentation/restitution atomique des places, messages système dans le chat et avis vérifiés post-trajet.
5. **Expérience Produit 20x / 50x complète** : filtres synchronisés dans l'URL, swap A↔B, publication récurrente & aller-retour avec brouillon auto, centre de contrôle conducteur `/my-offers`, cartographie offline-ready (worker MapLibre local, clustering hubs, suivi live `rAF`, matching Haversine), estimation transparente d'essence SAAQ (non lucrative, zéro paiement intégré), export JSON Loi 25, QR code ISO-18004 scannable, simulateur de résilience et couche analytics frontend.

---

## 2. Suivi d'Avancement par Étape

| # | Étape | Statut | Notes |
|---|---|---|---|
| 1 | Gouvernance (`GEMINI.md`, `AGENTS.md`, `HANDOFF.md`, `docs/*`) & Config (`package.json`, `qrcode`, worker MapLibre local) | Terminé | Docs créées/synchronisées, paquets morts & 4 modales supprimés |
| 2 | Section 0 Tokens, `lib/i18n/*` modulaire & règles métier pures (réservation + SAAQ) | Terminé | `globals.css`, `tokens.ts`, `i18n/{types,fr,en,index}.ts`, `ridemate-rules.ts` |
| 3 | `RideMateApiClient` (`MockApiClient` v3 + `HttpApiClient`) & seed Québec bilingue | Terminé | 24 campus, 18 offres, 4 personas, polylignes offline, chaos sim |
| 4 | Providers (`ThemeLocale`, `Toast`, `Analytics`, `RideMateStore`) & primitives `components/ui/*` | Terminé | Zéro-FOUC, Undo toast, 14 états, Base UI Tooltip/Dialog, vrai QR |
| 5 | `AppShell`, `DemoPersonaBar`, `FullScreenMenu` & suppression du monolithe | Terminé | `RideMateApp.tsx` supprimé, fin du scroll hijacking, nav tablette/mobile safe-area |
| 6 | Routes Découverte (`/`, `/offers`, `/offers/[id]`) | Terminé | Filtres URL, swap A↔B, SAAQ, `.ics`, partage, 1 sticky bar mobile |
| 7 | Publication & Centre Conducteur (`/publish`, `/my-offers`, `/favorites`) | Terminé | Brouillon auto, récurrence/aller-retour, stepper `- / +`, Republier, Undo |
| 8 | Cycle Réservation & Messagerie Contextuelle (`/offers/[id]/contact`, `/messages`) | Terminé | `BookingStatusCard`, messages système, annulation précoce/tardive, réponses rapides |
| 9 | Cartographie 10x, Profil, Sécurité, Modération & PWA (`/planner`, `/drivers/[id]`, `/profile`, `/auth`, `/onboarding`, `/report`, `/install`, `/legal`) | Terminé | Clusters hub, `rAF`, avis vérifiés, véhicule + export Loi 25, Admin, QR scannable |
| 10 | Tests (`typecheck`, `lint`, `test`, `build`), Audit Statique & Finish Pass | Terminé (QA Chrome en attente) | `typecheck` 0 err, `lint` 0 err, `17/17` tests pass, `next build` 17/17 pages OK, audit statique 100 % conforme ; QA Chrome live prête dès activation `chrome://inspect/#remote-debugging` |

---

## 3. Guide de Reconnexion Backend (`NEXT_PUBLIC_USE_MOCK_DATA=false`)

Lorsque le backend sera prêt à être reconnecté :

### Étape A — Variable d'environnement
Dans `.env.local` (ou l'environnement de déploiement) :
```env
NEXT_PUBLIC_USE_MOCK_DATA=false
SQL_HOST=...
SQL_USER=...
SQL_PASSWORD=...
SQL_DB_NAME=...
SESSION_SIGNING_SECRET=...
NEXT_PUBLIC_FIREBASE_API_KEY=...
# Optionnel :
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=...
GEMINI_API_KEY=...
```
> **Note sécurité :** `app/page.tsx` ne lit plus jamais `GOOGLE_MAPS_API_KEY` (serveur). Seule `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` peut être exposée au client si l'autocomplétion Google Places est activée.

### Étape B — Évolutions Schéma PostgreSQL / Drizzle (`src/db/schema.ts`)
Voir [docs/DATA-MODEL.md](docs/DATA-MODEL.md) pour le détail exact des colonnes :
1. **Nouvelle table `bookings`** (`id`, `offer_id`, `conversation_id`, `passenger_id`, `driver_id`, `seats_requested`, `meeting_spot_id`, `meeting_spot_label`, `note`, `status`, `cancellation_kind`, `created_at`, `updated_at`) avec contrainte anti-double réservation active `(offer_id, passenger_id)` et transaction SQL atomique sur `offers.seats`.
2. **Nouvelle table `driver_reviews`** (`id`, `booking_id` unique par participant, `driver_id`, `reviewer_id`, `rating`, `comment`, `corridor`, `created_at`).
3. **Colonnes ajoutées à `users`** : `vehicle_model`, `vehicle_color`, `default_seats`, `preferred_amenities`, `bio`.
4. **Colonnes ajoutées à `offers`** : `recurrence_days`, `return_offer_id`, `series_id`, `completed_at`.
5. **Colonnes ajoutées à `messages`** : `message_type` (`text | system_booking`), `system_meta` (JSONB), `read_at`.

### Étape C — Routes API Serveur à Créer ou Corriger (`app/api/*`)
1. **Corriger `app/api/auth/school-verify/route.ts`** : accepter `action === 'confirm' || action === 'verify'`, remplacer `Math.random()` par `crypto.randomInt`, ne plus retourner `previewCode` en production.
2. **Ajouter `app/api/bookings/route.ts` & `app/api/bookings/[id]/route.ts`** : `GET`, `POST`, `PATCH` (`accept | decline | cancel | complete`) en réutilisant `validateBookingRequest` et `applyBookingTransition` de `lib/ridemate-rules.ts` dans une transaction SQL avec `SELECT ... FOR UPDATE`.
3. **Ajouter `app/api/drivers/[id]/route.ts` & `app/api/drivers/[id]/reviews/route.ts`** : profil agrégé réel et avis vérifiés (`canLeaveVerifiedReview`).
4. **Enrichir `PATCH /api/auth/me` & `GET /api/auth/me/export`** : persister véhicule/bio/préférences/avatar et exposer l'export JSON Loi 25.
5. **Enrichir `PATCH /api/offers/[id]`** : supporter l'ajustement atomique de places (`seats`) et renvoyer l'objet `RideOffer` normalisé complet (`ridePreferences: string[]`, `author`).

---

## 4. Commandes Rapides

```bash
npm run dev          # Démarre en mode Mock autonome sur http://localhost:3000
npm run typecheck    # TypeScript strict (tsc --noEmit)
npm run lint         # ESLint flat config
npm test             # Tests unitaires + intégration + résilience (bun test)
npm run build        # Build production Next.js App Router (sans backend)
```
