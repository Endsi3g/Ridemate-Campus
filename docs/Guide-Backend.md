# Comprendre le Backend — RideMate Campus (CSSDA)

Ce document explique **simplement et concrètement** comment fonctionne l'arrière-plan (*backend*) de **RideMate Campus**, même sans connaître tous les détails techniques du code.

> Pour un résumé technique court, voir aussi [docs/BACKEND.md](BACKEND.md) et [docs/DATA-MODEL.md](DATA-MODEL.md).

---

## 1. L'idée générale en 30 secondes

L'application fonctionne en deux modes possibles grâce à un point d'entrée unique côté client (`RideMateApiClient` dans `lib/api/client.ts`) :

1. **Mode démo / hors ligne (`NEXT_PUBLIC_USE_MOCK_DATA=true`)** : les données restent dans le navigateur (`localStorage`, clé `ridemate_mock_store_v5`). Le serveur n'est pas sollicité.
2. **Mode réel connecté (`NEXT_PUBLIC_USE_MOCK_DATA=false`)** : l'interface parle aux routes API Next.js (`app/api/...`), qui lisent et écrivent dans **PostgreSQL**.

En production (sur **PlanetHoster N0C**, **Docker**, **Neon** ou **Cloudflare Workers**), l'application tourne en **mode réel** via le serveur Node.js (`server.js` ou `next start`).

---

## 2. Que se passe-t-il quand un utilisateur clique dans l'app ?

Voici le trajet complet d'une action (ex. *réserver une place* ou *modifier son profil*) :

```text
[Navigateur / Mobile]
        │
        ▼  1. Requête HTTP(S) vers /api/... (avec cookie rm_session ou Bearer)
[middleware.ts]
        │  • Ajoute un identifiant unique de requête (X-Request-ID)
        │  • Applique les en-têtes CORS et de sécurité (CSP, HSTS, X-Frame-Options)
        │  • Vérifie le quota de requêtes (rate-limit.ts) -> sinon erreur 429
        ▼
[Route API : app/api/.../route.ts]
        │  • Vérifie l'identité de l'utilisateur (resolveAuthFromRequest)
        │  • Valide les données reçues avec Zod (ex. pas de champ invalide)
        ▼
[Logique métier & accès DB]
        │  • Règles pures partagées (lib/ridemate-rules.ts)
        │  • Fonctions de sécurité / auth / courriel / stockage (src/lib/*)
        │  • Requêtes SQL typées via Drizzle ORM (src/db/repository.ts)
        ▼
[PostgreSQL]  (18 tables décrites dans src/db/schema.ts)
        │
        ▼  2. Réponse JSON propre (jamais de mot de passe, secret ou code OTP secret)
[Navigateur]
```

---

## 3. Les dossiers importants du backend

| Où regarder | À quoi ça sert |
|---|---|
| `server.js` | Point de démarrage Node.js utilisé sur PlanetHoster N0C (charge `.env.production`, `.env.local`, `.env`). |
| `middleware.ts` | "Vigile" à l'entrée : limite les abus (anti-spam), gère le CORS et les en-têtes de sécurité. |
| `app/api/` | Toutes les **URL d'API** appelées par le site (connexion, trajets, réservations, messages, admin, santé, etc.). |
| `src/db/schema.ts` | Le **plan officiel des 18 tables** PostgreSQL (colonnes, relations, index). |
| `src/db/index.ts` | La connexion à PostgreSQL (avec reconnexion automatique `withDbRetry()` en cas de coupure temporaire). |
| `src/db/repository.ts` | Les fonctions prêtes à l'emploi pour lire/écrire les trajets, favoris, blocages, signalements et faire la maintenance. |
| `drizzle/` | Les fichiers SQL de migration (`0000_...`, `0001_...`, `0002_chief_venus.sql`) qui créent ou mettent à jour les tables. |
| `src/lib/auth-server.ts` & `auth-flows.ts` | Tout ce qui concerne les sessions, cookies, codes OTP à 6 chiffres et droits d'accès (`student` / `admin`). |
| `src/lib/mailer.ts` & `smtp-client.ts` | Envoi des courriels (API **Resend** en priorité, sinon **SMTP natif** PlanetHoster/serveur mail, sinon log en dev). |
| `src/lib/neon-storage.ts` | Envoi et lecture des images (S3 / Neon Object Storage, ou **dossier local `./uploads`** sur N0C). |
| `src/lib/logger.ts` | Journaux serveur en JSON qui masquent automatiquement (`[REDACTED]`) les courriels, jetons, mots de passe et codes OTP. |
| `lib/ridemate-rules.ts` | Règles métier partagées entre front et back (domaines CSSDA, 0 $, statut des trajets, confidentialité Loi 25). |

