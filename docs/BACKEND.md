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
- `POST /api/auth/login` : connexion ou création par courriel, Google, Apple ou compte pilote. Retourne `{ token, user, blockedUsers }`.
- `GET /api/auth/me` : récupère le profil connecté et la liste des utilisateurs bloqués.
- `PATCH /api/auth/me` : met à jour prénom, école, rôle (`driver` / `passenger` / `both`), préférences et opt-in séquence de bienvenue.
- `DELETE /api/auth/me` : suppression / anonymisation du compte (Loi 25).

### Offres de covoiturage (`/api/offers/*`)
- `GET /api/offers` : liste les offres ouvertes et à venir (auto-expire celles dont `departureTime` est dépassée et masque celles d’utilisateurs bloqués).
  - Query params : `departure`, `destination`, `date` (`YYYY-MM-DD`), ou `mine=1` (auth requise).
- `POST /api/offers` *(auth)* : crée une offre après validation via `validateOfferInput()` et `validatePhotoDataUrl()` (max 400 Ko).
- `PATCH /api/offers/[id]` *(auth, auteur)* : modifie une offre ou change son statut (`open`, `full`).
- `DELETE /api/offers/[id]` *(auth, auteur)* : supprime (soft/hard) une offre.

### Favoris (`/api/favorites`)
- `GET /api/favorites` *(auth)* : retourne `{ offers, favoriteIds }` triés (trajets ouverts à venir en premier).
- `POST /api/favorites` *(auth)* : ajoute ou retire un `offerId` des favoris.

### Messagerie privée (`/api/conversations/*`)
- `GET /api/conversations` *(auth)* : liste les conversations de l’utilisateur avec aperçu du dernier message et métadonnées de l’offre.
- `POST /api/conversations` *(auth)* : crée ou récupère la conversation pour `{ offerId, initialMessage }`. Refuse l’auto-contact, respecte les blocages bilatéraux et applique la limite anti-spam horaire.
- `GET /api/conversations/[id]/messages` *(auth, participant)* : charge les messages du fil.
- `POST /api/conversations/[id]/messages` *(auth, participant)* : envoie un nouveau message.

### Sécurité, Blocages & Signalements (`/api/blocks`, `/api/reports`)
- `GET /api/blocks` / `POST /api/blocks` / `DELETE /api/blocks` *(auth)* : gestion des blocages mutuels.
- `GET /api/reports` *(admin)* : liste les signalements ouverts.
- `POST /api/reports` *(auth)* : crée un signalement (`offer` ou `message`) et retourne la référence de dossier.

### Écoles, Routage & Alertes (`/api/schools`, `/api/routes`, `/api/grounding`, `/api/nurturing`)
- `GET /api/schools` / `POST /api/schools` : liste et ajout d’établissements québécois.
- `POST /api/grounding/school` : vérifie un établissement manquant via recherche / Google Places.
- `GET /api/routes` : calcule les itinéraires réels OSRM (`originLat`, `originLng`, `destLat`, `destLng`), retourne les alternatives, la géométrie GeoJSON `[lng, lat][]` et les durées calibrées Montréal.
- `POST /api/nurturing` : inscrit un étudiant aux alertes de nouveaux départs sur son campus.

---

## 3. Ajouter une nouvelle route API (Checklist)

1. Créer `app/api/<ressource>/route.ts` avec `export const dynamic = 'force-dynamic';`.
2. Vérifier la session via `const authUser = await resolveAuthFromRequest(req);` dès que l’action modifie des données ou accède à des données privées.
3. Valider strictement le payload (types, longueurs max, bornes numériques) en plaçant toute nouvelle règle métier dans `lib/ridemate-rules.ts` + un test unitaire dans `lib/ridemate-rules.test.ts`.
4. Exécuter les requêtes SQL avec Drizzle (requêtes paramétrées uniquement) enveloppées dans `withDbRetry()`.
5. Nettoyer les champs privés avant de renvoyer tout objet utilisateur via `sanitizePublicUser()`.
