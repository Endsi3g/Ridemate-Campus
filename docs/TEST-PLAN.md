# Test & Quality Plan — RideMate Campus

## 1. Pyramide de Tests Automatisés

### A. Tests Unitaires (`lib/ridemate-rules.test.ts` & `tests/unit/`)
Exécutés via `npm test` (`bun test`) :
- Validation des offres (`validateOfferInput`, `validatePhotoDataUrl`, `sanitizeRidePreferences`, `computeEffectiveOfferStatus`).
- **Machine à états de réservation** (`validateBookingRequest`, `applyBookingTransition`, annulation précoce vs tardive `classifyCancellationTiming`, double demande refusée, conflit places insuffisantes, réouverture `full → open`).
- **Avis vérifiés** (`canLeaveVerifiedReview` : refus si non co-voyageur, refus auto-avis, refus doublon, succès sur trajet complété).
- **Estimateur de partage d'essence SAAQ** (`estimateFuelShareCad` : proportionnel à la distance, plafonné non lucratif, partage par occupant).
- **Géographie & Routage** (`computeHaversineKm`, `findMatchingSpotCoords`, `decodeEncodedPolylineToLngLat`, `calibrateCampusDrivingMinutes`, `computeLiveTrackingMetrics`).
- **Sécurité & Loi 25** (`isAuthorizedSchoolEmail`, `sanitizePublicUser`, `canStartConversation` anti-spam / blocage / auto-contact, `formatSafetyCaseReference`).
- **i18n & Dates** (`formatRideDate`, `formatRideTime24` sur `America/Toronto`, pluralisation à `0`, `1`, `2+`).

### B. Tests d'Intégration du Contrat `RideMateApiClient` (`tests/integration/mock-api-client.test.ts`)
- Parcours complet Passager ↔ Conducteur : demande → acceptation → décrémentation des places → passage en `full` → annulation → restitution → réouverture → trajet terminé → avis vérifié unique.
- Refus conducteur sans modification des places.
- Favoris (ajout, tri, retrait, exclusion des utilisateurs bloqués).
- Messagerie (création, messages système de réservation, compteur non-lus, limite anti-spam horaire, blocage bilatéral).
- Publication récurrente (`Lun/Mer/Ven`) et aller-retour lié.
- Export JSON Loi 25 et effacement de compte (restitution des places actives).
- **Tests de résilience (chaos mock)** : panne réseau injectée, mode hors ligne, corruption JSON `localStorage` et migration de version `v1/v2 → v3`.

### C. Vérifications Statiques & Build
```bash
npm run typecheck   # tsc --noEmit (0 erreur)
npm run lint        # eslint . (0 erreur)
npm test            # bun test (unit + integration)
npm run build       # next build (zéro env DB/Firebase/Maps/Gemini)
```

---

## 2. QA Navigateur, Accessibilité & 10-Point Visual Finish Pass

Vérification sur `http://localhost:3000` sur 4 conditions :
- **Viewports** : Desktop `1440×900`, Tablette `834×1194`, Mobile **`375×812`**, et **Zoom `200 %`**.
- **Modes** : Clair Crème (`#FAF7F2`) & Sombre (`#121417`), Français (`fr`) & Anglais (`en`).
- **Clavier seul** : parcours `Tab` / `Shift+Tab` / `Enter` / `Escape` sur chaque vue et modale (`FullScreenMenu`, `ConfirmDialog`, `Tooltip`, étoiles d'avis).
- **Conditions dégradées** : latence `1200ms`, panne simulée et mode hors ligne activés via `DemoPersonaBar` (vérification de la formule d'erreur en 4 temps et préservation des saisies/brouillons).
- **Zéro erreur console** et zéro requête externe `unpkg.com` / PostgreSQL / Firebase.
