# Data Model — Mock Store v3 & Cible PostgreSQL / Drizzle

Ce document décrit les entités exactes stockées dans `ridemate_mock_store_v3` (`lib/mock/store.ts`) et leur correspondance 1-pour-1 avec le schéma cible PostgreSQL (`src/db/schema.ts`) pour une reconnexion sans friction.

---

## 1. Enveloppe Versionnée du Store Mock (`localStorage`)

Clé : `ridemate_mock_store_v3`

```ts
export interface MockStoreSnapshot {
  version: 3;
  seededAt: string;
  activeUserId: number | null; // null = mode Visiteur
  nextIds: {
    schools: number;
    users: number;
    offers: number;
    bookings: number;
    favorites: number;
    conversations: number;
    messages: number;
    blocks: number;
    reports: number;
    reviews: number;
    nurturingLeads: number;
  };
  schools: SchoolItem[];
  users: StoredMockUser[];
  offers: StoredMockOffer[];
  bookings: SeatBooking[];
  favorites: Array<{ id: number; userId: number; offerId: number; createdAt: string }>;
  conversations: StoredMockConversation[];
  messages: StoredMockMessage[];
  blocks: Array<{ id: number; authorId: number; blockedId: number; createdAt: string }>;
  reports: AdminReportItem[];
  reviews: DriverReview[];
  nurturingLeads: NurturingLeadRecord[];
  corridorAlerts: CorridorAlertRecord[];
  eventLog: MockEventLogEntry[];
}
```

- **Migrations** : toute version antérieure (`v1`/`v2`) ou donnée JSON corrompue est automatiquement réinitialisée/migrée sans planter l'UI.
- **Auto-renouvellement** : si toutes les offres pilotes ouvertes sont passées, leurs dates relatives sont rafraîchies proprement.

---

## 2. Correspondance Entités Frontend ↔ Tables Drizzle Cibles

| Entité `RideMateApiClient` | Table Drizzle actuelle | Évolutions cibles pour reconnexion Backend |
|---|---|---|
| `SchoolItem` | `schools` | Déjà alignée (`id`, `name`, `emailDomains`, `campusLocation`, `lat`, `lng`, `googlePlaceId`, `verifiedByGoogle`, `institutionType`) |
| `UserProfile` | `users` | Ajouter `vehicle_model`, `vehicle_color`, `default_seats`, `preferred_amenities`, `bio` |
| `RideOffer` | `offers` | Ajouter `recurrence_days` (`text`), `return_offer_id` (`integer`), `series_id` (`text`), `completed_at` (`timestamp`), `estimated_km` (`doublePrecision`) |
| `SeatBooking` | *(Nouvelle)* `bookings` | `id`, `offer_id`, `conversation_id`, `passenger_id`, `driver_id`, `seats_requested`, `meeting_spot_id`, `meeting_spot_label`, `note`, `status`, `cancellation_kind`, `created_at`, `updated_at` |
| `DriverReview` | *(Nouvelle)* `driver_reviews` | `id`, `booking_id` (unique par participant), `driver_id`, `reviewer_id`, `reviewer_name`, `reviewer_school`, `rating` (1–5), `comment`, `corridor`, `created_at` |
| `ConversationSummary` | `conversations` | Ajouter suivi `last_read_by_initiator_at`, `last_read_by_driver_at` |
| `ChatMessage` | `messages` | Ajouter `message_type` (`text` \| `system_booking`), `system_meta` (JSONB), `read_at` |
| `Favorite` | `favorites` | Déjà alignée (`user_id`, `offer_id` unique) |
| `BlockedUserItem` | `blocks` | Déjà alignée (`author_id`, `blocked_id` unique, filtrage bilatéral) |
| `AdminReportItem` | `reports` | Déjà alignée (`target_type`, `target_id`, `reason`, `details`, `status`, `created_at`) |
| `NurturingLeadRecord` | `nurturing_leads` | Déjà alignée (`email` unique, `first_name`, `school_name`, `commute_role`, `locale`, `sequence_step`) |

---

## 3. Règles d'Intégrité Critiques (Identiques Mock & Backend)

1. **Sanitisation PII** : `sanitizePublicUser()` ne retourne jamais `schoolEmail`, `uid`, `verificationCode` ni `deletedAt`.
2. **Atomicité des places** : `acceptBooking` vérifie `offer.seats >= booking.seatsRequested`, décrémente `offer.seats` et bascule `status` à `'full'` si `0`. `cancelBooking` sur une réservation `'accepted'` restitue `seatsRequested` et repasse `'full'` → `'open'` si le départ est encore futur.
3. **Anti-double réservation** : un passager ne peut pas avoir deux réservations actives (`pending` ou `accepted`) sur la même offre.
4. **Annulation précoce vs tardive** : `<= 120 minutes` avant `departureTime` est étiquetée `'late'` (avertissement clair au passager et notification conducteur).
5. **Avis vérifié unique** : `canLeaveVerifiedReview()` exige une réservation `'completed'` (ou `'accepted'` sur trajet passé) et bloque l'auto-évaluation ou le doublon.
6. **Effacement Loi 25** : `deleteAccount()` marque les offres de l'utilisateur `'deleted'`, annule ses réservations actives (en restituant les places aux conducteurs concernés) et anonymise son profil.
