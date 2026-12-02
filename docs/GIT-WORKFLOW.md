# docs/GIT-WORKFLOW.md — Guide de Collaboration Git Multi-Agents (Kael & Reda)

Ce document est le **mode d'emploi opérationnel** destiné aux agents IA (Antigravity / Gemini, Codex, Claude Code, Cursor) et aux développeurs intervenant sur **RideMate Campus / RideMate CSSDA** afin de partager du code proprement entre **Kael** et **Reda** avant toute mise en production sur `main`.

---

## 1. Topologie des Branches (`origin`)

```mermaid
flowchart LR
  KF["dev/frontend (Kael)"] -->|"PR ou merge --no-ff"| SH["dev/shared (Intégration commune)"]
  RB["dev/reda (Reda)"] -->|"PR ou merge --no-ff"| SH
  SH -->|"PR finale après validation conjointe"| MN["main (Production stable)"]
```

| Branche | Propriétaire / Usage | Qui pousse dessus ? | Règle d'or |
|---|---|---|---|
| `dev/frontend` | Kael — UI/UX, App Router, composants, mock autonome | Kael / Agent de Kael | Branche de travail quotidienne de Kael |
| `dev/reda` | Reda — Backend PostgreSQL/Drizzle, API, auth serveur, fonctionnalités | Reda / Agent de Reda | Branche de travail quotidienne de Reda |
| `dev/shared` | **Branche commune de fusion Kael + Reda** | Kael & Reda (après vérif complète) | Toujours compilable (`typecheck + lint + test + build` verts) |
| `main` | Production / Référence stable | **Uniquement via PR validée depuis `dev/shared`** | **Jamais de push direct par un agent IA** |

> [!WARNING]
> **Avertissement technique Git (`refs/heads/dev`):**  
> Git interdit l'existence simultanée d'une branche nommée exactement `dev` et de branches préfixées `dev/...` (`dev/frontend`, `dev/reda`, `dev/shared`). Ne jamais tenter de créer `dev` : la branche commune officielle s'appelle **`dev/shared`**.

---

## 2. Contrat Strict Pour Tout Agent IA

Avant d'exécuter une seule commande `git` ou de modifier un fichier, l'agent IA DOIT respecter ces 6 règles :

1. **Vérifier le contexte** : exécuter `git branch --show-current` et `git status --short` pour connaître la branche personnelle active (`dev/frontend` pour Kael, `dev/reda` pour Reda).
2. **Respecter les frontières de branches** :
   - Un agent travaillant pour **Kael** ne pousse **jamais** sur `dev/reda` ni sur `main`.
   - Un agent travaillant pour **Reda** ne pousse **jamais** sur `dev/frontend` ni sur `main`.
   - Le partage mutuel passe **exclusivement** par `dev/shared`.
3. **Zéro `--force` sur les branches partagées** : `git push --force` (et `--force-with-lease`) est strictement interdit sur `dev/shared` et `main`.
4. **Nettoyer les fichiers auto-modifiés par Next.js** : `next dev` ajoute automatiquement `.next-dev/types/**/*.ts` dans `tsconfig.json` et touche `next-env.d.ts`. Toujours exécuter :
   ```powershell
   git checkout -- next-env.d.ts tsconfig.json
   ```
   avant `git add` / `git commit` et après redémarrage du serveur de dev.
5. **Toujours utiliser `bun`** (jamais `npm`) et **PowerShell `;`** sous Windows (jamais `&&`).
6. **Porte de qualité obligatoire avant tout push vers `dev/shared`** :
   - Sous Windows, stopper d'abord tout processus `bun run dev` actif qui verrouille `.next`.
   - Exécuter dans l'ordre :
     1. `bun run typecheck` (`tsc --noEmit`) → 0 erreur
     2. `bun run lint` (`eslint .`) → 0 erreur
     3. `bun test` → 100 % de réussite (unitaires + intégration + E2E)
     4. `bun run build` (`next build`) → 0 erreur sans nécessiter de secret serveur
   - Relancer `bun run dev` ensuite si besoin.

