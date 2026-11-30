# Guide Backend & Base de données — RideMate Campus

Ce guide reflète exactement les **15 fichiers de routes API présents dans `app/api/`**, le schéma Drizzle actuel (`src/db/schema.ts`), le pool PostgreSQL (`src/db/index.ts`) et les évolutions prévues pour la reconnexion depuis `dev/frontend`.

---

## 1. Base de données PostgreSQL & Drizzle ORM

- **`src/db/index.ts`** : singleton `pg.Pool` sur `global._postgresPool`, configuré pour le scale-to-zero Cloud SQL (`idleTimeoutMillis: 10_000`, `connectionTimeoutMillis: 20_000`, `keepAlive: true`) + wrapper `withDbRetry(operation, maxRetries = 2)` pour les codes transitoires (`57P01`, `57P02`, `57P03`, `08000`, `08003`, `08006`, `ECONNRESET`).
- **Tables actuelles (`src/db/schema.ts`)** : `schools`, `users`, `offers`, `conversations`, `messages`, `favorites`, `blocks`, `reports`, `nurturingLeads`.
- **Évolutions cibles pour la reconnexion Backend** : voir [docs/DATA-MODEL.md](DATA-MODEL.md) et [HANDOFF.md](../HANDOFF.md) (ajout des tables `bookings` et `driver_reviews`, colonnes véhicule/bio/récurrence).

---

## 2. Inventaire Exact des 15 Routes API (`app/api/**`)

Toutes les routes authentifiées attendent `Authorization: Bearer <token>` (jeton HMAC `rm_...` 7 jours ou Firebase ID token vérifié par `src/lib/auth-server.ts`).

### Authentification & Profil
- **`GET /api/auth/me`** *(auth)* : retourne `{ user, schools, blockedUsers }`.
- **`PATCH /api/auth/me`** *(auth)* : met à jour `{ firstName?, schoolId?, commuteRole?, nurturingOptIn? }`. Retourne `{ user }`.
- **`DELETE /api/auth/me`** *(auth)* : soft-delete des offres de l'utilisateur et anonymisation Loi 25 (`{ deleted: true }`).
- **`POST /api/auth/school-verify`** *(public)* :
  - `action: 'pilot'` : connexion instantanée du compte pilote `alex.roy@umontreal.ca` → `{ token, user }`.
  - `action: 'request'` : envoie un code 6 chiffres (TTL 15 min) pour `{ email, firstName?, schoolId?, commuteRole?, nurturingOptIn?, locale? }`.
  - `action: 'confirm'` : valide `{ email, code }` et retourne `{ token, user }`. *(Note : à étendre pour accepter également `action: 'verify'` lors de la reconnexion.)*

### Offres de covoiturage
- **`GET /api/offers`** *(auth optionnelle)* : liste publique filtrable (`?departure=&destination=&date=YYYY-MM-DD`, auto-expiration + filtrage blocages bilatéraux) ou offres personnelles (`?mine=1`, auth requise).
- **`POST /api/offers`** *(auth)* : crée une offre après `validateOfferInput()` et `validatePhotoDataUrl()`.
- **`GET /api/offers/[id]`** *(public)* : retourne une offre unique (`404` si supprimée).
- **`PATCH /api/offers/[id]`** *(auth, auteur/admin)* : bascule rapide `status: 'open' | 'full'` ou édition complète.
- **`DELETE /api/offers/[id]`** *(auth, auteur/admin)* : soft-delete (`status = 'deleted'`).

### Favoris
- **`GET /api/favorites`** *(auth)* : retourne `{ favoriteIds, offers }` triés via `sortFavoriteOffers()`.
- **`POST /api/favorites`** *(auth)* : ajoute `{ offerId }` (`201 { saved: true, offerId }`).
- **`DELETE /api/favorites?offerId=<id>`** *(auth)* : retire des favoris (`200 { saved: false, offerId }`).

### Messagerie privée
- **`GET /api/conversations`** *(auth)* : liste les fils triés par dernier message avec `peer` sanitisé, `offer` et `isBlocked`.
- **`POST /api/conversations`** *(auth)* : crée/récupère la conversation pour `{ offerId, initialMessage? }` (applique `canStartConversation()` : anti auto-contact, blocage bilatéral, limite 5 nouveaux fils/heure).
- **`GET /api/conversations/[id]/messages`** *(auth, participant)* : retourne `{ isBlocked, messages }`.
- **`POST /api/conversations/[id]/messages`** *(auth, participant)* : envoie `{ body }` (1–1000 car., bloqué si `isBlocked`).

### Sécurité, Blocages & Modération
- **`POST /api/blocks`** *(auth)* : bloque `{ blockedId }`. *(Les utilisateurs bloqués sont lus via `GET /api/auth/me`.)*
- **`DELETE /api/blocks?blockedId=<id>`** *(auth)* : débloque un utilisateur.
- **`GET /api/reports`** *(admin)* : liste les signalements (`{ reports }`).
- **`POST /api/reports`** *(auth)* : crée un signalement `{ targetType, targetId, reason, details? }`.
- **`PATCH /api/reports`** *(admin)* : met à jour `{ id, status: 'reviewed' | 'resolved' }`.

### Écoles, Routage, Alertes & Grounding IA
- **`GET /api/schools`** *(public)* : liste les établissements enregistrés (`{ schools }`).
- **`POST /api/schools/verify`** *(public)* : `action: 'search'` (DB + Google Places Text Search) et `action: 'register'` (enregistrement idempotent).
- **`POST /api/routes/plan`** *(public)* : calcule un itinéraire réel `{ originLabel?, destinationLabel?, originLat?, originLng?, destinationLat?, destinationLng? }` via OSRM (+ calibration Montréal), fallback Google Routes v2, fallback estimé Haversine.
- **`GET /api/nurturing?locale=`** & **`POST /api/nurturing`** : séquence d'alertes campus (Jour 0 / +2 / +5 / +10).
- **`POST /api/grounding/campus-info`** *(Gemini Search Grounding)* : infos trafic corridor (`mode: 'transit'`) ou règles covoiturage Québec (`mode: 'rules'`).
- **`POST /api/grounding/meeting-spots`** *(Gemini Maps Grounding)* : suggestions de points de rencontre publics près de `location`.

---

## 3. Variables d'environnement complètes

- **Mode Frontend Mock (défaut sur `dev/frontend`)** : aucune variable requise (`NEXT_PUBLIC_USE_MOCK_DATA` vaut `true` par défaut).
- **Mode Backend réel (`NEXT_PUBLIC_USE_MOCK_DATA=false`)** : `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SESSION_SIGNING_SECRET`, `NEXT_PUBLIC_FIREBASE_*`, `FIREBASE_ADMIN_*`, et optionnellement `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, `GOOGLE_MAPS_API_KEY`, `GEMINI_API_KEY`.
