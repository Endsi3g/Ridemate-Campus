# UX & Visual Design System — RideMate Campus

Ce document constitue le système d'instructions **Visual Design (Section 0 + Règles 1–15 + Finish Pass)** et **UX Opérationnel (51 Règles intégrant les Heuristiques de Nielsen et WCAG POUR)** pour RideMate Campus.

---

## 1. Hiérarchie de Résolution des Conflits (9 Niveaux)

Lorsque deux règles entrent en tension, trancher strictement dans cet ordre :
1. **Sécurité et prévention des erreurs irréversibles**
2. **Accessibilité et usage équitable (WCAG POUR : Perceivable, Operable, Understandable, Robust)**
3. **Clarté et compréhension**
4. **Contrôle utilisateur et récupération**
5. **Accomplissement de la tâche**
6. **Efficacité et effort réduit**
7. **Cohérence (patterns & tokens du projet)**
8. **Finition esthétique**
9. **Nouveauté**

---

## 2. Section 0 — Project Tokens (`app/globals.css` & `lib/design/tokens.ts`)

- **Accent color (unique)** : `--primary` (`#2563EB` clair / `#3B82F6` sombre), hover (`#1D4ED8` / `#60A5FA`), foreground (`#FFFFFF`). Marque uniquement l'action primaire et l'état actif.
- **Neutral scale** : `--bg` (`#F7F8FA` / `#171717`), `--surface` (`#FFFFFF` / `#262626`), `--surface-muted` (`#EEF0F4` / `#1F1F1F`), `--border` (`#E2E5EB` / `#404040`), `--ink` (`#0F172A` / `#F5F5F5`), `--ink-soft` (`#5B6577` / `#A3A3A3`).
- **Semantic status** : `--success`, `--warning`, `--danger`, `--danger-foreground` (`#FFFFFF`). Statut/validation uniquement, jamais décoratif, jamais couleur seule (toujours doublé d'icône ou de texte).
- **Typeface** : `Inter` (UI/corps), `JetBrains Mono` (`tabular-nums`). Racine adaptative (`15px` défaut, `16px` à `≥ 1280px`, `17px` à `≥ 1680px`).
- **Type scale (ratio ≥ 1,25 ; ≤ 5 tailles/vue)** : `12px` micro-label uppercase (`tracking-[0.05em]`), `14px` meta, `16px` corps (`leading-relaxed` ≥ 1,5 ; mesure `65ch–75ch`), `20px` sous-titre, `25px` `h2`, `32–44px` `h1` (`leading-[1.15]`, ≥ 2× corps). Max 3 graisses (`400`, `500`, `600/700`). Alignement à gauche.
- **Spacing scale (grille 8px stricte)** : `4` (interne compact), `8`, `16`, `24`, `32`, `48`, `64`, `96`. Écart inter-groupes ≥ 2× écart intra-groupe.
- **Layout & Width** : max app `1440px` (`max-w-7xl 2xl:max-w-[1440px]`, workspace `max-w-[1600px]`), max formulaires/lecture `720px`, grille 12 colonnes / Flexbox, breakpoints `640 / 768 / 1024 / 1280 / 1536`, max **1 header sticky + 1 barre d'action sticky**.
- **Corner radius (2 tokens max)** : `--radius-control` (`0.375rem`) et `--radius-container` (`0.5rem`).
- **Shadow (1 token max)** : `--shadow-elevated` (menus, popovers, modales, toasts). Cartes plates `1px border-border`, **jamais de carte imbriquée dans une carte**.
- **Icons** : `lucide-react` uniquement (`16px` inline, `20px` boutons/inputs, `24px` standalone, `strokeWidth={1.75}`, `aria-hidden` si décoratif). `@thesvg/react` réservé aux logos tiers. **Zéro emoji comme icône UI.**
- **Motion** : `120–180ms` feedback, `200–280ms` layout, **jamais > 400ms**, `ease-out` entrée, `ease-in` sortie, zéro animation sur chargement de page, zéro boucle continue décorative, respect strict de `prefers-reduced-motion`.

---

## 3. Système UX Opérationnel (Synthèse des 51 Règles)

### Doctrine & Décision (Règles 1–12)
- Chaque vue répond en quelques secondes aux **4 questions** : *Où suis-je ? Que puis-je faire ici ? Quelle est la prochaine meilleure action ? Que se passera-t-il si j'agis ?*
- **Un seul bouton primaire par vue** (Hick + Von Restorff + Prägnanz). Hauteur `40px` défaut, `32px` compact, `48px` tactile, cible ≥ `44×44px` (Fitts).
- Séparer l'exploration de l'engagement ; conserver le contexte au retour (filtres URL, brouillons, recherche).
- **Peak-End Rule** : chaque fin de parcours confirme ce qui a été accompli, indique ce qui se passe ensuite et propose la suite sans l'imposer.

### Matrices d'États (Règles 13–14, 20, 47–49)
- **10 états asynchrones** : `idle`, `loading/pending`, `success`, `partial-success`, `failure`, `retry`, `offline`, `permission-denied`, `empty`, `cancelled`.
- **14 états composants** : `default`, `hover`, `focus-visible`, `active/pressed`, `selected`, `disabled`, `loading`, `success`, `error`, `read-only`, `skeleton`, `empty`, `partially complete`, `unavailable/permission-denied`.
- **5 variantes d'états vides (`EmptyState`)** : `first-run` (*Rien encore*), `no-results` (*Aucun résultat*), `filtered-out` (*Masqué par vos filtres*), `no-permission` (*Accès / connexion requise*), `error` (*Chargement impossible*).

### Formulaires, Erreurs & Confirmations (Règles 16–19, 40–42)
- **1 colonne** (`max-w-[720px]`, sauf paires courtes liées Date+Heure ou A↔B), labels toujours au-dessus, requis par défaut (marquer *optionnel*), validation `onBlur` inline, bouton de soumission aligné à gauche sous le dernier champ, sauvegarde brouillon auto (`Zeigarnik` + `Goal-Gradient`).
- **Formule d'erreur en 4 temps (`ErrorBanner`)** : *Ce qui s'est passé* + *Pourquoi* + *Quoi faire maintenant* + *Action de récupération (Réessayer / Annuler / Brouillon conservé)*.
- **Règle de confirmation (`ConfirmDialog` — 4 critères)** : uniquement si action destructive/irréversible, impact sécurité/vie privée/autrui, conséquence potentiellement incomprise ou alternative réelle. Libellés explicites (*« Supprimer ce trajet et annuler les demandes ? »*, jamais *« Êtes-vous sûr ? »* ni *« Continuer »*).

### Microcopy & Éthique (Règles 39–42, 50–51)
- Voix active, verbes d'issue (*« Envoyer la demande »*, *« Enregistrer les modifications »*, jamais *« OK »* ni *« Oups ! »*), langage inclusif non genré, divulgation progressive, zéro dark pattern, transparence totale sur les estimations SAAQ et le mode démo.

---

## 4. 10-Point Visual Finish Pass & 15 UX Quality Gates

### 10-Point Visual Finish Pass
1. **1** seule couleur d'accent à l'écran.
2. **≤ 5** tailles de police distinctes par vue.
3. **1** seul bouton primaire par vue.
4. Tous les espacements sur `4 / 8 / 16 / 24 / 32 / 48 / 64 / 96`.
5. Aucune carte imbriquée ni carte remplaçable par de l'espace.
6. États `hover / focus-visible / active / disabled` complets sur chaque contrôle.
7. États `loading / empty / error / success` présents sur chaque flux asynchrone.
8. Parcours `Tab` complet au clavier : focus visible ≥ 2px et ordre logique.
9. Vue testée à **`375px`** et **zoom `200 %`** : zéro débordement, CTA primaire accessible.
10. Tout élément ne servant pas l'objectif principal est retiré.

### 15 UX Quality Gates
`Purpose` · `Primary action` · `Shortest safe path` · `Cognitive load` · `Feedback < 400ms` · `10 Async + 5 Empty states` · `Error prevention & 4-part recovery` · `WCAG POUR (clavier/SR/zoom)` · `Consistency` · `User control (undo/cancel/draft)` · `Trust & informed consent` · `Peak-End completion` · `Perceived performance & offline` · `Mobile & responsive` · `Localization FR/EN`.