---

## 3. Playbooks Exécutables (Copier-Coller Agent IA)

> [!TIP]
> Dans les blocs ci-dessous, remplace `<MA_BRANCHE>` par `dev/frontend` (Kael) ou `dev/reda` (Reda).

### A. Démarrer une session & récupérer le code de l'autre (Sync `dev/shared` → `<MA_BRANCHE>`)

À exécuter avant de commencer une nouvelle tâche pour récupérer les dernières avancées publiées sur `dev/shared` :

**Windows (PowerShell) :**
```powershell
git checkout -- next-env.d.ts tsconfig.json; git fetch origin; git checkout <MA_BRANCHE>; git merge origin/dev/shared
```

**macOS / Linux (Bash/Zsh) :**
```bash
git checkout -- next-env.d.ts tsconfig.json && git fetch origin && git checkout <MA_BRANCHE> && git merge origin/dev/shared
```

Si `dev/shared` contenait de nouveaux commits et que le merge a modifié des fichiers, exécuter `bun install --frozen-lockfile` (si `package.json`/`bun.lock` a changé) puis `bun run typecheck; bun test`.

---

### B. Partager son code terminé avec l'autre (`<MA_BRANCHE>` → `dev/shared`)

**Windows (PowerShell) :**
```powershell
# 1. Stopper tout serveur Next.js actif avant le build, puis vérifier la suite complète
bun run typecheck; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; bun run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; bun test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; bun run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# 2. Nettoyer les fichiers générés Next.js, commettre et pousser sa branche personnelle
git checkout -- next-env.d.ts tsconfig.json; git add -A; git commit -m "feat(scope): description claire"; git push -u origin <MA_BRANCHE>

# 3. Intégrer dans dev/shared sans réécrire l'historique
git fetch origin; git checkout dev/shared; git pull --ff-only origin dev/shared; git merge --no-ff <MA_BRANCHE> -m "merge: <MA_BRANCHE> into dev/shared"

# 4. Re-vérifier si des commits de l'autre développeur étaient présents, puis pousser dev/shared
bun run typecheck; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; bun test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; git push -u origin dev/shared

# 5. Revenir proprement sur sa branche personnelle
git checkout <MA_BRANCHE>; git checkout -- next-env.d.ts tsconfig.json; git status --short
```

**macOS / Linux (Bash/Zsh) :**
```bash
bun run typecheck && bun run lint && bun test && bun run build && \
git checkout -- next-env.d.ts tsconfig.json && git add -A && git commit -m "feat(scope): description claire" && git push -u origin <MA_BRANCHE> && \
git fetch origin && git checkout dev/shared && git pull --ff-only origin dev/shared && git merge --no-ff <MA_BRANCHE> -m "merge: <MA_BRANCHE> into dev/shared" && \
bun run typecheck && bun test && git push -u origin dev/shared && \
git checkout <MA_BRANCHE> && git checkout -- next-env.d.ts tsconfig.json && git status --short
```

*(Option alternative : pousser `<MA_BRANCHE>` sur `origin` et ouvrir une Pull Request GitHub `<MA_BRANCHE> → dev/shared`.)*

---

### C. Préparer la mise en production (`dev/shared` → `main`)

Ne jamais fusionner dans `main` unilatéralement. Quand Kael **et** Reda ont validé `dev/shared` :

1. Vérifier que les deux développeurs ont bien mergé leur travail dans `dev/shared`.
2. Exécuter la suite complète sur `dev/shared` (`bun run typecheck`, `bun run lint`, `bun test`, `bun run build`) + contrôle visuel clair/sombre FR/EN.
3. Ouvrir une **Pull Request sur GitHub** : base `main` ← compare `dev/shared`.
4. Mettre à jour `HANDOFF.md` si l'architecture ou le statut des variables d'environnement évolue.

---

## 4. Frontières de Fichiers & Résolution des Conflits

