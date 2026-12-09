# AGENTS.md — Guide d'Ingénierie Multi-Agents (RideMate Campus)

Ce guide est le contrat technique opposable pour tout agent ou développeur intervenant sur **RideMate Campus**.

---

## 1. Architecture Globale

RideMate Campus utilise **Next.js 15 App Router** avec une séparation stricte en 4 couches :

```text
app/                 Routes App Router, layouts, métadonnées SEO/OG, error/not-found, routes API serveur
components/          UI purement découplée du backend (layout/, providers/, booking/, ui/, vues métier)
lib/
  ├── api/           Contrat unique RideMateApiClient + sélecteur Mock/HTTP + HttpApiClient
  ├── mock/          Store relationnel persistant v3 (localStorage) + seed Québec bilingue + chaos sim
  ├── design/        Tokens typés alignés sur app/globals.css (Section 0)
  ├── i18n/          Dictionnaires FR/EN modulaires + formateurs America/Toronto
  ├── analytics/     Journal d'événements produit & observabilité frontend
  ├── ridemate-rules.ts   Règles métier pures 100 % testées (offres, réservations, SAAQ, sécurité, Loi 25)
  └── route-client.ts     Planification d'itinéraires & télémétrie suivi live
src/                 Couche serveur PostgreSQL/Drizzle & Firebase Admin (utilisée uniquement en mode HTTP)
docs/                ARCHITECTURE.md, FRONTEND.md, BACKEND.md, PRODUCT.md, UX-SYSTEM.md, DATA-MODEL.md, TEST-PLAN.md, GIT-WORKFLOW.md
tests/               Tests unitaires, intégration contrat API et résilience
```

### Frontière API Unique (`RideMateApiClient`)
- **Règle absolue** : aucun composant React ni page client n'appelle `fetch('/api/...')`, `firebase/auth`, `src/db/*` ou `@google/genai` directement.
- Tout passe par `getApiClient()` (`lib/api/client.ts`) ou les hooks de `RideMateStoreProvider`.
- Changer `NEXT_PUBLIC_USE_MOCK_DATA=false` bascule l'application entière sur `HttpApiClient` sans modifier un seul composant UI.

---

## 2. Routes Next.js App Router

| Route | Objectif principal |
|---|---|
| `/` | Découverte éditoriale + recherche rapide corridor A → B |
| `/offers` | Recherche & filtres synchronisés dans l'URL (`?from=&to=&date=&campus=&slot=&seats=&prefs=&sort=`) + carte |
| `/offers/[id]` | Fiche complète d'un trajet (partageable, `.ics`, estimation essence SAAQ, aide IA, CTA sticky mobile) |
| `/offers/[id]/contact` | Demande structurée de place (nombre de places + point de rencontre + message) |
| `/planner` | Studio cartographique A → B (`?origin=&destination=&oLat=&oLng=&dLat=&dLng=&autostart=1`) + suivi live |
| `/publish` | Assistant guidé de publication (`?edit=<id>` ou `?duplicate=<id>`, brouillon auto, récurrence & aller-retour) |
| `/my-offers` | Centre de contrôle conducteur (demandes en attente, stepper `- / +`, statistiques, Republier) |
| `/favorites` | Trajets sauvegardés (Undo toast au retrait, nettoyage des expirés) |
| `/messages` | Messagerie contextuelle (`?c=<conversationId>`) avec `BookingStatusCard` et messages système |
| `/drivers/[id]` | Profil public conducteur & avis vérifiés liés aux trajets complétés |
| `/profile` | Profil, véhicule/préférences, confidentialité & export JSON Loi 25, modération admin |
| `/auth` | Connexion / Inscription (`?mode=signin|signup&next=...`) |
| `/onboarding` | Parcours adaptatif avec sauvegarde brouillon et persistance immédiate |
| `/report` | Signalement sécurité contextualisé + ressources 911/811/Sécurité Campus |
| `/install` | Installation PWA iOS/Android + QR code ISO-18004 scannable |
| `/legal` | Conditions d'utilisation & Politique de confidentialité Loi 25 FR/EN (`?tab=terms|privacy`) |

---

## 3. Conventions de Code & Standards UX / Visual Design

1. **Tokens uniques (`app/globals.css` & `lib/design/tokens.ts`)** :
   - Zéro couleur hex en dur dans les composants (exception unique : couches canvas MapLibre lisant les tokens depuis `lib/design/tokens.ts`).
   - Utiliser `bg-danger text-danger-fg` (jamais `text-white bg-danger`) pour garantir ≥ 4,5:1 en mode sombre.
   - Respecter la grille `8px` (`4, 8, 16, 24, 32, 48, 64, 96`), max 2 rayons (`--radius-control`, `--radius-container`), max 1 ombre (`--shadow-elevated`), zéro carte imbriquée dans une carte.
2. **Charte Visual Design (1–15) & Système UX Opérationnel (51 règles)** :
   - Se référer à [docs/UX-SYSTEM.md](docs/UX-SYSTEM.md) pour la liste exhaustive (Nielsen + WCAG POUR, 10 états async, 14 états composants, 5 types d'états vides, formule d'erreur 4 temps, règle de confirmation 4 critères, microcopy inclusif, résolution des conflits en 9 niveaux).
