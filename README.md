# RideMate Campus

Plateforme gratuite, bilingue (FR/EN) et sans commission de covoiturage entre étudiants d’universités, de cégeps et de centres de formation du Québec.

RideMate Campus permet aux étudiants de planifier leurs corridors `A → B` sur de vrais tracés routiers OpenStreetMap, de publier ou rechercher des trajets vérifiés, d’échanger par messagerie privée sans exposer leurs coordonnées personnelles et d’installer l’application en PWA sur iOS et Android — dans le respect strict de la **Loi 25 du Québec**.

---

## Stack technique

| Couche | Technologies |
|---|---|
| **Framework** | Next.js 15+ (App Router), React 19, TypeScript |
| **Style & Design** | Tailwind CSS v4, tokens sémantiques Clair Crème (`#FAF7F2`) / Sombre (`#121417`), accent **Orange** (`#C2410C` / `#FF7A2F`) |
| **Typographie** | `Fraunces` (titres), `Inter` (corps & UI), `JetBrains Mono` (horaires, distances, identifiants) |
| **Animations** | Motion (`motion/react`) avec support `prefers-reduced-motion` |
| **Cartographie & Routes** | MapLibre GL (`components/ui/map.tsx`), OSRM / OpenStreetMap (`/api/routes`), calibration trafic Grand Montréal |
| **Icônes & Logos** | `lucide-react` (icônes UI) + `@thesvg/react` (`glincker/thesvg` pour Google, Apple, Google Maps, OpenStreetMap, Safari, Chrome, Android) |
| **Base de données** | PostgreSQL (Cloud SQL) + Drizzle ORM (`src/db/schema.ts`, `src/db/index.ts`) |
| **Authentification** | Firebase Auth (Google, Apple, courriel) + compte pilote étudiant pour démo rapide |
| **Tests** | `node:test` via `tsx` (`lib/ridemate-rules.test.ts`), ESLint, TypeScript strict |

---

## Démarrage rapide

### 1. Variables d’environnement

Copiez `.env.example` en `.env.local` et renseignez les clés nécessaires :

```bash
cp .env.example .env.local
```

Variables principales :
- `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` : connexion PostgreSQL / Cloud SQL.
- `NEXT_PUBLIC_FIREBASE_*` & `FIREBASE_ADMIN_*` : configuration Firebase Auth (client et vérification serveur).
- `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` (optionnel) : autocomplétion Google Places et vérification d’établissement.
- `GEMINI_API_KEY` (serveur uniquement, optionnel) : validation d’établissement via Google Grounding (`/api/grounding/school`).

### 2. Installation & serveur de développement

```bash
npm install
npm run dev
```

L’application démarre sur `http://localhost:3000`.

### 3. Commandes essentielles

| Commande | Rôle |
|---|---|
| `npm run dev` | Lance le serveur Next.js en développement sur le port 3000 |
| `npm run build` | Compile l’application Next.js pour la production |
| `npm run start` | Démarre le build compilé |
| `npm run lint` | Vérifie le code avec ESLint |
| `npx tsx --test lib/ridemate-rules.test.ts` | Exécute la suite complète de tests unitaires métier |
| `npx tsc --noEmit` | Vérifie le typage TypeScript complet |

---

## Structure du projet

```text
.
├── app/
│   ├── api/                 # Routes REST Next.js (auth, offers, conversations, routes, schools, etc.)
│   ├── globals.css          # Tokens couleur (Orange + Crème/Sombre) & typographie Fraunces/Inter
│   ├── layout.tsx           # Chargement Google Fonts, métadonnées SEO & PWA
│   ├── manifest.ts          # Manifeste Web App (PWA)
│   └── page.tsx             # Page racine (SSR preload écoles & offres → RideMateApp)
├── components/
│   ├── RideMateApp.tsx      # Orchestrateur principal, navigation, pilule flottante, thèmes & vues
│   ├── FullScreenMenu.tsx   # Menu plein écran éditorial avec aperçu interactif au survol
│   ├── AuthAndOnboardingFlow.tsx  # Page Connexion/Inscription + onboarding adaptatif par rôle
│   ├── AuthPanel.tsx        # Page d’accueil publique + carte interactive intégrée + section mobile
│   ├── OffersBoard.tsx      # Tableau filtrable des offres + carte interactive
│   ├── OfferDetail.tsx      # Page dédiée pleine largeur (carte panoramique + conducteur + véhicule)
│   ├── TripPlannerView.tsx  # Studio cartographique A → B (corridors rapides + suivi temps réel)
│   ├── MapsWorkspace.tsx    # Composants MapLibre, polylignes OSM, pins, suivi live & ErrorBoundary
│   ├── PublishOfferForm.tsx # Assistant guidé 4 étapes de publication de trajet
│   ├── ContactBookingFlow.tsx # Flux dédié de demande de place & premier message
│   ├── SafetyReportFlow.tsx # Flux guidé 3 étapes de signalement & modération
│   ├── MobileAppFlow.tsx    # Parcours dédié d’installation PWA (iOS/Android + QR code)
│   ├── BrandLogos.tsx       # Logos officiels via @thesvg/react
│   └── ui/                  # Primitives UI (map.tsx, slider.tsx)
├── lib/
│   ├── ridemate-rules.ts    # Règles métier pures (validation, sécurité, ETA, onboarding, favoris)
│   ├── ridemate-rules.test.ts # Tests unitaires (node:test)
│   ├── route-client.ts      # Client itinéraires OSRM/OSM + calibration Montréal + suivi temps réel
│   ├── i18n.ts              # Dictionnaire complet FR / EN + formatage dates/heures
│   ├── driver-track-record.ts # Notes vérifiées et historique public des conducteurs
│   └── motion-presets.ts    # Courbes et transitions Motion partagées
├── src/
│   ├── db/
│   │   ├── index.ts         # Pool PostgreSQL résilient (scale-to-zero) + helper withDbRetry
│   │   ├── schema.ts        # Schéma relationnel Drizzle (9 tables + relations)
│   │   └── repository.ts    # Requêtes métier, auto-expiration, seed campus auto-renouvelé
│   └── lib/                 # Firebase client & vérification Bearer token côté serveur
└── docs/
    ├── ARCHITECTURE.md      # Vue d’ensemble technique, flux SSR/Client, routage & résilience
    ├── BACKEND.md           # Documentation complète des API, schéma SQL et sécurité serveur
    └── FRONTEND.md          # Guide du design system, composants, animations et conventions UI
```

---

## Documentation détaillée

Pour poursuivre le développement sur le backend ou le frontend, consultez les guides dédiés dans `/docs` :

1. **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — Architecture globale, cycle de vie des données, authentification hybride, moteur d’itinéraires OSM et stratégies de résilience.
2. **[docs/BACKEND.md](docs/BACKEND.md)** — Référence exhaustive des endpoints `/app/api/*`, schéma PostgreSQL Drizzle, pool Cloud SQL (`withDbRetry`) et règles de sécurité / Loi 25.
3. **[docs/FRONTEND.md](docs/FRONTEND.md)** — Système de design (tokens Orange + Crème/Sombre, Fraunces/Inter), cartographie des écrans et flux dédiés, gestion du défilement et checklist de contribution.