Pour minimiser les conflits lors des fusions vers `dev/shared` :

| Zone du dépôt | Responsable principal | Règles pour l'autre développeur / agent |
|---|---|---|
| `components/**`, `app/**/page.tsx`, `app/**/loading.tsx`, `app/globals.css`, `lib/design/**` | **Kael (`dev/frontend`)** | Respecter la frontière unique `getApiClient()` — ne jamais importer `pg`, `firebase-admin` ou `fetch('/api/...')` dans l'UI. |
| `src/**`, `app/api/**`, `drizzle.config.*`, migrations SQL | **Reda (`dev/reda`)** | Conserver la compatibilité du contrat HTTP avec `lib/api/http-client.ts` et les tests `driver-http-contract.test.ts` / `http-api-client.test.ts`. |
| `lib/api/types.ts`, `lib/api/http-client.ts`, `lib/mock/mock-client.ts` | **Contrat partagé** | Tout nouvel endpoint HTTP ou champ de payload doit être ajouté en miroir dans `types.ts`, `http-client.ts` et `mock-client.ts`. |
| `lib/i18n/fr.ts`, `lib/i18n/en.ts` | **Contrat partagé** | `tests/unit/i18n-parity.test.ts` impose des arbres de clés strictement identiques FR/EN sans chaîne vide. |
| `lib/ridemate-rules.ts` | **Règles métier pures** | Garder `isCssdaEmail()`, le modèle 0 \$ (zéro tarif/montant), et les garde-fous Loi 25 intacts. |
| `package.json`, `bun.lock`, `HANDOFF.md` | **Partagé** | En cas de conflit sur `bun.lock`, garder les deux entrées de `package.json` puis régénérer `bun install`. |
| `next-env.d.ts`, `tsconfig.json` | **Généré localement** | Toujours rejeter les diffs auto-générés par `next dev` (`git checkout -- next-env.d.ts tsconfig.json`). |

### Checklist en cas de conflit de merge vers `dev/shared`

1. Lire attentivement les marqueurs `<<<<<<<`, `=======`, `>>>>>>>` dans chaque fichier en conflit (ne jamais écraser aveuglément avec `--ours` ou `--theirs` sur un fichier partagé).
2. Préserver **toutes** les routes, clés i18n, et champs d'interface de chacun des deux côtés.
3. Si `lib/api/types.ts` change, vérifier que `MockApiClient` et `HttpApiClient` implémentent tous les deux l'interface complète.
4. Relancer obligatoirement `bun run typecheck`, `bun run lint`, `bun test` et `bun run build` **avant** de `git commit` et `git push origin dev/shared`.

---

## 5. Prompts Prêts à Donner à Votre Agent IA

Copiez directement l'un de ces prompts à votre agent (sur la machine de Kael ou de Reda) :

- **Pour récupérer le dernier code partagé avant de coder :**  
  > « Lis `docs/GIT-WORKFLOW.md` puis synchronise ma branche personnelle avec `origin/dev/shared` sans perdre mes fichiers locaux, et vérifie `bun test`. »
- **Pour partager votre travail avec l'autre développeur :**  
  > « Lis `docs/GIT-WORKFLOW.md`, lance toute la suite de vérification (`typecheck`, `lint`, `bun test`, `build`), commets mes changements sur ma branche puis intègre-les proprement dans `dev/shared` et pousse sur GitHub sans toucher à `main`. »
- **Si un conflit apparaît :**  
  > « Résous les conflits sur `dev/shared` en suivant la section 4 de `docs/GIT-WORKFLOW.md`, préserve les deux côtés sur les contrats partagés et valide avec `typecheck`, `lint`, `bun test` et `build` avant de pousser `dev/shared`. »
- **Pour préparer la livraison finale :**  
  > « Vérifie que `dev/shared` passe `typecheck`, `lint`, `bun test` et `build`, mets à jour `HANDOFF.md` si besoin, et prépare un résumé prêt pour la Pull Request `dev/shared -> main`. »
