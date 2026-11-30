# Architecture technique — RideMate Campus

Ce document présente l’architecture globale de **RideMate Campus** pour permettre à tout développeur de comprendre rapidement les flux entre le frontend, les routes API Next.js, les services externes (OpenStreetMap/OSRM, Firebase) et PostgreSQL (Cloud SQL).

---

## 1. Vue d’ensemble du flux de données

```text
[Navigateur / PWA]
   │
   ├─ Chargement initial (SSR) ──► app/page.tsx
   │                                  └─ listAllSchools() + listPublicOffers()
   │                                  └─ Hydrate <RideMateApp initialSchools initialOffers />
   │
   ├─ Interactions client ────────► /app/api/* (Next.js Route Handlers)
   │   (Bearer Token en mémoire)      ├─ resolveAuthFromRequest() (Firebase Admin / session pilote)
   │                                  ├─ Validation pure (lib/ridemate-rules.ts)
   │                                  └─ Drizzle ORM + withDbRetry() ──► PostgreSQL (Cloud SQL)
   │
   └─ Cartographie & Routage ─────► /api/routes (OSRM + calibration Montréal)
                                      └─ Rendu MapLibre GL (components/MapsWorkspace.tsx)
```

---

## 2. Séparation des responsabilités

### Couche métier pure (`lib/`)
Toute logique déterministe est volontairement découplée de React et de PostgreSQL afin de rester testable instantanément via `node:test` :
- **`lib/ridemate-rules.ts`** : validation des courriels scolaires, validation des offres (`validateOfferInput`), expiration automatique (`computeEffectiveOfferStatus`), blocages, limite horaire anti-spam, masquage PII (`sanitizePublicUser`), calcul Haversine & ETA calibré, étapes d’onboarding adaptatif (`getAdaptiveOnboardingSteps`) et identifiants de dossiers de sécurité (`formatSafetyCaseReference`).
- **`lib/route-client.ts`** : appels à `/api/routes`, cache mémoire par corridor, calcul de télémétrie pour le suivi temps réel (`computeLiveTrackingMetrics`).
- **`lib/i18n.ts`** : dictionnaire complet français / anglais et formatage localisé 24h / dates.

### Couche serveur (`src/` & `app/api/`)
- **`src/db/index.ts`** : gère le singleton `pg.Pool` sur `global._postgresPool`, configuré pour la mise en veille automatique (**scale-to-zero**) de Cloud SQL, avec le wrapper `withDbRetry()` qui retente automatiquement toute requête frappée par une reconnexion froide.
- **`src/db/repository.ts`** : encapsule les requêtes composées (offres publiques filtrées par blocages, expiration automatique des trajets passés, mise à jour automatique des dates pilotes si les trajets de démonstration sont expirés).
- **`src/lib/auth-server.ts`** : valide le header `Authorization: Bearer <token>` (Firebase ID token ou jeton signé du compte pilote).

### Couche interface (`components/`)
- **`components/RideMateApp.tsx`** est l’orchestrateur d’état applicatif (vues, session en mémoire, favoris, messagerie, thème clair/sombre, langue FR/EN).
- Chaque parcours critique dispose de sa propre vue dédiée pleine page (`auth`, `onboarding`, `publish`, `offer-detail`, `contact-flow`, `report-flow`, `mobile-app`, `planner`).

---

## 3. Authentification & Confidentialité (Loi 25)

1. **Zéro secret côté client** : aucun mot de passe ni clé secrète n’est stocké dans `localStorage`. Le jeton Bearer est conservé strictement dans l’état React en mémoire (`authToken`).
2. **Providers pris en charge** :
   - Google OAuth & Apple Sign-In via Firebase Auth (`src/lib/firebase.ts`).
   - Inscription par courriel (scolaire ou personnel ; les domaines académiques `.ca`, `.qc.ca`, `.edu` obtiennent automatiquement le badge vérifié).
   - Compte pilote étudiant (`Alex · Université de Montréal`) pour tester instantanément l’application sans friction.
3. **Minimisation des données** : `sanitizePublicUser()` garantit qu’aucune adresse courriel, UID Firebase ou identifiant sensible n’est retourné dans les réponses publiques d’offres ou de profils conducteurs.
4. **Droit à l’effacement** : `DELETE /api/auth/me` anonymise/supprime le compte et révoque les offres actives conformément à la Loi 25.

---

## 4. Cartographie, itinéraires réels & résilience

- **Tracé routier réel** : `/api/routes` interroge OSRM (`router.project-osrm.org`) avec `alternatives=true` et applique une calibration de durée adaptée à la circulation urbaine de Montréal (ponts Jacques-Cartier / Samuel-De Champlain, axes métropolitains) pour éviter les ETA irréalistes (ex. ~36 min pour `Métro Longueuil → UdeM Roger-Gaudry`).
- **Chargement MapLibre sans `ChunkLoadError`** : `components/ui/map.tsx` charge `maplibre-gl` avec `import(/* webpackMode: "eager" */ "maplibre-gl")` afin d’éviter toute requête de chunk asynchrone obsolète après un redémarrage ou un déploiement.
- **Filet de sécurité UI** : `MapErrorBoundary` (`components/MapsWorkspace.tsx`) capture les erreurs WebGL2 ou de chunk, propose un bouton *« Recharger la carte »* et exécute au plus un rechargement automatique en cas de `ChunkLoadError`.

---

## 5. Feuille de route suggérée pour continuer

- **Temps réel WebSockets / SSE** : remplacer le polling ponctuel de la messagerie (`MessagesView`) par un canal temps réel (ex. Ably, Pusher ou Server-Sent Events) pour les messages instantanés.
- **Notifications courriel & push Web** : connecter `nurturing_leads` et `messages.emailNotified` à un fournisseur transactionnel (Resend / Postmark) et au Service Worker PWA.
- **Paiement / Partage de frais informatif** : conserver l’absence de paiement intégré (cadre non lucratif du covoiturage au Québec) tout en ajoutant un calculateur transparent d’essence partagée par passager.
- **Modération admin** : enrichir la vue de gestion des signalements (`reports`) avec filtrage par statut (`open` / `reviewed` / `resolved`) et journal d’audit.
