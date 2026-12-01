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

### Étape B — Schéma PostgreSQL / Drizzle & Routes API (100 % Prêts)
Toutes les évolutions schéma et routes API sont désormais **implémentées et alignées** entre `HttpApiClient`, `src/db/schema.ts` et les 22 routes `app/api/**` :
1. **Schéma (`src/db/schema.ts`)** : tables `bookings`, `driver_reviews`, `corridor_alerts`, colonnes véhicule/bio/avatar/OTP haché/`token_version`, récurrence/aller-retour/`completed_at`, `message_type`/`system_meta`/`read_at`, `timestamptz` et index de production. Exécuter `bun run db:push` ou `bun run db:migrate`.
2. **Sécurité SaaS (`middleware.ts`, `next.config.ts`, `src/lib/*`)** : rate limiting glissant par palier, headers de sécurité + CSP, `x-request-id`, logger JSON avec masquage PII, validation Zod sur les routes, cookies `HttpOnly` (`rm_session`), `GET /api/health`, `GET /api/auth/me/export`, `POST /api/auth/logout`, CI `.github/workflows/ci.yml`.
3. **SEO & Résilience Frontend** : `app/global-error.tsx`, `app/robots.ts`, `app/sitemap.ts`, guards `sessionReady`, repli offline MapLibre corrigé, messages système localisés FR/EN, confirmations destructives complètes.

### Étape C — Checklist Avant Déploiement Production (`NEXT_PUBLIC_USE_MOCK_DATA=false`)
1. Générer `SESSION_SIGNING_SECRET` (`openssl rand -hex 32`), configurer `DATABASE_URL` (TLS activé), `ADMIN_EMAILS`, `ALLOW_PILOT_LOGIN=false`, `NEXT_PUBLIC_APP_URL` et `RESEND_API_KEY`.
2. Appliquer le schéma PostgreSQL via `bun run db:push` (ou `bun run db:generate && bun run db:migrate`).
3. Vérifier `GET /api/health` (`status: "ok"`, `database: "connected"`).

---

## 4. Commandes Rapides

```bash
npm run dev          # Démarre en mode Mock autonome sur http://localhost:3000
npm run typecheck    # TypeScript strict (tsc --noEmit)
npm run lint         # ESLint flat config
npm test             # Tests unitaires + intégration + résilience (bun test)
npm run build        # Build production Next.js App Router (sans backend)
```
