# RideMate CSSDA

Plateforme **100 % gratuite (0 \$)**, bilingue (**FR / EN**) et sans commission pour le covoiturage réservé exclusivement aux élèves (`@ele.cssda.ca`, `@ele.cssda.gouv.qc.ca`) et au personnel (`@cssda.ca`, `@cssda.gouv.qc.ca`) du **Centre de services scolaire des Affluents (CSSDA)** — Repentigny, Terrebonne, Mascouche, L'Assomption, Charlemagne et L'Épiphanie.

- **Application en ligne (Cloudflare Workers + Neon) :** `https://ridemate-campus.theminervabrand.workers.dev`
- **Guide complet PDF (utilisation, architecture & migration VPS) :** [docs/tutoriel/Guide-Plateforme.pdf](docs/tutoriel/Guide-Plateforme.pdf)
- **Guide Backend PDF & Markdown :** [docs/Guide-Backend.pdf](docs/Guide-Backend.pdf) · [docs/Guide-Backend.md](docs/Guide-Backend.md)
- **Journal technique & reconnexion :** [HANDOFF.md](HANDOFF.md) · **Workflow Git :** [docs/GIT-WORKFLOW.md](docs/GIT-WORKFLOW.md)

---

## Démarrage rapide (Mode Mock Autonome)

En local, l'application fonctionne **sans aucun backend par défaut** (`NEXT_PUBLIC_USE_MOCK_DATA !== 'false'`) grâce au store relationnel `ridemate_mock_store_v5` (`localStorage`) — zéro PostgreSQL, zéro clé Google Maps et zéro clé IA requis :

```bash
bun install      # installe les dépendances et copie public/maplibre-gl-worker.mjs
bun run dev      # démarre sur http://localhost:3000
```

Pour activer le backend PostgreSQL réel, définissez `NEXT_PUBLIC_USE_MOCK_DATA=false` dans `.env.local` puis `docker compose up -d && bun run db:push && bun run db:seed` (voir [HANDOFF.md](HANDOFF.md) et [docs/BACKEND.md](docs/BACKEND.md)).

### Accès strict CSSDA, OTP Resend & Inscription Teams
- **Barrière globale** : toute route hors `/`, `/auth` et `/legal` exige une session CSSDA active.
- **4 domaines autorisés** : `@ele.cssda.ca`, `@cssda.ca`, `@ele.cssda.gouv.qc.ca` et `@cssda.gouv.qc.ca` (toute autre adresse est rejetée `403 cssda_domain_required`). Zéro OAuth Google/Apple.
- **OTP par courriel (Resend)** : code à 6 chiffres haché (5 essais max, délai anti-spam global de 45 s avec compte à rebours UI), zéro affichage/préremplissage en production (`ALLOW_DEV_OTP_PREVIEW=false`) et bouton **Compte démo (Alex)** clairement séparé pour les essais.
- **Inscription Teams** : l'onglet *S'inscrire (Teams)* redirige vers le canal officiel Microsoft Teams du CSSDA (`NEXT_PUBLIC_CSSDA_TEAMS_SIGNUP_URL`).

---

## Fonctionnalités clés

- **Landing publique & CFP des Riverains (`/`)** : aperçu d'itinéraire réel, vitrine photo locale du **CFP des Riverains** (Repentigny), témoignages, grille d'accès rapide des 20 établissements et **pied de page SaaS 4 colonnes**.
- **Barre latérale style Attio & recherche `⌘K`** : menu workspace, barre **Rechercher `⌘K`** + raccourci publier, navigation plate, groupe repliable badgé, raccourcis `+ Nouveau trajet` / `+ Nouveau message`, pilule réelle `Profil campus X/5` et barre mobile 5 onglets.
- **Recherche, sélecteur interactif & liste d'attente (`/trajets`, `/trajets/[id]`)** : combobox sans accents par catégorie (`CssdaPlaceCombobox`), filtres synchronisés dans l'URL, carte MapLibre avec **zoom molette direct** (sans `Ctrl`), partage d'URL, export `.ics` et **liste d'attente complète** (rejoindre, quitter, attribution en 1 clic).
- **Messagerie temps réel & notifications (`/messages`)** : synchronisation en direct via **Neon Realtime WebSocket** (`POST /api/realtime/conversations/[id]`, badge **En direct**), édition et suppression douce de ses messages, modèles rapides, alertes navigateur/PWA et alertes courriel de covoiturage.
- **Suite Conducteur complète (`/publish`, `/my-offers`, `/my-offers/[id]/live`, `/my-offers/ledger`)** : publication guidée avec brouillon auto, récurrence multi-semaines `America/Toronto` (DST), aller-retour, cockpit plein écran **Waze** + **Google Maps** + bouclier 911 et **Carnet d'impact 0 \$** (export CSV/JSON).
- **Loi 25 & PWA (`/profile`, `/report`, `/install`, `/legal`)** : 4 contrôles de confidentialité appliqués côté serveur, export JSON complet, effacement de compte, modération admin, vrai QR code ISO-18004 et image OpenGraph statique (`/og-image.png`).

---

## Stack technique

| Couche | Technologies |
|---|---|
| **Framework** | Next.js 15+ (App Router), React 19, TypeScript strict |
| **UI & Design System** | `shadcn/ui` (`base-nova` / `@base-ui/react`), Tailwind CSS v4, tokens Section 0 (`#F7F8FA` / `#171717`, accent `#2563EB` / `#3b82f6`), mise à l'échelle adaptative grands écrans |
| **Cartographie & GPS** | MapLibre GL (worker `/maplibre-gl-worker.mjs`), OSRM + polylignes Lanaudière-Sud, lancement Waze & Google Maps |
| **Données & Temps réel** | Frontière unique `RideMateApiClient` (`MockApiClient` ↔ `HttpApiClient`), PostgreSQL/Drizzle, Neon Realtime WebSocket, Neon Object Storage (S3), Resend |
| **Déploiement** | Cloudflare Workers (`vinext` + Wrangler) ou serveur Linux/VPS autonome (`output: 'standalone'`) |

---

## Commandes de vérification

```bash
bun x next typegen   # Regénère les types de routes Next.js
bun run typecheck    # TypeScript strict (tsc --noEmit)
bun run lint         # ESLint flat config (0 erreur, 0 avertissement)
bun test             # 61 tests unitaires, sécurité, parité i18n, Neon & contrats API
npm.cmd run build    # Build production Next.js standalone (Windows PowerShell)
bun run db:seed      # Seed CLI des 20 établissements CSSDA et compte pilote
```
