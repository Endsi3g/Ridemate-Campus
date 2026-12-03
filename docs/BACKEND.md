# Guide Backend & Base de données — RideMate Campus

Ce guide détaille l’ensemble du backend Next.js (`app/api/*`), le schéma relationnel Drizzle (`src/db/schema.ts`), la gestion du pool PostgreSQL (`src/db/index.ts`) et les bonnes pratiques pour ajouter de nouvelles routes.

---

## 1. Base de données PostgreSQL & Drizzle ORM

### Configuration du pool (`src/db/index.ts`)
Le projet se connecte à PostgreSQL (Cloud SQL) via `pg.Pool` avec des réglages pensés pour le **scale-to-zero** :
- `idleTimeoutMillis: 10_000` : ferme proprement les connexions inactives avant que le serveur SQL ne se mette en veille.
- `connectionTimeoutMillis: 20_000` : laisse le temps au réveil à froid d’une instance Cloud SQL.
- `keepAlive: true` & `allowExitOnIdle: true`.
- **`withDbRetry(operation, maxRetries = 2)`** : intercepte les codes PostgreSQL transitoires (`57P01`, `57P02`, `57P03`, `08000`, `08003`, `08006`) et les coupures de socket (`Connection terminated unexpectedly`, `ECONNRESET`), puis relance la requête automatiquement après un court délai progressif.

> **Règle de contribution** : enveloppez toute nouvelle requête critique de lecture/écriture dans `withDbRetry(() => ...)` pour garantir une résilience complète après inactivité.

### Tables relationnelles (`src/db/schema.ts`)

| Table | Rôle principal | Colonnes clés |
|---|---|---|
| `schools` | Universités, cégeps et CFP | `id`, `name`, `emailDomains`, `campusLocation`, `lat`, `lng`, `googlePlaceId`, `verifiedByGoogle`, `institutionType` |
| `users` | Comptes étudiants & admin | `id`, `uid` (unique), `schoolEmail`, `firstName`, `schoolId`, `role`, `authProvider`, `commuteRole`, `emailVerified`, `deletedAt` |
| `offers` | Offres de covoiturage | `id`, `authorId`, `departure`, `destination`, `departureLat/Lng`, `destinationLat/Lng`, `departureTime`, `seats`, `vehicleModel`, `vehicleColor`, `ridePreferences`, `photoUrl`, `status` |
| `conversations` | Fils privés liés à une offre | `id`, `offerId`, `initiatorId` (index unique `offerId + initiatorId`) |
| `messages` | Messages privés | `id`, `conversationId`, `senderId`, `body`, `emailNotified`, `sentAt` |
| `favorites` | Trajets mis en favoris | `id`, `userId`, `offerId` (index unique `userId + offerId`) |
| `blocks` | Blocages bilatéraux | `id`, `authorId`, `blockedId` (index unique `authorId + blockedId`) |
| `reports` | Signalements sécurité | `id`, `authorId`, `targetType` (`offer` \| `message`), `targetId`, `reason`, `details`, `status` |
| `nurturingLeads` | Alertes trajets campus | `id`, `email` (unique), `firstName`, `schoolName`, `commuteRole`, `locale`, `sequenceStep` |

### Mise à jour du schéma
1. Modifier `src/db/schema.ts`.
2. Appliquer la migration Drizzle avec `src/db/drizzle.config.ts` (ou l’outil dédié Cloud SQL dans l’environnement).
3. Mettre à jour les types partagés dans `components/types.ts` si la forme JSON change.

---

## 2. Référence complète des endpoints API (`/app/api/*`)

Toutes les routes authentifiées attendent un en-tête :
```http
Authorization: Bearer <token>
```

