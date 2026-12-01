# RideMate Campus

Plateforme gratuite, bilingue (**FR / EN**) et sans commission de covoiturage entre étudiants d'universités, de cégeps et de centres de formation du Québec.

RideMate Campus permet aux étudiants de découvrir et filtrer des trajets par campus ou station STM/REM, de planifier leurs corridors `A → B` sur carte MapLibre/OpenStreetMap, de publier des départs ponctuels, récurrents ou aller-retour, de gérer le cycle complet de réservation de place dans la messagerie privée, d'estimer le partage d'essence dans le cadre non lucratif **SAAQ** et d'exercer leurs droits **Loi 25 du Québec** (export JSON et effacement).

---

## Démarrage rapide (Mode Frontend Mock Autonome)

Sur la branche `dev/frontend`, l'application fonctionne **100 % hors backend par défaut** (`NEXT_PUBLIC_USE_MOCK_DATA !== 'false'`) avec un store relationnel persistant (`ridemate_mock_store_v3` sur `localStorage`) — **zéro PostgreSQL, zéro Firebase, zéro clé Google Maps et zéro clé Gemini requis** :

```bash
bun install      # installe les dépendances et copie public/maplibre-gl-worker.mjs
bun run dev      # démarre sur http://localhost:3000
```

### Barre « Mode Démo » intégrée
En haut de l'application (uniquement en mode Mock) :
- **5 personas instantanés** : **Alex** (Passager & Conducteur · UdeM), **Camille** (Conductrice vérifiée · UdeM), **Nadia** (Passagère · Concordia), **Admin** (Modération), et **Visiteur** (non connecté).
- **Simulateur de résilience** : latence réseau (`0 / 300 / 1200 ms`), injection d'erreur sur la prochaine action, mode hors ligne simulé et journal d'événements en direct.
- **Réinitialisation en 1 clic** du jeu de données québécois (24 campus, 18 trajets, réservations actives/complétées, conversations, avis vérifiés et signalements).

Pour reconnecter le backend réel, définissez `NEXT_PUBLIC_USE_MOCK_DATA=false` dans `.env.local` (voir [HANDOFF.md](HANDOFF.md)).

---

## Fonctionnalités clés

- **Découverte & recherche URL-synced (`/`, `/offers`)** : filtres synchronisés dans l'URL (`?from=&to=&date=&campus=&slot=&seats=&prefs=&sort=`), swap `A ↔ B`, pilules campus québécois, carte interactive groupée par pôle (`CampusOffersMap`), alertes corridor et estimation indicative d'essence SAAQ.
- **Fiche trajet partageable (`/offers/[id]`)** : carte panoramique avec suivi live fluide `requestAnimationFrame`, calcul transparent du partage d'essence non lucratif, partage d'URL, export calendrier `.ics`, aide contextuelle (points de rencontre sûrs & règles SAAQ) en Markdown typographié et barre d'action sticky mobile unique.
- **Cycle complet de réservation (`/offers/[id]/contact` → `/messages`)** : demande structurée (places + point de rencontre public ou personnalisé), carte interactive `BookingStatusCard` (*Accepter / Refuser / Annuler / Marquer terminé*), décrémentation/restitution atomique des places, passage auto en *Complet*, distinction annulation précoce (> 2 h) vs tardive (≤ 2 h), messages système horodatés et puces de réponse rapide.
- **Publication assistée & Centre conducteur (`/publish`, `/my-offers`)** : wizard 4 étapes en 1 colonne avec brouillon auto-sauvegardé (`localStorage`), aller-retour lié, récurrence hebdomadaire (`Lun–Ven`), onglets *À venir / Demandes en attente / Passés*, stepper `- / +` direct sur les places et *Republier en 1 clic*.
- **Cartographie offline-ready (`/planner`)** : worker MapLibre auto-hébergé (`/maplibre-gl-worker.mjs`), polylignes réalistes pré-calculées + alternatives synchronisées avec la fiche résumé, matching géographique Haversine et `cooperativeGestures`.
- **Confiance, Profil, Loi 25 & PWA (`/drivers/[id]`, `/profile`, `/report`, `/install`, `/legal`)** : avis vérifiés strictement liés aux trajets complétés, édition véhicule/bio persistée, export JSON Loi 25, suppression de compte, file de modération Admin, ressources urgence 911/811, vrai code QR ISO-18004 scannable et parité légale FR/EN complète.

---

## Architecture & Routes Next.js App Router