---

## 4. Comment fonctionne la connexion & la sécurité ?

### A. Qui a le droit de s'inscrire ?
RideMate Campus est un réseau scolaire fermé du **CSSDA**.
Dans `lib/ridemate-rules.ts` et `src/lib/auth-flows.ts`, le serveur accepte uniquement 4 domaines courriel :
- `@ele.cssda.ca`
- `@cssda.ca`
- `@ele.cssda.gouv.qc.ca`
- `@cssda.gouv.qc.ca`

Toute autre adresse reçoit immédiatement une erreur `403 cssda_domain_required`. Les connexions Google/Apple OAuth génériques sont volontairement désactivées (`403 oauth_provider_disabled`).

### B. Comment fonctionne le code de connexion (OTP à 6 chiffres) ?
1. L'utilisateur saisit son courriel CSSDA (`POST /api/auth/login` ou `POST /api/auth/school-verify`).
2. Le backend vérifie un **délai anti-spam de 45 secondes** entre deux demandes pour la même personne (`429 otp_cooldown_active`).
3. Il génère un code cryptographique aléatoire à 6 chiffres, le **hache en HMAC-SHA256** (le code en clair n'est **jamais** stocké en base) avec une expiration de **15 minutes**, puis l'envoie par courriel.
4. L'utilisateur renvoie le code :
   - Maximum **5 essais** autorisés par code (`verification_attempts`).
   - En cas de succès, la session démarre.

### C. Comment la session reste-t-elle sécurisée ?
- Le serveur signe un jeton `rm_...` valable **7 jours** avec `SESSION_SIGNING_SECRET` (minimum 32 caractères exigés en production).
- Il le place dans un **cookie `HttpOnly`** nommé `rm_session` (inaccessible au JavaScript malveillant) et l'accepte aussi en en-tête `Authorization: Bearer ...`.
- Chaque utilisateur a un compteur `tokenVersion` en base : lors d'une déconnexion (`POST /api/auth/logout`) ou suppression de compte, `tokenVersion` augmente, ce qui **invalide instantanément** tous les anciens jetons encore en circulation.

### D. Protection contre les attaques par force brute (`middleware.ts` & `rate-limit.ts`)
Le backend classe chaque appel dans un quota par IP et par minute :
- **`auth`** (`/api/auth/login`, `/api/auth/school-verify`, `POST /api/nurturing`) : **15 requêtes / min**
- **`grounding`** (`/api/grounding/...`, IA Gemini) : **20 requêtes / min**
- **`routing`** (`/api/routes/...`, calcul d'itinéraire) : **30 requêtes / min**
- **`mutation`** (tous les `POST`, `PATCH`, `PUT`, `DELETE` API) : **60 requêtes / min**
- **`default`** (`GET` de lecture) : **600 requêtes / min** *(élevé pour que plusieurs utilisateurs connectés sur le même Wi-Fi ne soient pas bloqués)*.

---

## 5. La base de données PostgreSQL (les 18 tables)

Le schéma (`src/db/schema.ts`) est géré avec **Drizzle ORM** et stocke toutes les dates avec fuseau horaire (`timestamptz`). On peut regrouper les 18 tables en **5 familles simples** :

### 1. Identité, Écoles & Approbation
- **`schools`** : les 20 établissements du CSSDA (nom, ville, coordonnées GPS, domaines autorisés, type secondaire/CFP/CEA).
- **`users`** : les comptes membres (nom, prénom, courriel, rôle `student`/`admin`, statut d'approbation compte & conducteur, infos véhicule, plaque, 4 réglages de confidentialité Loi 25, avatar/bannière, code OTP haché, `tokenVersion`, `deletedAt`).
- **`nurturing_leads`** : suivi d'inscription / séquence courriel d'accueil CSSDA.

### 2. Trajets, Réservations & Liste d'attente
- **`offers`** : annonces de covoiturage **à 0 $** (`cost_share_mode = 'free'`), départ, destination, coordonnées, heure, places restantes (`seats`) et initiales (`initial_seats`), option non-fumeur (`non_smoking`), phase du trajet (`trip_phase`), récurrence/série (`series_id`).
- **`bookings`** : réservations de places entre un passager et un conducteur (`pending`, `accepted`, `declined`, `cancelled`, `completed`, `expired`). Un index unique partiel garantit qu'un même passager ne peut pas avoir deux réservations actives simultanées sur le même trajet.
- **`offer_waitlist`** : file d'attente lorsque le trajet est complet (`waiting`, `promoted`, `expired`).

### 3. Messagerie & Réputation
- **`conversations`** : fils de discussion liés à un trajet entre un membre et le conducteur.
- **`messages`** : messages texte ou notifications système (`system_booking`), accusé de lecture (`read_at`), édition (`edited_at`) et suppression douce (`deleted_at`).
- **`driver_reviews`** & **`passenger_reviews`** : avis vérifiés publiés **uniquement après un trajet complété**, avec réponse possible du conducteur.

### 4. Sécurité, Modération & Préférences
- **`blocks`** : blocages entre deux utilisateurs (les trajets et messages de la personne bloquée disparaissent des deux côtés).
- **`reports`** : signalements envoyés à la modération (`case_ref`, cible, motif, statut).
- **`favorites`** : trajets mis en favoris.
- **`corridor_alerts`** : alertes enregistrées pour être averti sur un corridor départ → arrivée.

### 5. Suite Conducteur avancée
- **`ride_templates`** : modèles de trajets réutilisables.
- **`regular_riders`** : passagers habituels d'un conducteur.
- **`driver_ledger_entries`** : historique d'impact et trajets effectués (toujours à 0 $).
- **`driver_mutation_receipts`** : clé d'idempotence pour éviter qu'une action envoyée deux fois (connexion instable) soit exécutée deux fois.

---

## 6. Comment le backend gère les cas critiques

### Éviter la surréservation ("2 personnes prennent la dernière place en même temps")
Lorsqu'un conducteur accepte une demande (`PATCH /api/bookings/[id]`), qu'un passager réserve instantanément (`POST /api/offers/[id]/reserve`), ou qu'une personne en liste d'attente est promue :
1. Le backend ouvre une **transaction SQL** et pose un verrou **`SELECT ... FOR UPDATE`** sur la ligne du trajet (`offers`) et de la réservation.
2. Personne d'autre ne peut modifier ce trajet tant que la transaction n'est pas terminée.
3. Les places sont décrémentées exactement une fois ; si `seats` tombe à `0`, le statut passe automatiquement à `full`.
4. Si une réservation acceptée est annulée ensuite, les places sont **restituées** et le trajet repasse de `full` à `open`. Si l'annulation a lieu à `120 minutes` ou moins du départ, elle est marquée `late` (`cancellation_kind`).

### Protection de la vie privée (Loi 25 Québec)
Le backend applique côté serveur les 4 choix de confidentialité de l'utilisateur (`users`), sans faire confiance au navigateur :
- `showSchoolOnProfile = false` : le nom de l'école est masqué sur les fiches publiques.
- `hideAvatarPublicly = true` : la photo de profil n'est pas renvoyée publiquement.
- `allowDirectMessages = false` : bloque les nouveaux messages privés (y compris les suivis sans réservation acceptée).
- `sameSchoolOnly = true` : limite l'interaction aux membres de la même école.

De plus :
- `sanitizePublicUser()` retire systématiquement le courriel, le `uid` interne, le hash OTP et les données sensibles avant toute réponse publique.
- `GET /api/auth/me/export` génère une archive JSON complète des données personnelles.
- `DELETE /api/auth/me` exécute un **effacement transactionnel** : annule les réservations actives (en rendant les places), retire les trajets ouverts, anonymise le profil et invalide la session.

---

## 7. Services annexes (Courriels, Images, Cartes, Maintenance Cron)

### Envoi de courriels (`src/lib/mailer.ts` & `src/lib/smtp-client.ts`)
Le serveur choisit automatiquement le meilleur canal configuré dans `.env` :
1. **Resend** si `RESEND_API_KEY` est défini (appel HTTPS à l'API Resend).
2. **SMTP natif** si `SMTP_HOST` est défini (connexion directe `SMTP` / `SMTPS 465` / `STARTTLS 587`, pratique avec la messagerie PlanetHoster N0C sans installer de paquet externe).
3. **Log développement** si aucun des deux n'est configuré (permet de tester localement sans vrai serveur mail ; en production, `validateProductionEnv()` signale un avertissement).

### Stockage des photos & bannières (`/api/storage/uploads`)
Formats acceptés : **JPEG, PNG, WebP** (maximum **2 Mo**). Deux moteurs sont supportés via `src/lib/neon-storage.ts` :
1. **Stockage objet S3 / Neon / R2** si `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` et `AWS_ENDPOINT_URL_S3` sont définis (URL signées temporaires).
2. **Stockage disque local** par défaut sous Node.js (dossier `STORAGE_LOCAL_DIR` ou `./uploads`) : l'image est écrite sur le disque du serveur (ex. sur PlanetHoster N0C) et servie via `/api/storage/uploads?key=...&raw=1`, avec vérification stricte qu'un utilisateur ne peut supprimer que ses propres fichiers.

### Cartes & itinéraires (`/api/routes` & `/api/routes/plan`)
Le service `src/lib/routing-service.ts` calcule les distances, temps estimés ajustés au trafic montréalais et tracés via **OSRM** (avec repli mathématique Haversine si OSRM est momentanément indisponible).

### Santé du serveur & Maintenance automatique
- **`GET /api/health`** : indique si le serveur tourne, si PostgreSQL répond (`latencyMs`), quel driver de stockage (`s3`/`local`) et quel canal mail (`resend`/`smtp`/`dev_log`) sont actifs, ainsi qu'un résumé `configReadiness` (vérifiant par exemple que `SESSION_SIGNING_SECRET` fait bien ≥ 32 caractères et que `ALLOW_PILOT_LOGIN` est désactivé en production).
- **`POST /api/admin/maintenance`** : tâche de nettoyage idempotente (`runBackendMaintenance`) exécutable par un admin ou par une **tâche Cron PlanetHoster N0C** avec le secret `CRON_SECRET` (`x-cron-secret`). Elle passe automatiquement les trajets dépassés à `expired`, expire les demandes/listes d'attente obsolètes liées et purge les vieux codes OTP expirés.

---

## 8. Liste complète des routes API (`app/api/`)

| Groupe | Routes principales | Rôle |
|---|---|---|
| **Système & Doc** | `GET /api/health`, `GET /api/openapi.json` | Santé du backend/DB et spécification OpenAPI 3.1. |
| **Authentification** | `POST /api/auth/login`, `POST /api/auth/school-verify`, `POST /api/auth/logout` | Connexion CSSDA par code OTP, connexion pilote (dev uniquement), déconnexion sécurisée. |
| **Compte & Loi 25** | `GET/PATCH/DELETE /api/auth/me`, `GET /api/auth/me/export` | Profil, véhicule, paramètres de confidentialité, export JSON et suppression Loi 25. |
| **Administration** | `GET/POST /api/admin/members`, `PATCH /api/admin/members/[id]`, `POST /api/admin/maintenance` | Pré-autorisation/validation des comptes et conducteurs CSSDA, maintenance cron DB. |
| **Écoles** | `GET/POST /api/schools`, `POST /api/schools/verify` | Liste des 20 écoles CSSDA et vérification/recherche (ajout externe fermé). |
| **Trajets & Places** | `GET/POST /api/offers`, `GET/PATCH/DELETE /api/offers/[id]`, `GET/POST/DELETE /api/offers/[id]/reserve` | Publication, recherche filtrée, gestion des places et réservation instantanée. |
| **Réservations** | `GET/POST /api/bookings`, `PATCH /api/bookings/[id]` | Demander une place, accepter, refuser, annuler ou marquer un trajet complété. |
| **Suite Conducteur** | `/api/driver/readiness`, `templates`, `demand`, `ledger`, `regulars`, `series/[seriesId]`, `reviews/passenger`, `reviews/reply`, `offers/[id]/waitlist\|boarding\|broadcast\|trip-phase` | Outils conducteur : score de préparation, modèles, séries récurrentes, liste d'attente, embarquement, suivi en direct, carnet 0 $. |
| **Profils Conducteurs** | `GET /api/drivers/[id]`, `POST /api/drivers/[id]/reviews` | Fiche publique conducteur (filtrée Loi 25) et dépôt d'avis vérifié. |
| **Messagerie** | `GET/POST /api/conversations`, `/api/conversations/[id]/messages`, `.../[messageId]`, `.../read` | Chat lié aux trajets, édition, suppression douce et accusés de lecture. |
| **Temps réel** | `POST /api/realtime/offers`, `POST /api/realtime/conversations/[id]` | Scelle les requêtes WebSocket Neon Realtime pour les flux en direct. |
| **Sécurité & Extras** | `/api/favorites`, `/api/blocks`, `/api/reports`, `/api/corridor-alerts`, `/api/nurturing` | Favoris, blocages, signalements, alertes de corridor, séquence d'accueil. |
| **Fichiers, Cartes & IA** | `/api/storage/uploads`, `GET /api/routes`, `POST /api/routes/plan`, `/api/grounding/campus-info`, `/api/grounding/meeting-spots` | Upload d'images (S3 ou local), itinéraires routiers et infos campus/points de rencontre. |