### Authentification & Profil (`/api/auth/*`)
- `POST /api/auth/login` : connexion ou création par courriel (OTP 6 chiffres), Google/Apple (`idToken` Firebase) ou compte pilote (`provider: 'pilot'`). Retourne `{ token, user, blockedUsers }` (ou `{ ok: true, codeSent: true, isCampusDomain }` à l'étape demande de code).
- `POST /api/auth/school-verify` : flux historique OTP (`action: 'pilot' | 'request' | 'confirm'`).
- `GET /api/auth/me` : récupère le profil connecté, la liste des écoles et les utilisateurs bloqués.
- `PATCH /api/auth/me` : met à jour prénom, école (vérifiée en base), rôle (`driver` / `passenger` / `both`) et opt-in séquence de bienvenue.
- `DELETE /api/auth/me` : suppression / anonymisation transactionnelle du compte (Loi 25).

### Offres de covoiturage (`/api/offers/*`)
- `GET /api/offers` : liste les offres ouvertes et à venir (auto-expire celles dont `departureTime` est dépassée et masque celles d’utilisateurs bloqués). Retourne `{ offers, nextCursor, hasMore }`.
  - Query params : `departure`, `destination`, `date` (`YYYY-MM-DD`), `cursor`, `limit` (`1..50`, défaut `20`), ou `mine=1` (auth requise).
- `GET /api/offers/[id]` : détail d’une offre (masquée si l’auteur est bloqué).
- `POST /api/offers` *(auth)* : crée une offre après validation via `validateOfferInput()` et `validatePhotoDataUrl()` (max 400 Ko).
- `PATCH /api/offers/[id]` *(auth, auteur)* : modifie une offre ou change son statut (`open`, `full`).
- `DELETE /api/offers/[id]` *(auth, auteur)* : supprime (soft-delete) une offre.

### Favoris (`/api/favorites`)
- `GET /api/favorites` *(auth)* : retourne `{ offers, favoriteIds }` triés (trajets ouverts à venir en premier).
- `POST /api/favorites` *(auth)* : ajoute un `offerId` aux favoris (ou bascule avec `{ offerId, action: 'toggle' }`).
- `DELETE /api/favorites?offerId=...` *(auth)* : retire une offre des favoris.

### Messagerie privée (`/api/conversations/*`)
- `GET /api/conversations` *(auth)* : liste les conversations de l’utilisateur avec aperçu du dernier message et métadonnées de l’offre (`{ conversations, nextCursor, hasMore }`, query params optionnels `cursor` et `limit`).
- `POST /api/conversations` *(auth)* : crée ou récupère la conversation pour `{ offerId, initialMessage }`. Refuse l’auto-contact, respecte les blocages bilatéraux et applique la limite anti-spam horaire.
- `GET /api/conversations/[id]/messages` *(auth, participant)* : charge les messages du fil.
- `POST /api/conversations/[id]/messages` *(auth, participant)* : envoie un nouveau message.

### Sécurité, Blocages & Signalements (`/api/blocks`, `/api/reports`)
- `GET /api/blocks` / `POST /api/blocks` / `DELETE /api/blocks?blockedId=...` *(auth)* : gestion des blocages mutuels.
- `GET /api/reports` / `PATCH /api/reports` *(admin)* : liste et met à jour les signalements.
- `POST /api/reports` *(auth)* : crée un signalement (`offer` ou `message`) et retourne `{ caseReference, report }`.

### Écoles, Routage, Santé & OpenAPI
- `GET /api/schools` : liste les établissements CSSDA classés par catégorie (`secondary`, `cfp`, `cea`), avec support `?category=...` et `?locale=fr|en`. L'ajout d'autres établissements externes est désactivé (`403 school_creation_disabled` sur `POST /api/schools` et `POST /api/schools/verify` `action: 'register'`).
- `POST /api/grounding/school` : vérifie un établissement manquant via base locale / Gemini Grounding.
- `GET /api/routes` (`originLat`, `originLng`, `destLat`, `destLng`) & `POST /api/routes/plan` : calcule les itinéraires réels OSRM, alternatives GeoJSON `[lng, lat][]` et durées calibrées Montréal.
- `GET /api/nurturing` / `POST /api/nurturing` : séquence d’alertes de nouveaux départs sur le campus.
- `GET /api/health` : sonde PostgreSQL enrichie (`200` ou `503`) retournant `{ ok, status, db, dbLatencyMs, uptimeSeconds, timestamp }` avec `Cache-Control: no-store`.
- `GET /api/openapi.json` : spécification OpenAPI 3.1 pour les frontends externes (`CORS_ALLOWED_ORIGINS`, `X-Request-ID`, `X-RateLimit-*` configurés dans `middleware.ts`).

### Sécurité, Observabilité & Performance (Leviers transverses)
- **Rate Limiting (`src/lib/rate-limiter.ts` + `middleware.ts`)** : fenêtre glissante protégeant `/api/*` (`120/min/IP`), `/api/auth/login` (`10/min/IP`), envoi OTP (`5/10min/email`), création d'offres (`10/h/user`) et signalements (`3/h/user`) avec en-têtes `Retry-After` / `X-RateLimit-Remaining`.
- **Validation Zod centralisée (`src/lib/validate.ts`)** : helper `parseJsonBody()` garantissant des réponses `400` uniformes avec `errors` par champ.
- **Traçabilité & Logging (`src/lib/logger.ts` + `middleware.ts`)** : en-tête `X-Request-ID` injecté sur chaque requête/réponse API et logs structurés JSON.
- **Index PostgreSQL & Cache HTTP** : index dédiés sur `users`, `offers`, `messages`, `reports` (`src/db/schema.ts`), et `Cache-Control` sur `/api/schools` et `/api/openapi.json`.

---

## 3. Développement local & Tests

```bash
docker compose up -d postgres
npm run db:push
npm test
npm run test:api
```

---

## 4. Ajouter une nouvelle route API (Checklist)

1. Créer `app/api/<ressource>/route.ts` avec `export const dynamic = 'force-dynamic';`.
2. Vérifier la session via `const authUser = await resolveAuthFromRequest(req);` dès que l’action modifie des données ou accède à des données privées.
3. Valider strictement le payload via `parseJsonBody()` et un schéma Zod (`src/lib/validate.ts`), et placer les règles métier pures dans `lib/ridemate-rules.ts` + un test unitaire dans `lib/ridemate-rules.test.ts`.
4. Exécuter les requêtes SQL avec Drizzle (requêtes paramétrées uniquement) enveloppées dans `withDbRetry()`.
5. Logger les erreurs avec `logger.error(..., { requestId: getRequestId(req) })` (`src/lib/logger.ts`) et nettoyer les champs privés via `sanitizePublicUser()`.
