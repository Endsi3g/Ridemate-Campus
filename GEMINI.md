# GEMINI.md — Instructions Opérationnelles (RideMate Campus)

Ce fichier définit les règles strictes pour Gemini / Antigravity travaillant sur **RideMate Campus**.

---

## 1. Contexte Projet & Branche Active

- **Produit** : Plateforme gratuite, bilingue (**FR / EN**) et sans commission de covoiturage entre étudiants d'universités, de cégeps et de centres de formation du Québec (cadre non lucratif **SAAQ** et conformité **Loi 25 du Québec**).
- **Branche `dev/frontend`** : Mode **Mock autonome activé par défaut** (`NEXT_PUBLIC_USE_MOCK_DATA !== 'false'`).
  - L'application DOIT fonctionner, passer les tests et compiler (`npm run build`) avec **zéro** PostgreSQL, **zéro** Firebase, **zéro** clé Google Maps et **zéro** clé Gemini.
  - Aucun composant UI ne doit importer `pg`, `firebase`, `@vis.gl/react-google-maps` ou `@google/genai` directement. Tout passe par la frontière unique `RideMateApiClient` (`lib/api/client.ts`).
  - Reconnexion backend future : bascule en une seule variable d'environnement (`NEXT_PUBLIC_USE_MOCK_DATA=false`).

## 2. Stack Verrouillée

- **Framework** : Next.js 15+ (App Router), React 19, TypeScript strict (`noEmit` à 0 erreur).
- **Style** : Tailwind CSS v4 (`@tailwindcss/postcss` + `@plugin "@tailwindcss/typography"`), tokens sémantiques dans `app/globals.css` et `lib/design/tokens.ts`.
- **Primitives UI** : `@base-ui/react` + `components/ui/*` (`rsc: true`).
- **Icônes & Logos** : `lucide-react` uniquement pour l'UI (`strokeWidth={1.75}`), `@thesvg/react` exclusivement pour les logos de marques tierces (`components/BrandLogos.tsx`). **Zéro emoji comme icône UI.**
- **Cartographie** : MapLibre GL avec worker auto-hébergé (`/maplibre-gl-worker.mjs`, jamais de CDN `unpkg.com`), polylignes locales + OSRM optionnel.
- **Animations** : `motion/react` sous `<MotionConfig reducedMotion="user">`, durées strictement `120–300ms` (**rien > 400ms**).
- **i18n** : `lib/i18n/` (`fr.ts`, `en.ts`, `index.ts`). **Zéro ternaire `locale === 'fr'` inline** et zéro chaîne monolingue dans les composants.

---

## 3. Section 0 — Project Tokens (Verrouillés)

| Dimension | Tokens obligatoires |
|---|---|
| **Accent unique** | `--primary` (`#2563EB` clair / `#6B9BFF` sombre), `--primary-hover` (`#1D4ED8` / `#8DB1FF`), `--primary-foreground` (`#FFFFFF` / `#0B0D11`). **Un seul accent à l'écran** — uniquement l'action primaire et l'état actif. |
| **Échelle neutre** | `--bg` (`#F7F8FA` / `#0B0D11`), `--surface` (`#FFFFFF` / `#12151B`), `--surface-muted` (`#EEF0F4` / `#1A1E26`), `--border` (`#E2E5EB` / `#232833`), `--ink` (`#0F172A` / `#ECEFF4`), `--ink-soft` (`#5B6577` / `#9AA4B5`). |
| **États sémantiques** | `--success`, `--warning`, `--danger`, `--danger-foreground` (`#FFFFFF` / `#0B0D11`). Statut/validation uniquement, jamais décoratifs, toujours doublés de texte ou d'une icône. |
| **Typographie** | `Inter` (UI/corps), `Fraunces` (titres `h1`–`h3`), `JetBrains Mono` (`tabular-nums` pour horaires, distances, places, \$ CAD, références). Échelle ≥ 1,25 (max 5 tailles/vue) : `12px` micro-label (`tracking-[0.05em]`), `14px` meta, `16px` corps (`leading-relaxed`, mesure `65ch–75ch`), `20px`, `25px`, `32–40px` (`h1` ≥ 2× corps). Max 3 graisses (`400`, `500`, `600/700`). |
| **Grille & Espacement** | Grille stricte `8px` (`4px` interne compact uniquement) : `4, 8, 16, 24, 32, 48, 64, 96`. Écart inter-groupes ≥ 2× écart intra-groupe. Max width `1280px` (app) / `720px` (formulaires & lecture). |
| **Rayons & Ombre** | Max 2 rayons : `--radius-control` (`12px`) et `--radius-container` (`16px`). Max 1 ombre : `--shadow-elevated` (menus/popovers/modales/toasts). Bordures `1px border-border`. **Jamais de carte dans une carte.** |
| **Sticky & Cibles** | Max **1 header sticky + 1 barre d'action sticky** par écran. Hauteur bouton/input `40px` défaut (`32px` compact, `48px` tactile), cible interactive ≥ `44×44px` partout. |

