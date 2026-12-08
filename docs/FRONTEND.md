# Guide Frontend & Design System — RideMate CSSDA

Ce guide résume l'organisation frontend actuelle. Pour le référentiel normatif complet (Section 0 Tokens, 15 règles Visual Design et 51 règles UX), consultez **[docs/UX-SYSTEM.md](UX-SYSTEM.md)**.

---

## 1. Tokens Sémantiques (`app/globals.css` & `lib/design/tokens.ts`)

| Token Tailwind | Rôle | Mode Clair (`:root`) | Mode Sombre (`.dark`) |
|---|---|---|---|
| `bg-bg` | Fond de page | `#F7F8FA` | `#171717` |
| `bg-surface` | Cartes & panneaux | `#FFFFFF` | `#262626` |
| `bg-surface-muted` | Surfaces secondaires | `#EEF0F4` | `#1F1F1F` |
| `text-ink` / `text-ink-soft` | Texte primaire / secondaire | `#0F172A` / `#5B6577` | `#F5F5F5` / `#A3A3A3` |
| `border-border` | Bordures 1px | `#E2E5EB` | `#404040` |
| `bg-brand` / `text-brand-fg` | **Accent primaire unique** | `#2563EB` / `#FFFFFF` | `#3B82F6` / `#FFFFFF` |
| `bg-danger` / `text-danger-fg` | Actions destructives (WCAG AA) | `#B3261E` / `#FFFFFF` | `#EF4444` / `#FFFFFF` |
| `text-success` / `text-warning` | Statuts uniquement | `#1F7A4D` / `#B26A00` | `#4AC285` / `#E8A63C` |

- **Typographie & mise à l'échelle grands écrans** : `Inter` (`font-sans`), `JetBrains Mono` (`font-mono tabular-nums`). Racine adaptative (`15px` par défaut, `16px` à `≥ 1280px`, `17px` à `≥ 1680px`) et conteneurs jusqu'à `max-w-7xl 2xl:max-w-[1440px]` (formulaires et lecture confortables à `max-w-[720px]`).
- **Rayons & Ombre** : `--radius-control` (`0.375rem`), `--radius-container` (`0.5rem`), `--shadow-elevated`. **Jamais de carte imbriquée dans une carte.**

---

## 2. Navigation, Zéro-FOUC & Composants Clés

- **Thème & Langue zéro-FOUC** : script inline bloquant dans `app/layout.tsx` + `ThemeLocaleProvider` (`ridemate_theme`, `ridemate_locale`).
- **Espace connecté (`AppShell.tsx`, `NavGroup.tsx`)** :
  - **Desktop** : barre latérale pliable style **Attio** (menu workspace + bouton collapse, recherche `⌘K` + raccourci publier, navigation plate, groupe repliable à icônes badgées, raccourcis `+ Nouveau trajet` / `+ Nouveau message`, pilule de progression `Profil campus X/5` et pied utilisateur).
  - **Mobile (`< md`)** : barre 5 onglets avec `safe-area-inset-bottom`, masquée sur les parcours focalisés (`/auth`, `/legal`, `/onboarding`, `/report`, `/live`, `/contact`).
- **Espace public (`/`, `/auth`, `/legal`)** : en-tête responsive sans débordement `375px`, vitrine locale du **CFP des Riverains** (`public/images/cfp-riverains-*.jpg/.webp`), grille d'accès rapide CSSDA et **pied de page SaaS 4 colonnes**.
- **Interactions clés** :
  - `CssdaPlaceCombobox.tsx` : sélection de lieux sans accents avec catégories (Gares/Pôles, CFP, Adultes CEA, Secondaires) et saisie libre.
  - `login-form.tsx` & `AuthAndOnboardingFlow.tsx` : onglets alignés (`group-data-horizontal/tabs:h-11`), carte `max-w-md`, OTP 6 cases sans préremplissage, compte à rebours de 45 s et bouton **Compte démo** séparé.
  - `MessagesView.tsx` : temps réel WebSocket (`lib/realtime-chat.ts`, badge **En direct**), édition/suppression inline, modèles rapides, compositeur mobile non compressé.
  - `components/ui/map.tsx` : MapLibre GL avec worker `/maplibre-gl-worker.mjs` et zoom molette direct (`cooperativeGestures: false`, `scrollZoom: true`).
- **Assets locaux obligatoires sur Cloudflare Workers (`vinext`)** : toujours héberger les visuels dans `public/images/` et éviter les URLs distantes non contrôlées.

---

## 3. i18n (`lib/i18n/`) & Checklist Qualité

- Zéro ternaire `locale === 'fr'` inline dans les composants UI ; parité stricte validée par `tests/unit/i18n-parity.test.ts` ; fuseau `America/Toronto`.
- Avant tout commit ou déploiement :

```bash
bun x next typegen
bun run typecheck
bun run lint
bun test
npm.cmd run build
```
