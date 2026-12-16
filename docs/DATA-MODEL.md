# Data Model — Mock Store v5 & Schéma PostgreSQL / Drizzle

Ce document décrit la correspondance entre le store Mock autonome (`ridemate_mock_store_v5` dans `lib/mock/store.ts`) et le schéma PostgreSQL de production (`src/db/schema.ts`).

---

## 1. Enveloppe Versionnée du Store Mock (`localStorage`)

Clé : `ridemate_mock_store_v5` (territoire CSSDA complet : 20 établissements + 8 pôles du territoire CSSDA, 0 \$).

- **Entités persistées** : `schools`, `users`, `offers`, `bookings`, `waitlistEntries`, `favorites`, `conversations`, `messages` (avec `editedAt`, `deletedAt`, `readAt`), `blocks`, `reports`, `reviews`, `passengerReviews`, `rideTemplates`, `regularRiders`, `ledgerEntries`, `nurturingLeads`, `corridorAlerts`, `eventLog`.
- **Résilience** : toute version antérieure (`v1`–`v4`) ou JSON corrompu est automatiquement réinitialisé proprement, et les offres pilotes expirées sont renouvelées automatiquement.

---

## 2. Tables PostgreSQL / Drizzle (`src/db/schema.ts`)

| Table PostgreSQL | Rôle & colonnes clés |
|---|---|
| `schools` | 20 établissements CSSDA (`name`, `email_domains`, `campus_location`, `lat`, `lng`, `institution_type`, `google_place_id` unique) |
| `users` | Profil CSSDA, véhicule, `verification_code` (HMAC-SHA256), `verification_expires_at`, `verification_attempts`, `token_version`, **4 contrôles Loi 25** (`show_school_on_profile`, `allow_direct_messages`, `same_school_only`, `hide_avatar_publicly`), `deleted_at` |
| `offers` | Trajets 0 \$ (`cost_share_mode = 'free'`), coordonnées, `seats`, `initial_seats`, `recurrence_days`, `return_offer_id`, `series_id`, `trip_phase`, `approved_meeting_spots`, `paused_at`, `completed_at` |
| `bookings` | Source canonique unique (`offer_id`, `conversation_id`, `passenger_id`, `driver_id`, `seats_requested`, `meeting_spot_label`, `status`, `cancellation_kind`), index partiel unique actif `(offer_id, passenger_id)` |
| `offer_waitlist` | Liste d'attente par offre (`offer_id`, `passenger_id`, `seats_wanted`, `meeting_spot_label`, `status`) |
| `conversations` & `messages` | Fils liés aux offres, `message_type` (`text` \| `system_booking`), `system_meta` (JSONB), `read_at`, **`edited_at`**, **`deleted_at`**, `sent_at` |
| `driver_reviews` & `passenger_reviews` | Avis vérifiés mutuels liés aux `bookings` complétés + réponses conducteur |
| `ride_templates`, `regular_riders`, `driver_ledger_entries`, `driver_mutation_receipts` | Suite conducteur (modèles, habitués, carnet d'impact 0 \$, idempotence hors ligne) |
| `favorites`, `blocks`, `reports`, `corridor_alerts`, `nurturing_leads` | Sauvegardes, blocages bilatéraux, signalements sécurité (`case_ref`), alertes corridors |

---

## 3. Règles d'Intégrité Critiques (Identiques Mock & PostgreSQL)

1. **Sanitisation PII** : `sanitizePublicUser()` exclut toujours `schoolEmail`, `uid`, `verificationCode` et `deletedAt`.
2. **Atomicité des places (`FOR UPDATE`)** : acceptation, réservation instantanée et promotion de liste d'attente verrouillent la ligne `offers`, empêchent toute surréservation et basculent `open ↔ full` automatiquement.
3. **Anti-spam & sécurité OTP** : maximum 5 essais par code, expiration 15 minutes, délai global de 45 s entre deux envois.
4. **Confidentialité DM Loi 25** : `allowDirectMessages = false` bloque aussi les messages de suivi sans réservation acceptée.
5. **Annulation précoce vs tardive** : `≤ 120 min` avant le départ est marquée `'late'` ; les places acceptées sont restituées immédiatement.
6. **Effacement Loi 25** : suppression douce des offres, annulation des réservations actives avec restitution des places et anonymisation du compte + rotation `tokenVersion`.
