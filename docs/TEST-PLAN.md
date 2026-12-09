# Test & Quality Plan — RideMate CSSDA

## 1. Pyramide de Tests Automatisés (`bun test`)

Actuellement **61 tests actifs** (+ 1 suite PostgreSQL live optionnelle gardée par `TEST_DATABASE_URL`) :

### A. Tests Unitaires (`lib/ridemate-rules.test.ts`, `tests/unit/`, `tests/neon-services.test.ts`, `src/db/db-retry.test.ts`)
- **Contrôle d'accès CSSDA** : accepte `@ele.cssda.ca`, `@cssda.ca`, `@ele.cssda.gouv.qc.ca`, `@cssda.gouv.qc.ca` ; rejette Gmail, domaines tiers et sous-domaines usurpés (`@cssda.ca.evil.com`).
- **Règles métier & conduite** : validation d'offres 0 \$, machine à états des réservations, annulation précoce/tardive, avis vérifiés, récurrence DST `America/Toronto`, score de préparation, garde-fous non lucratifs, export CSV/ICS.
- **Sécurité & serveur** : jetons HMAC avec `tokenVersion`, OTP cryptographique + comparaison temps constant, rate limiter glissant, CORS, pagination curseur, OpenAPI 3.1.0, sanitisation PII/Loi 25, retry PostgreSQL, stockage S3 Neon.
- **Parité i18n (`tests/unit/i18n-parity.test.ts`)** : arbres de clés FR/EN strictement identiques, zéro chaîne vide, formatage `America/Toronto`.

### B. Tests d'Intégration & Contrats (`tests/integration/`)
- **`mock-api-client.test.ts`**, **`end-to-end-journeys.test.ts`**, **`driver-e2e-mock.test.ts`** : parcours complets Passager ↔ Conducteur, récurrence, alertes, blocages, export/effacement Loi 25, chaos réseau/hors ligne et migration de store corrompu.
- **`http-api-client.test.ts`** & **`driver-http-contract.test.ts`** : contrats HTTP complets incluant sessions cookies, `editMessage`, `deleteMessage`, `leaveOfferWaitlist`, `retryAfterSeconds` sur `429 otp_cooldown_active` et `POST /api/realtime/conversations/[id]`.
- **`live-postgres.test.ts`** : suite PostgreSQL réelle (verrous `FOR UPDATE`, OTP, DM privacy, realtime auth `403`/`503`) protégée contre l'effacement accidentel d'une base distante (`TEST_DATABASE_URL` requis).

---

## 2. Suite de Vérification Obligatoire

```bash
bun x next typegen   # Types de routes Next.js
bun run typecheck    # tsc --noEmit (0 erreur)
bun run lint         # eslint . (0 erreur, 0 avertissement)
bun test             # 61 pass, 0 fail
npm.cmd run build    # next build standalone (Windows PowerShell)
```

---

## 3. QA Production, Responsive & 10-Point Visual Finish Pass

- **Viewports vérifiés** : Grand écran `1600×1000+`, Desktop `1440×900`, Mobile **`375×812`** (zéro débordement horizontal) et zoom `200 %`.
- **Modes** : Clair (`#F7F8FA`) & Sombre (`#171717`), Français (`fr`) & Anglais (`en`).
- **Vérification Cloudflare Workers + Neon** :
  - `/api/health` (`database: "connected"`), `/og-image.png` + `og:image` pointant vers l'URL publique, 3 photos locales du CFP des Riverains (`200`).
  - `@gmail.com` → `403`, `@ele.cssda.ca` sans clé Resend → `503` sans `previewCode`, compte démo → `200`.
  - Push WebSocket **Neon Realtime** réel (insert, edit `edited_at`, soft-delete `deleted_at`) avec origines autorisées sur la branche Neon `production`.