---

## 4. Règles Visual Design (1–15) & Système UX Opérationnel (51 Règles)

Référence exhaustive dans [docs/UX-SYSTEM.md](docs/UX-SYSTEM.md). Règles impératives au quotidien :

1. **Hiérarchie de résolution des conflits (9 niveaux)** :
   `1. Sécurité & prévention d'erreur irréversible → 2. Accessibilité & WCAG POUR → 3. Clarté & compréhension → 4. Contrôle utilisateur & récupération → 5. Accomplissement de la tâche → 6. Efficacité → 7. Cohérence → 8. Finition esthétique → 9. Nouveauté`.
2. **4 questions immédiates par écran** : *Où suis-je ? Que puis-je faire ici ? Quelle est la prochaine meilleure action ? Que se passera-t-il si j'agis ?*
3. **Un seul bouton primaire (`bg-brand`) par vue** : libellé verbe d'action précis (*« Demander une place »*, *« Enregistrer les modifications »*, jamais *« OK »* ou *« Continuer »*). Actions destructives (`bg-danger text-danger-fg`) espacées du primaire.
4. **États complets** :
   - **10 états asynchrones** : `idle`, `loading/pending`, `success`, `partial-success`, `failure`, `retry`, `offline`, `permission-denied`, `empty`, `cancelled`.
   - **14 états composants** : `default`, `hover`, `focus-visible`, `active/pressed`, `selected`, `disabled`, `loading`, `success`, `error`, `read-only`, `skeleton`, `empty`, `partially complete`, `unavailable/permission-denied`.
   - **5 variantes d'états vides** : `first-run`, `no-results`, `filtered-out`, `no-permission`, `error` — 1 phrase claire + 1 action directe, ton bienveillant.
5. **Formulaires** : 1 colonne (`max-w-[720px]`), label toujours visible au-dessus (jamais remplacé par un placeholder), requis par défaut (marquer *optionnel*), validation `onBlur` inline en langage clair, **formule d'erreur en 4 temps** (*Quoi + Pourquoi + Quoi faire + Récupération*), saisie préservée et brouillon sauvegardé (`localStorage`).
6. **Confirmations & Éthique** : `ConfirmDialog` uniquement si irréversible / sécurité / impact autrui ; conséquences explicites ; zéro dark pattern ; partage d'essence SAAQ clairement affiché comme **indicatif et non contractuel**.
7. **Motion** : `120–180ms` feedback, `200–280ms` layout, **jamais > 400ms**, zéro animation de chargement de page, zéro boucle continue décorative.

---

## 5. 10-Point Visual Finish Pass & Commandes de Vérification

Avant de déclarer toute tâche terminée :

1. **10-Point Visual Finish Pass** : (1) 1 seul accent ; (2) ≤ 5 tailles de police ; (3) 1 seul bouton primaire ; (4) grille `4/8/16/24/32/48/64/96` ; (5) zéro carte imbriquée/superflue ; (6) `hover/focus-visible/active/disabled` partout ; (7) `loading/empty/error/success` partout ; (8) `Tab` clavier logique avec focus ≥ 2px ; (9) `375px` & zoom `200 %` sans débordement ; (10) zéro élément distrayant.
2. **Suite de commandes obligatoires** :
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```
3. Mettre à jour [HANDOFF.md](HANDOFF.md) si l'architecture, les routes, le modèle mock ou les étapes terminées évoluent.

---

## 6. Collaboration Git & Partage (`dev/shared`)

Consulter [docs/GIT-WORKFLOW.md](docs/GIT-WORKFLOW.md) avant toute opération Git multi-développeurs :

1. **Branches officielles** : `dev/frontend` (Kael) et `dev/reda` (Reda) s'intègrent dans **`dev/shared`** avant toute PR vers **`main`**. Ne jamais créer une branche nommée `dev` (conflit Git `refs/heads/dev`).
2. **Sécurité des pushes** : un agent ne pousse jamais sur `main` sans validation explicite, ni sur la branche personnelle de l'autre développeur, ni avec `--force` sur `dev/shared`.
3. **Hygiène Next.js** : toujours exécuter `git checkout -- next-env.d.ts tsconfig.json` avant commit et après démarrage de `bun run dev`.
4. **Avant de pousser sur `dev/shared`** : toujours valider `bun run typecheck`, `bun run lint`, `bun test` et `bun run build`.

---

## 7. Cult UI (`@cult-ui`)

- Installer tout composant Cult UI via `npx.cmd shadcn@latest add @cult-ui/<name>` (`components.json` épingle déjà `@cult-ui`) et consulter `https://www.cult-ui.com/docs/components/<name>.md` avant intégration.
- Adapter si nécessaire aux tokens Section 0 (accent unique `#2563EB` / `#3B82F6`, zéro hex en dur, transitions `120–300ms`, respect strict de `prefers-reduced-motion`).

