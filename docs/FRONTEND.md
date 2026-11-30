# Guide Frontend & Design System — RideMate Campus

Ce guide documente le système visuel éditorial, l’architecture des composants React, les animations Motion et les conventions à respecter pour faire évoluer l’interface sans régression.

---

## 1. Design System & Tokens (`app/globals.css`)

Toute la palette est définie **une seule fois** via des variables CSS sémantiques dans `app/globals.css` et exposée dans Tailwind v4 via `@theme inline`. **Ne codez jamais de couleurs en dur dans les composants** sauf pour les couches canvas MapLibre qui exigent un hexadécimal explicite.

### Palette officielle (Orange + Crème éditorial / Sombre)

| Token Tailwind | Rôle | Mode Clair (`:root`) | Mode Sombre (`.dark`) |
|---|---|---|---|
| `bg-bg` | Fond de page | `#FAF7F2` (crème chaud) | `#121417` (anthracite profond) |
| `bg-surface` | Cartes & panneaux | `#FFFFFF` | `#1B1F24` |
| `bg-surface-muted` | Fonds secondaires | `#F2EEE6` | `#22272E` |
| `text-ink` | Texte principal | `#1A1D21` | `#F4F1EA` |
| `text-ink-soft` | Texte secondaire | `#5B6470` | `#A6AFB8` |
| `border-border` | Bordures subtiles | `#E4E0D8` | `#2A3036` |
| `bg-brand` / `text-brand` | **Accent primaire Orange** | `#C2410C` (hover `#9A3412`) | `#FF7A2F` (hover `#FF9252`) |
| `text-brand-fg` | Texte sur bouton Orange | `#FFFFFF` | `#121417` |
| `text-highlight` | Orange secondaire / étoiles | `#EA580C` | `#FFA35C` |
| `text-success` / `warning` / `danger` | États sémantiques uniquement | `#1F7A4D` / `#B26A00` / `#B3261E` | `#4AC285` / `#E8A63C` / `#F06D65` |

### Typographie (`app/layout.tsx`)
- **`font-display` (Fraunces 600–700)** : titres de pages (`h1`, `h2`, `h3`), liens du menu plein écran, nom de marque.
- **`font-sans` (Inter 400–700)** : paragraphes, formulaires, boutons, libellés UI.
- **`font-mono` (JetBrains Mono + `tabular-nums`)** : durées (`36 min`), distances (`14.7 km`), horaires (`07:45`), numéros de dossiers (`RM-OFF-...`).

---

## 2. Navigation, défilement & pilule flottante (`RideMateApp.tsx`)

1. **Header sticky & compression fluide** :
   - Au-delà de `90px` de défilement (hystérésis retour `< 45px`), la barre de navigation se comprime doucement (`duration-700`) en une pilule centrée (`max-w-2xl rounded-full`) affichant uniquement la marque à gauche et le bouton hamburger animé à droite (**sans contour noir** ni pastille au centre).
2. **Menu plein écran avec aperçu en direct (`FullScreenMenu.tsx`)** :
   - Occupant 100 % du viewport, il liste les vues numérotées (`01.` à `08.`) à gauche et met à jour dynamiquement un panneau d’aperçu visuel à droite au survol de chaque section.
3. **Amortisseur de molette respectueux de la scrollbar** :
   - Le défilement à la molette est adouci (~55 % de vitesse) tout en ignorant les cartes MapLibre, les `<textarea>` et les conteneurs internes défilables.
   - Dès que l’utilisateur saisit la scrollbar native (`mousedown`, `pointerdown`, `touchstart`), utilise les touches de navigation ou provoque un écart de position natif, l’animation `requestAnimationFrame` s’annule immédiatement pour ne **jamais** ramener la page vers le bas.

---

## 3. Cartographie des écrans & flux dédiés

| Vue (`AppView`) | Composant principal | Rôle |
|---|---|---|
| `welcome` | `AuthPanel.tsx` | Hero éditorial, logos officiels, carte interactive intégrée, témoignages, section mobile et alertes campus |
| `auth` | `AuthAndOnboardingFlow.tsx` | Page dédiée Inscription / Connexion (Google, Apple, courriel, pilote) |
| `onboarding` | `AuthAndOnboardingFlow.tsx` | Parcours adaptatif : 3 étapes pour Passager, 4 étapes (avec Véhicule) pour Conducteur / Les deux |
| `offers` | `OffersBoard.tsx` | Liste filtrable + carte interactive synchronisée au survol des cartes |
| `offer-detail` | `OfferDetail.tsx` | Page pleine largeur (`max-w-7xl`) en une seule colonne : carte panoramique → Précisions conducteur → Véhicule → CTA compact |
| `planner` | `TripPlannerView.tsx` | Studio cartographique `max-w-7xl` avec corridors populaires, bouton d’agrandissement, inversion animée et suivi temps réel `1×` / `2×` |
| `publish` | `PublishOfferForm.tsx` | Assistant guidé en 4 étapes (Itinéraire → Horaire/Places → Véhicule/Confort → Révision) + écran de confirmation |
| `contact-flow` | `ContactBookingFlow.tsx` | Flux dédié 3 étapes pour demander une place, choisir le point de rencontre et envoyer le premier message |
| `report-flow` | `SafetyReportFlow.tsx` | Flux guidé 3 étapes de signalement générant un identifiant horodaté |
| `mobile-app` | `MobileAppFlow.tsx` | Page complète d’installation PWA iOS/Android avec aperçu mobile et code QR |
| `driver-profile` | `DriverProfileView.tsx` | Profil public vérifié, note moyenne, historique récent et ajout d’avis étoilé |

---

## 4. Icônes, Logos & Animations

- **Icônes UI** : importer exclusivement depuis `lucide-react`.
- **Logos de marques tierces** : utiliser `components/BrandLogos.tsx`, alimenté par **`@thesvg/react`** (`@thesvg/react/google`, `/apple` avec `variant="mono"`, `/google-maps`, `/google-play`, `/openstreetmap`, `/safari`, `/chrome`, `/android`).
- **Animations** : utiliser `motion/react` et les constantes partagées de `lib/motion-presets.ts` (`EDITORIAL_EASE`, `EDITORIAL_SPRING`). L’application entière est enveloppée dans `<MotionConfig reducedMotion="user">`.

---

## 5. Checklist avant chaque PR / modification frontend

1. Vérifier le rendu en **mode clair crème** ET en **mode sombre** (contraste texte ≥ 4,5:1).
2. Vérifier les deux langues (**FR** et **EN**) via `lib/i18n.ts`.
3. Tester la carte sur l’accueil, sur `Carte` et sur `OfferDetail` (aucune erreur console, tracé routier réel, pas de `ChunkLoadError`).
4. Exécuter les trois vérifications avant de fusionner :
   ```bash
   npx tsx --test lib/ridemate-rules.test.ts
   npm run lint
   npm run build
   ```