3. **i18n strict (`lib/i18n/`)** :
   - Zéro ternaire `locale === 'fr'` dans JSX. Toute chaîne FR/EN vit dans `lib/i18n/fr.ts` et `lib/i18n/en.ts` avec typage strict `Translations`.
   - Formatage dates/horaires ancré sur `America/Toronto`.
4. **Règles métier pures (`lib/ridemate-rules.ts`)** :
   - Toute logique déterministe (validation d'offre, machine à états réservation, annulation précoce/tardive, avis vérifié, estimation essence SAAQ, Haversine, sécurité) est pure et accompagnée de tests unitaires.
5. **Confidentialité & Sécurité** :
   - Jamais de clé serveur (`GOOGLE_MAPS_API_KEY`, `GEMINI_API_KEY`, credentials SQL) transmise aux props client (`app/page.tsx`).
   - Jamais de PII (courriel, UID) dans les objets publics (`PublicAuthor` via `sanitizePublicUser`).

---

## 4. Registre des Pièges Historiques Résolus (À Ne Pas Réintroduire)

| Piège historique | Correction pérenne |
|---|---|
| `RideMateApp.tsx` God Component (2 449 lignes, 45 `useState`, pas d'URL) | Supprimé — remplacé par Next.js App Router + `AppShell` + Providers segmentés |
| Persistance dark mode écrasée par `queueMicrotask` | Script inline bloquant zéro-FOUC dans `app/layout.tsx` + `ThemeLocaleProvider` |
| Scroll hijacking global non-passif (`wheel` à 55 % + `getComputedStyle`) | Supprimé — défilement natif 120Hz restauré |
| `action: 'verify'` envoyé par le front alors que l'API attend `'confirm'` | Standardisé sur `'confirm'` côté client & compatibilité `'verify' \| 'confirm'` côté mock/backend |
| Worker MapLibre chargé depuis `https://unpkg.com/...` | Auto-hébergé dans `public/maplibre-gl-worker.mjs` |
| Faux QR code FNV-1a non scannable (`MobileQrMatrix`) | Remplacé par `qrcode` (matrice ISO-18004 réelle) |
| `@tailwindcss/typography` non chargé (`prose` cassé) | `@plugin "@tailwindcss/typography";` ajouté dans `app/globals.css` |
| `TripPlannerView` écrasant le corridor URL avec Longueuil→UdeM | Coordonnées résolues dynamiquement depuis les query params / spots |
| `components.json` avec `"rsc": false` | Passé à `"rsc": true` + `'use client'` explicite sur primitives interactives |
| Transitions `duration-700` & animations continues décoratives | Plafonné à `120–300ms`, zéro animation de chargement, zéro boucle décorative |
| Avis conducteurs fabriqués par collision de prénom (`driver-track-record.ts`) | Remplacé par avis vérifiés liés aux trajets complétés dans le store |

---

## 5. Definition of Done & Checklist PR

Avant de clore toute PR / étape :

- [ ] `npm run typecheck` passe (0 erreur)
- [ ] `npm run lint` passe (0 erreur)
- [ ] `npm test` passe (unitaires + intégration + résilience)
- [ ] `npm run build` passe sans aucune variable d'environnement backend
- [ ] **10-Point Visual Finish Pass** vérifié (1 accent, ≤ 5 tailles, 1 CTA primaire/vue, grille 8px, 0 carte imbriquée, états complets, focus clavier ≥ 2px, `375px` & zoom `200 %`)
- [ ] **15 UX Quality Gates** vérifiés (clavier, lecteur d'écran, clair & sombre, FR & EN, mode hors ligne / erreur simulés)
- [ ] Aucun secret / PII exposé côté client
- [ ] `HANDOFF.md` et `docs/` mis à jour si nécessaire

---

## 6. Workflow Git Multi-Développeurs (`dev/frontend`, `dev/reda` → `dev/shared` → `main`)

Pour toute synchronisation ou publication de code entre Kael et Reda, suivre impérativement [docs/GIT-WORKFLOW.md](docs/GIT-WORKFLOW.md) :

- **Branches** : `dev/frontend` (Kael) et `dev/reda` (Reda) → branche commune **`dev/shared`** → **`main`** (via PR validée uniquement). Ne jamais créer de branche nommée `dev` (`refs/heads/dev` collision).
- **Sécurité** : ne jamais pousser directement sur `main`, sur la branche personnelle de l'autre développeur, ni forcer (`--force`) sur `dev/shared`.
- **Hygiène Next.js** : exécuter `git checkout -- next-env.d.ts tsconfig.json` avant commit et après `bun run dev`.
- **Validation préalable** : exécuter `bun run typecheck`, `bun run lint`, `bun test` et `bun run build` avant tout push vers `dev/shared`.

---

## 7. Cult UI (`@cult-ui` Registry)

- Les composants Cult UI sont des éléments du registre `shadcn/ui` configuré dans `components.json` (`@cult-ui`). Toujours les installer via `npx.cmd shadcn@latest add @cult-ui/<name>` (ne jamais les recréer à la main).
- Index et documentation à jour : `https://www.cult-ui.com/llms.txt` et `https://www.cult-ui.com/docs/components/<name>.md`.
- Le code source installé vit dans `components/ui/` et reste stylé exclusivement avec les tokens sémantiques Section 0 (`bg-bg`, `bg-surface`, `text-ink`, `border-border`, `bg-brand`) en respectant `prefers-reduced-motion` et des transitions ≤ 300 ms.

