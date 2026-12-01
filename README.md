# RideMate CSSDA

Plateforme **100 % gratuite**, bilingue (**FR / EN**) et sans aucun échange d'argent pour le covoiturage réservé exclusivement aux élèves (`@ele.cssda.gouv.qc.ca`) et au personnel (`@cssda.gouv.qc.ca`) du **Centre de services scolaire des Affluents (CSSDA)** — Repentigny, Terrebonne, Mascouche et L'Assomption.

RideMate CSSDA couvre les **20 établissements du CSSDA** (CFP des Riverains, CFP des Moulins Terrebonne & Mascouche, SAE des Affluents, Centres FGA L'Avenir & La Croisée, et les 14 écoles secondaires dont Félix-Leclerc, Jean-Baptiste-Meilleur, Armand-Corbeil, des Rives, Le Prélude, etc.) avec une interface inspirée de **Linear, Vercel, Uber et Waze** construite sur **shadcn/ui (`base-nova`)**.

---

## Démarrage rapide (Mode Frontend Mock Autonome)

Sur la branche `dev/frontend`, l'application fonctionne **100 % hors backend par défaut** (`NEXT_PUBLIC_USE_MOCK_DATA !== 'false'`) avec un store relationnel persistant (`ridemate_mock_store_v5` sur `localStorage`) — **zéro PostgreSQL, zéro Firebase, zéro clé Google Maps et zéro clé Gemini requis** :

```bash
bun install      # installe les dépendances et copie public/maplibre-gl-worker.mjs
bun run dev      # démarre sur http://localhost:3000
```

### Accès strict CSSDA & Inscription via Microsoft Teams
- **Accès verrouillé** : toute route hors `/auth` et `/legal` redirige automatiquement un visiteur non connecté vers `/auth`.
- **Domaine obligatoire** : seules les adresses `@ele.cssda.gouv.qc.ca` et `@cssda.gouv.qc.ca` sont acceptées côté client et serveur (`403 cssda_domain_required` sinon). Zéro bouton Apple ou Google.
- **Inscription via Microsoft Teams** : l'onglet *S'inscrire (Teams)* guide les nouveaux membres vers le canal officiel Microsoft Teams du CSSDA (`NEXT_PUBLIC_CSSDA_TEAMS_SIGNUP_URL`, par défaut `https://teams.microsoft.com`).

### Barre « Mode Démo » intégrée
En haut de l'application (uniquement en mode Mock) :
- **5 personas CSSDA instantanés** : **Alex** (CFP des Riverains), **Camille** (CFP des Moulins — Terrebonne, départ imminent `#19`), **Nadia** (É.S. Félix-Leclerc), **Admin** (`admin@cssda.gouv.qc.ca`), et **Visiteur** (non connecté — teste la barrière `/auth`).
- **Simulateur de résilience** : latence réseau (`0 / 300 / 1200 ms`), injection d'erreur sur la prochaine action, mode hors ligne simulé et réinitialisation en 1 clic.

Pour reconnecter le backend réel, définissez `NEXT_PUBLIC_USE_MOCK_DATA=false` dans `.env.local` (voir [HANDOFF.md](HANDOFF.md)).

---

## Fonctionnalités clés (0 \$ · Passager + Conducteur bout en bout)

- **Navigation Linear × Vercel (`/`, `⌘K` Command Palette)** : barre latérale pliable (`Sidebar` shadcn `variant="inset"`), fil d'Ariane dynamique, palette de commandes `⌘K` / `Ctrl+K` cherchant les 20 établissements CSSDA et les actions rapides, et barre mobile 5 onglets inspirée d'Uber.
- **Accueil Uber « Où allez-vous ? » (`/`)** : bannière de départ imminent vers le cockpit Waze, recherche rapide `A → B`, puces 1-clic vers les écoles CSSDA et carte interactive MapLibre centrée sur Lanaudière-Sud.
- **Recherche & fiche trajet 100 % gratuites (`/offers`, `/offers/[id]`)** : filtres synchronisés dans l'URL, liste des 20 établissements CSSDA + 8 pôles Exo, carte synchronisée, partage d'URL, export `.ics` et zéro montant `$` / `CAD`.
- **Cycle de réservation & messagerie (`/offers/[id]/contact` → `/messages`)** : demande structurée (places + point de rencontre public), carte interactive `BookingStatusCard`, décrémentation/restitution atomique des places, messages système et avis vérifiés mutuels.
- **Suite Conducteur complète (`/publish`, `/my-offers`, `/my-offers/[id]/live`, `/my-offers/ledger`)** :
  - **Publication 4 étapes** avec modèles réutilisables, détection de conflits horaires, récurrence multi-semaines avec conservation de l'heure locale `America/Toronto` au changement d'heure (DST), aller-retour et garde-fous non lucratifs.
  - **Centre conducteur** avec bannière départ imminent, manifeste passagers, liste d'attente promouvable, diffusion groupée (`DriverBroadcastSheet`), feuille de demande entrante (`DriverIncomingRequestSheet`) et gestion des séries récurrentes.
  - **Cockpit Live Waze × Uber (`/my-offers/[id]/live`)** : plein écran sans en-tête parasite, lancement GPS 1-clic vers **Waze** et **Google Maps**, retards rapides `+5 / +10 / +15 min`, file d'actions hors ligne FIFO, embarquement passagers, bouclier sécurité (`Sheet` shadcn + appel 911) et clôture en 30 s.
  - **Carnet de trajets & impact (`/my-offers/ledger`)** : suivi personnel 100 % gratuit (Trajets, Km partagés, CO₂ évité, Taux d'occupation %) dans un tableau `shadcn/ui Table` avec export CSV UTF-8 BOM et JSON Loi 25 (zéro colonne monétaire).
- **Profil, Loi 25 & PWA (`/profile`, `/drivers/[id]`, `/report`, `/install`, `/legal`)** : indice de préparation conducteur (`Progress`), pneus d'hiver Québec, plaque confidentielle masquée (Loi 25), export JSON Loi 25, suppression de compte, modération admin, vrai code QR ISO-18004 scannable et textes légaux FR/EN.

---

## Stack technique

| Couche | Technologies |
|---|---|
| **Framework** | Next.js 15+ (App Router), React 19, TypeScript strict |
| **Design System & UI** | **shadcn/ui (`base-nova` sur `@base-ui/react`)**, Tailwind CSS v4, tokens Section 0 Crème (`#F7F8FA`) / Sombre (`#0B0D11`), accent unique Terracotta (`#2563EB` / `#6B9BFF`) |
| **Typographie** | `Inter` (UI/corps), `Fraunces` (titres `h1`–`h3`), `JetBrains Mono` (`tabular-nums`) |
| **Cartographie & GPS** | MapLibre GL (worker auto-hébergé `/maplibre-gl-worker.mjs`), polylignes Lanaudière-Sud + OSRM, lancement Waze & Google Maps |
| **Icônes, Logos & QR** | `lucide-react` (UI), `@thesvg/react` (`MicrosoftTeamsLogo`, `WazeLogo`, `GoogleMapsLogo`), `qrcode` (ISO-18004) |
| **Couche Données** | Frontière unique `RideMateApiClient` : `MockApiClient` (`ridemate_mock_store_v5`) ↔ `HttpApiClient` (PostgreSQL/Drizzle + sessions `HttpOnly` CSSDA) |

---

## Commandes de vérification

```bash
bun run dev          # Serveur local http://localhost:3000 (mode Mock autonome)
bun run typecheck    # TypeScript strict (tsc --noEmit)
bun run lint         # ESLint flat config (0 erreur, 0 warning)
bun test             # 40 tests unitaires, sécurité, parité i18n & contrats Mock/HTTP
bun run build        # Build de production Next.js App Router (sans backend)
bun run verify       # Pipeline complet CI (typecheck + lint + test + build)
```