```text
app/
├── layout.tsx               # Script zéro-FOUC thème/langue, polices, AppProviders + AppShell
├── page.tsx                 # Accueil éditorial + recherche rapide A → B
├── offers/                  # /offers, /offers/[id], /offers/[id]/contact
├── planner/                 # Studio cartographique A → B + suivi live
├── publish/                 # Assistant publication (?edit= / ?duplicate=)
├── my-offers/               # Centre de contrôle conducteur
├── favorites/               # Favoris avec Undo toast & nettoyage expirés
├── messages/                # Messagerie contextuelle (?c=<id>) + BookingStatusCard
├── drivers/[id]/            # Profil public conducteur & avis vérifiés
├── profile/                 # Identité, véhicule, Loi 25 (export/effacement) & Admin
├── auth/ & onboarding/      # Connexion/inscription & onboarding adaptatif
├── report/                  # Signalement sécurité + 911/811
├── install/ & legal/        # Guide PWA + QR code ISO-18004 & Conditions/Loi 25
└── api/                     # 22 Route Handlers SaaS complets (health, auth, Loi 25 export, offers, bookings, drivers, reviews, messages, alerts, grounding)

components/
├── layout/                  # AppShell, DemoPersonaBar
├── providers/               # ThemeLocale, Toast (Undo), Analytics, RideMateStore, AppProviders
├── booking/                 # BookingStatusCard
├── ui/                      # Primitives 14 états (Button, Slider, ConfirmDialog, EmptyState, ErrorBanner, Skeleton, Badge, ProgressSteps, Map)
└── *.tsx                    # Vues métier découplées du backend

lib/
├── api/                     # Contrat unique RideMateApiClient + sélecteur Mock/HTTP + HttpApiClient
├── mock/                    # Store versionné v3 (localStorage) + seed Québec bilingue + chaos sim
├── design/tokens.ts         # Tokens Section 0 alignés sur app/globals.css
├── i18n/                    # Dictionnaires FR/EN modulaires + formateurs America/Toronto
├── analytics/events.ts      # Journal d'événements produit
├── ridemate-rules.ts        # Règles métier pures (offres, réservations, SAAQ, Haversine, .ics, sécurité)
└── route-client.ts          # Planification d'itinéraires, cache offline & télémétrie live

tests/
└── integration/             # Tests contrat RideMateApiClient & résilience
```

---

## Stack technique

| Couche | Technologies |
|---|---|
| **Framework** | Next.js 15+ (App Router), React 19, TypeScript strict |
| **Style & Design** | Tailwind CSS v4 (`@plugin "@tailwindcss/typography"`), tokens Section 0 Crème (`#FAF7F2`) / Sombre (`#121417`), accent unique Orange (`#C2410C` / `#FF7A2F`) |
| **Typographie** | `Inter` (UI/corps), `Fraunces` (titres `h1`–`h3`), `JetBrains Mono` (`tabular-nums`) |
| **Primitives UI & A11y** | `@base-ui/react`, `components/ui/*`, focus traps, WCAG POUR (clavier, `375px`, zoom `200 %`) |
| **Animations** | Motion (`motion/react`), durées `120–300ms`, `prefers-reduced-motion` |
| **Cartographie & Routes** | MapLibre GL (worker local `/maplibre-gl-worker.mjs`), polylignes locales + OSRM |
| **Icônes, Logos & QR** | `lucide-react` (UI), `@thesvg/react` (logos tiers), `qrcode` (QR ISO-18004 scannable) |
| **Couche Données** | Frontière unique `RideMateApiClient` : `MockApiClient` (`ridemate_mock_store_v3`) ↔ `HttpApiClient` (PostgreSQL/Drizzle + Firebase Auth) |

---

## Commandes de vérification

```bash
bun run dev          # Serveur local http://localhost:3000 (mode Mock autonome)
bun run typecheck    # TypeScript strict (tsc --noEmit)
bun run lint         # ESLint flat config
bun test             # Tests unitaires, sécurité, parité i18n & contrats Mock/HTTP (28 tests)
bun run build        # Build de production Next.js App Router (sans backend)
bun run verify       # Pipeline complet CI (typecheck + lint + test + build)
```

---

## Documentation détaillée

- **[GEMINI.md](GEMINI.md)** — Instructions opérationnelles Antigravity/Gemini & 10-Point Visual Finish Pass
- **[AGENTS.md](AGENTS.md)** — Guide d'ingénierie multi-agents, pièges résolus et Definition of Done
- **[HANDOFF.md](HANDOFF.md)** — Journal des décisions, état d'avancement et guide pas-à-pas de reconnexion Backend
- **[docs/UX-SYSTEM.md](docs/UX-SYSTEM.md)** — Section 0 Tokens, 15 règles Visual Design et 51 règles UX (Nielsen + WCAG POUR)
- **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** · **[docs/PRODUCT.md](docs/PRODUCT.md)** · **[docs/DATA-MODEL.md](docs/DATA-MODEL.md)** · **[docs/TEST-PLAN.md](docs/TEST-PLAN.md)**
- **[docs/FRONTEND.md](docs/FRONTEND.md)** · **[docs/BACKEND.md](docs/BACKEND.md)**
