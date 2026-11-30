# Guide Frontend & Design System — RideMate Campus

Ce guide résume l'organisation frontend. Pour le référentiel normatif complet (Section 0 Tokens, 15 règles Visual Design et 51 règles UX), consultez **[docs/UX-SYSTEM.md](UX-SYSTEM.md)**.

---

## 1. Tokens Sémantiques (`app/globals.css` & `lib/design/tokens.ts`)

| Token Tailwind | Rôle | Mode Clair (`:root`) | Mode Sombre (`.dark`) |
|---|---|---|---|
| `bg-bg` | Fond de page | `#FAF7F2` | `#121417` |
| `bg-surface` | Cartes & panneaux | `#FFFFFF` | `#1B1F24` |
| `bg-surface-muted` | Surfaces secondaires | `#F2EEE6` | `#22272E` |
| `text-ink` / `text-ink-soft` | Texte primaire / secondaire | `#1A1D21` / `#5B6470` | `#F4F1EA` / `#A6AFB8` |
| `border-border` | Bordures 1px | `#E4E0D8` | `#2A3036` |
| `bg-brand` / `text-brand-fg` | **Accent primaire unique** | `#C2410C` / `#FFFFFF` | `#FF7A2F` / `#121417` |
| `bg-danger` / `text-danger-fg` | Actions destructives (WCAG AA) | `#B3261E` / `#FFFFFF` | `#F06D65` / `#121417` |
| `text-success` / `text-warning` | Statuts uniquement | `#1F7A4D` / `#B26A00` | `#4AC285` / `#E8A63C` |

- **Typographie** : `Inter` (`font-sans`), `Fraunces` (`font-display` pour `h1`–`h3`), `JetBrains Mono` (`font-mono tabular-nums`).
- **Grille** : `4 / 8 / 16 / 24 / 32 / 48 / 64 / 96`, largeur max `1280px` (app) / `720px` (formulaires & lecture).
- **Rayons & Ombre** : `--radius-control` (`12px`), `--radius-container` (`16px`), `--shadow-elevated`. **Jamais de carte imbriquée dans une carte.**

---

## 2. Navigation, Zéro-FOUC & Accessibilité

- **Thème & Langue zéro-FOUC** : un script inline minimal dans `app/layout.tsx` applique `.dark` avant le premier paint. `ThemeLocaleProvider` persiste `ridemate_theme` et `ridemate_locale`.
- **Défilement natif** : aucun scroll hijacking global ; les cartes activent `cooperativeGestures: true`.
- **Navigation complète** : Desktop (`lg+`), Tablette (`md`–`lg`), Mobile (`< md`, `safe-area-inset-bottom`, masquée sur les parcours focalisés et lorsque le CTA sticky d'`OfferDetail` est actif), plus `FullScreenMenu` avec focus trap et restauration du focus.
- **Primitives `components/ui/`** : `Button`, `Slider`, `ConfirmDialog`, `EmptyState` (5 variantes), `ErrorBanner` (formule 4 temps), `Skeleton`, `Badge`, `ProgressSteps`, `Tooltip` (`@base-ui/react/tooltip`).

---

## 3. i18n (`lib/i18n/`) & Cartographie

- Toutes les chaînes FR/EN résident dans `lib/i18n/fr.ts` et `lib/i18n/en.ts` (zéro ternaire `locale === 'fr'` dans les composants).
- Le worker MapLibre est servi localement depuis `/maplibre-gl-worker.mjs`. Les marqueurs d'un même pôle sont regroupés par hub et le suivi temps réel tourne en `requestAnimationFrame` isolé.

---

## 4. Checklist Avant Commit

```bash
npm run typecheck
npm run lint
npm test
npm run build
```
Vérifier clair/sombre, FR/EN, clavier `Tab`, `375px`, zoom `200 %` et le **10-Point Visual Finish Pass** ([docs/UX-SYSTEM.md](UX-SYSTEM.md)).
