import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type {
  ApprovedMeetingSpot,
  BookingSystemMeta,
  FavoriteCorridor,
} from '../../components/types';

export const schools = pgTable(
  'schools',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    emailDomains: text('email_domains').notNull(), // comma-separated allowed domains
    campusLocation: text('campus_location').notNull(),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    googlePlaceId: text('google_place_id'),
    verifiedByGoogle: boolean('verified_by_google').default(false).notNull(),
    institutionType: text('institution_type').default('university').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('schools_google_place_id_idx')
      .on(table.googlePlaceId)
      .where(sql`${table.googlePlaceId} IS NOT NULL`),
  ]
);

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(), // Firebase Auth UID or verified student UID
    schoolEmail: text('school_email').notNull(),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').default('').notNull(),
    schoolId: integer('school_id').references(() => schools.id),
    role: text('role').default('student').notNull(), // 'student' | 'admin'
    authProvider: text('auth_provider').default('email').notNull(), // 'google' | 'apple' | 'email' | 'pilot'
    avatarUrl: text('avatar_url'),
    bannerUrl: text('banner_url'),
    commuteRole: text('commute_role').default('both').notNull(), // 'driver' | 'passenger' | 'both'
    nurturingOptIn: boolean('nurturing_opt_in').default(true).notNull(),
    showSchoolOnProfile: boolean('show_school_on_profile')
      .default(true)
      .notNull(),
    allowDirectMessages: boolean('allow_direct_messages')
      .default(true)
      .notNull(),
    sameSchoolOnly: boolean('same_school_only').default(false).notNull(),
    hideAvatarPublicly: boolean('hide_avatar_publicly')
      .default(false)
      .notNull(),
    emailVerified: boolean('email_verified').default(false).notNull(),
    accountApprovalStatus: text('account_approval_status')
      .default('approved')
      .notNull(),
    driverApprovalStatus: text('driver_approval_status')
      .default('approved')
      .notNull(),
    approvalReviewedAt: timestamp('approval_reviewed_at', {
      withTimezone: true,
    }),
    approvalNote: text('approval_note').default('').notNull(),
    vehicleModel: text('vehicle_model').default('').notNull(),
    vehicleColor: text('vehicle_color').default('').notNull(),
    vehicleBodyType: text('vehicle_body_type').default('sedan').notNull(),
    vehiclePowertrain: text('vehicle_powertrain').default('gas').notNull(),
    fuelLPer100Km: doublePrecision('fuel_l_per_100km').default(8.2).notNull(),
    winterTiresEquipped: boolean('winter_tires_equipped').default(false).notNull(),
    trunkCapacity: text('trunk_capacity').default('medium').notNull(),
    licensePlate: text('license_plate').default('').notNull(),
    revealFullPlateAtPickup: boolean('reveal_full_plate_at_pickup')
      .default(false)
      .notNull(),
    driverAttestationAcceptedAt: timestamp('driver_attestation_accepted_at', {
      withTimezone: true,
    }),
    favoriteCorridors: jsonb('favorite_corridors')
      .$type<FavoriteCorridor[]>()
      .default([])
      .notNull(),
    defaultSeats: integer('default_seats').default(3).notNull(),
    preferredAmenities: text('preferred_amenities').default('non_fumeur').notNull(), // comma-separated
    bio: text('bio').default('').notNull(),
    passwordHash: text('password_hash'), // scrypt$<salt>$<hash>
    verificationCode: text('verification_code'), // SHA-256 hashed OTP (legacy)
    verificationExpiresAt: timestamp('verification_expires_at', {
      withTimezone: true,
    }),
    verificationAttempts: integer('verification_attempts').default(0).notNull(),
    tokenVersion: integer('token_version').default(1).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    index('users_school_email_idx').on(table.schoolEmail),
    index('users_school_id_idx').on(table.schoolId),
    index('users_deleted_at_idx').on(table.deletedAt),
  ]
);

export const offers = pgTable(
  'offers',
  {
    id: serial('id').primaryKey(),
    authorId: integer('author_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    departure: text('departure').notNull(),
    destination: text('destination').notNull(),
    departureLat: doublePrecision('departure_lat'),
    departureLng: doublePrecision('departure_lng'),
    destinationLat: doublePrecision('destination_lat'),
    destinationLng: doublePrecision('destination_lng'),
    departureTime: timestamp('departure_time', { withTimezone: true }).notNull(),
    seats: integer('seats').notNull(),
    initialSeats: integer('initial_seats').default(3).notNull(),
    description: text('description').default('').notNull(),
    vehicleModel: text('vehicle_model').default('').notNull(),
    vehicleColor: text('vehicle_color').default('').notNull(),
    photoUrl: text('photo_url'),
    ridePreferences: text('ride_preferences').default('non_fumeur').notNull(),
    nonSmoking: boolean('non_smoking').default(true).notNull(),
    recurrenceDays: text('recurrence_days').default('').notNull(), // comma-separated WeekdayCode
    returnOfferId: integer('return_offer_id'),
    seriesId: text('series_id'),
    estimatedKm: doublePrecision('estimated_km'),
    approvalMode: text('approval_mode').default('manual').notNull(),
    costShareMode: text('cost_share_mode').default('free').notNull(),
    waitWindowMinutes: integer('wait_window_minutes').default(5).notNull(),
    maxDetourMinutes: integer('max_detour_minutes').default(5).notNull(),
    campusOnly: boolean('campus_only').default(false).notNull(),
    maxBackSeatTwo: boolean('max_back_seat_two').default(false).notNull(),
    approvedMeetingSpots: jsonb('approved_meeting_spots')
      .$type<ApprovedMeetingSpot[]>()
      .default([])
      .notNull(),
    tripPhase: text('trip_phase').default('scheduled').notNull(),
    delayMinutes: integer('delay_minutes').default(0).notNull(),
    driverArrivedAt: timestamp('driver_arrived_at', { withTimezone: true }),
    startedAt: timestamp('started_at', { withTimezone: true }),
    pausedAt: timestamp('paused_at', { withTimezone: true }),
    status: text('status').default('open').notNull(), // 'open' | 'full' | 'expired' | 'deleted'
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('offers_status_departure_idx').on(table.status, table.departureTime),
    index('offers_author_idx').on(table.authorId),
    index('offers_series_idx').on(table.seriesId),
  ]
);

export const nurturingLeads = pgTable('nurturing_leads', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  firstName: text('first_name').default('').notNull(),
  schoolName: text('school_name').default('').notNull(),
  commuteRole: text('commute_role').default('both').notNull(),
  locale: text('locale').default('fr').notNull(),
  sequenceStep: integer('sequence_step').default(1).notNull(),
  unsubscribedAt: timestamp('unsubscribed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const conversations = pgTable(
  'conversations',
  {
    id: serial('id').primaryKey(),
    offerId: integer('offer_id')
      .references(() => offers.id, { onDelete: 'cascade' })
      .notNull(),
    initiatorId: integer('initiator_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    lastReadByInitiatorAt: timestamp('last_read_by_initiator_at', {
      withTimezone: true,
    }),
    lastReadByDriverAt: timestamp('last_read_by_driver_at', {
      withTimezone: true,
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('conversations_offer_initiator_idx').on(
      table.offerId,
      table.initiatorId
    ),
    index('conversations_initiator_idx').on(table.initiatorId),
  ]
);

export const messages = pgTable(
  'messages',
  {
    id: serial('id').primaryKey(),
    conversationId: integer('conversation_id')
      .references(() => conversations.id, { onDelete: 'cascade' })
      .notNull(),
    senderId: integer('sender_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    body: text('body').notNull(),
    messageType: text('message_type').default('text').notNull(), // 'text' | 'system_booking'
    systemMeta: jsonb('system_meta').$type<BookingSystemMeta | null>(),
    emailNotified: boolean('email_notified').default(false).notNull(),
    readAt: timestamp('read_at', { withTimezone: true }),
    editedAt: timestamp('edited_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    sentAt: timestamp('sent_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('messages_conversation_sent_idx').on(
      table.conversationId,
      table.sentAt
    ),
  ]
);

export const bookings = pgTable(
  'bookings',
  {
    id: serial('id').primaryKey(),
    offerId: integer('offer_id')
      .references(() => offers.id, { onDelete: 'cascade' })
      .notNull(),
    conversationId: integer('conversation_id')
      .references(() => conversations.id, { onDelete: 'cascade' })
      .notNull(),
    passengerId: integer('passenger_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    driverId: integer('driver_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    seatsRequested: integer('seats_requested').default(1).notNull(),
    meetingSpotId: text('meeting_spot_id').default('').notNull(),
    meetingSpotLabel: text('meeting_spot_label').default('').notNull(),
    note: text('note').default('').notNull(),
    status: text('status').default('pending').notNull(), // 'pending' | 'accepted' | 'declined' | 'cancelled' | 'completed' | 'expired'
    cancellationKind: text('cancellation_kind'), // 'early' | 'late' | null
    boardingStatus: text('boarding_status').default('waiting').notNull(),
    declineReason: text('decline_reason'),
    counterProposedSpot: text('counter_proposed_spot'),
    estimatedDetourMinutes: integer('estimated_detour_minutes'),
    reviewedByPassenger: boolean('reviewed_by_passenger')
      .default(false)
      .notNull(),
    reviewedByDriver: boolean('reviewed_by_driver').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('bookings_active_offer_passenger_idx')
      .on(table.offerId, table.passengerId)
      .where(sql`${table.status} IN ('pending', 'accepted')`),
    index('bookings_offer_status_idx').on(table.offerId, table.status),
    index('bookings_passenger_idx').on(table.passengerId),
    index('bookings_driver_status_idx').on(table.driverId, table.status),
  ]
);

export const driverReviews = pgTable(
  'driver_reviews',
  {
    id: serial('id').primaryKey(),
    bookingId: integer('booking_id')
      .references(() => bookings.id, { onDelete: 'cascade' })
      .notNull(),
    driverId: integer('driver_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    reviewerId: integer('reviewer_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    reviewerName: text('reviewer_name').notNull(),
    reviewerSchool: text('reviewer_school').default('Campus').notNull(),
    rating: integer('rating').notNull(), // 1..5
    comment: text('comment').default('').notNull(),
    corridor: text('corridor').default('').notNull(),
    driverReply: text('driver_reply'),
    driverRepliedAt: timestamp('driver_replied_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('driver_reviews_booking_reviewer_idx').on(
      table.bookingId,
      table.reviewerId
    ),
    index('driver_reviews_driver_idx').on(table.driverId),
  ]
);

export const rideTemplates = pgTable(
  'ride_templates',
  {
    id: serial('id').primaryKey(),
    ownerId: integer('owner_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    departure: text('departure').notNull(),
    destination: text('destination').notNull(),
    departureLat: doublePrecision('departure_lat'),
    departureLng: doublePrecision('departure_lng'),
    destinationLat: doublePrecision('destination_lat'),
    destinationLng: doublePrecision('destination_lng'),
    defaultTime: text('default_time').default('08:00').notNull(),
    seats: integer('seats').default(3).notNull(),
    createReturnTrip: boolean('create_return_trip').default(false).notNull(),
    returnTime: text('return_time'),
    approvalMode: text('approval_mode').default('manual').notNull(),
    costShareMode: text('cost_share_mode').default('free').notNull(),
    waitWindowMinutes: integer('wait_window_minutes').default(5).notNull(),
    maxDetourMinutes: integer('max_detour_minutes').default(5).notNull(),
    campusOnly: boolean('campus_only').default(false).notNull(),
    maxBackSeatTwo: boolean('max_back_seat_two').default(false).notNull(),
    approvedMeetingSpots: jsonb('approved_meeting_spots')
      .$type<ApprovedMeetingSpot[]>()
      .default([])
      .notNull(),
    ridePreferences: text('ride_preferences').default('').notNull(),
    description: text('description').default('').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index('ride_templates_owner_idx').on(table.ownerId)]
);

export const offerWaitlist = pgTable(
  'offer_waitlist',
  {
    id: serial('id').primaryKey(),
    offerId: integer('offer_id')
      .references(() => offers.id, { onDelete: 'cascade' })
      .notNull(),
    passengerId: integer('passenger_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    seatsRequested: integer('seats_requested').default(1).notNull(),
    meetingSpotLabel: text('meeting_spot_label').default('').notNull(),
    status: text('status').default('waiting').notNull(), // 'waiting' | 'promoted' | 'expired'
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('offer_waitlist_offer_passenger_idx').on(
      table.offerId,
      table.passengerId
    ),
    index('offer_waitlist_offer_status_idx').on(table.offerId, table.status),
  ]
);

export const driverLedgerEntries = pgTable(
  'driver_ledger_entries',
  {
    id: serial('id').primaryKey(),
    driverId: integer('driver_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    offerId: integer('offer_id')
      .references(() => offers.id, { onDelete: 'cascade' })
      .notNull(),
    corridor: text('corridor').notNull(),
    departureIso: timestamp('departure_iso', { withTimezone: true }).notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    distanceKm: doublePrecision('distance_km').notNull(),
    seatsOffered: integer('seats_offered').notNull(),
    onboardPassengers: integer('onboard_passengers').notNull(),
    actualOccupants: integer('actual_occupants').notNull(),
    powertrain: text('powertrain').default('gas').notNull(),
    costShareMode: text('cost_share_mode').default('saaq_split').notNull(),
    estimatedOperatingCostCad: doublePrecision(
      'estimated_operating_cost_cad'
    ).notNull(),
    suggestedPerPassengerCad: doublePrecision(
      'suggested_per_passenger_cad'
    ).notNull(),
    saaqCeilingPerPassengerCad: doublePrecision(
      'saaq_ceiling_per_passenger_cad'
    ).notNull(),
    co2SavedKg: doublePrecision('co2_saved_kg').notNull(),
    settledOffApp: boolean('settled_off_app').default(false).notNull(),
  },
  (table) => [
    uniqueIndex('driver_ledger_offer_unique_idx').on(table.offerId),
    index('driver_ledger_driver_completed_idx').on(
      table.driverId,
      table.completedAt
    ),
  ]
);

export const passengerReviews = pgTable(
  'passenger_reviews',
  {
    id: serial('id').primaryKey(),
    bookingId: integer('booking_id')
      .references(() => bookings.id, { onDelete: 'cascade' })
      .notNull(),
    driverId: integer('driver_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    passengerId: integer('passenger_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    rating: integer('rating').notNull(),
    tags: jsonb('tags')
      .$type<Array<'punctual' | 'respectful' | 'clear_comms'>>()
      .default([])
      .notNull(),
    comment: text('comment').default('').notNull(),
    corridor: text('corridor').default('').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('passenger_reviews_booking_driver_idx').on(
      table.bookingId,
      table.driverId
    ),
    index('passenger_reviews_passenger_idx').on(table.passengerId),
  ]
);

export const regularRiders = pgTable(
  'regular_riders',
  {
    id: serial('id').primaryKey(),
    driverId: integer('driver_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    passengerId: integer('passenger_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    ridesTogether: integer('rides_together').default(1).notNull(),
    autoAccept: boolean('auto_accept').default(false).notNull(),
    lastRideAt: timestamp('last_ride_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('regular_riders_driver_passenger_idx').on(
      table.driverId,
      table.passengerId
    ),
  ]
);

export const driverMutationReceipts = pgTable(
  'driver_mutation_receipts',
  {
    id: serial('id').primaryKey(),
    clientMutationId: text('client_mutation_id').notNull().unique(),
    driverId: integer('driver_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    offerId: integer('offer_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index('driver_mutation_receipts_driver_idx').on(table.driverId)]
);

export const corridorAlerts = pgTable(
  'corridor_alerts',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    origin: text('origin').notNull(),
    destination: text('destination').notNull(),
    campus: text('campus'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index('corridor_alerts_user_idx').on(table.userId)]
);

export const reports = pgTable(
  'reports',
  {
    id: serial('id').primaryKey(),
    authorId: integer('author_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    targetType: text('target_type').notNull(), // 'offer' | 'message' | 'user'
    targetId: integer('target_id').notNull(),
    reason: text('reason').notNull(),
    details: text('details').default('').notNull(),
    status: text('status').default('open').notNull(), // 'open' | 'reviewed' | 'resolved'
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index('reports_status_created_idx').on(table.status, table.createdAt)]
);

export const blocks = pgTable(
  'blocks',
  {
    id: serial('id').primaryKey(),
    authorId: integer('author_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    blockedId: integer('blocked_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('blocks_author_blocked_idx').on(table.authorId, table.blockedId),
    index('blocks_blocked_idx').on(table.blockedId),
  ]
);

export const favorites = pgTable(
  'favorites',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    offerId: integer('offer_id')
      .references(() => offers.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('favorites_user_offer_idx').on(table.userId, table.offerId),
  ]
);

export const schoolsRelations = relations(schools, ({ many }) => ({
  users: many(users),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  school: one(schools, {
    fields: [users.schoolId],
    references: [schools.id],
  }),
  offers: many(offers),
  conversations: many(conversations),
  messages: many(messages),
  reports: many(reports),
  favorites: many(favorites),
  corridorAlerts: many(corridorAlerts),
  blocksAuthored: many(blocks, { relationName: 'blockAuthor' }),
  blocksReceived: many(blocks, { relationName: 'blockTarget' }),
  passengerBookings: many(bookings, { relationName: 'bookingPassenger' }),
  driverBookings: many(bookings, { relationName: 'bookingDriver' }),
  reviewsReceived: many(driverReviews, { relationName: 'reviewDriver' }),
  reviewsAuthored: many(driverReviews, { relationName: 'reviewAuthor' }),
}));

export const offersRelations = relations(offers, ({ one, many }) => ({
  author: one(users, {
    fields: [offers.authorId],
    references: [users.id],
  }),
  conversations: many(conversations),
  favorites: many(favorites),
  bookings: many(bookings),
}));

export const bookingsRelations = relations(bookings, ({ one, many }) => ({
  offer: one(offers, {
    fields: [bookings.offerId],
    references: [offers.id],
  }),
  conversation: one(conversations, {
    fields: [bookings.conversationId],
    references: [conversations.id],
  }),
  passenger: one(users, {
    fields: [bookings.passengerId],
    references: [users.id],
    relationName: 'bookingPassenger',
  }),
  driver: one(users, {
    fields: [bookings.driverId],
    references: [users.id],
    relationName: 'bookingDriver',
  }),
  reviews: many(driverReviews),
}));

export const driverReviewsRelations = relations(driverReviews, ({ one }) => ({
  booking: one(bookings, {
    fields: [driverReviews.bookingId],
    references: [bookings.id],
  }),
  driver: one(users, {
    fields: [driverReviews.driverId],
    references: [users.id],
    relationName: 'reviewDriver',
  }),
  reviewer: one(users, {
    fields: [driverReviews.reviewerId],
    references: [users.id],
    relationName: 'reviewAuthor',
  }),
}));

export const corridorAlertsRelations = relations(corridorAlerts, ({ one }) => ({
  user: one(users, {
    fields: [corridorAlerts.userId],
    references: [users.id],
  }),
}));

export const blocksRelations = relations(blocks, ({ one }) => ({
  author: one(users, {
    fields: [blocks.authorId],
    references: [users.id],
    relationName: 'blockAuthor',
  }),
  blocked: one(users, {
    fields: [blocks.blockedId],
    references: [users.id],
    relationName: 'blockTarget',
  }),
}));

export const favoritesRelations = relations(favorites, ({ one }) => ({
  user: one(users, {
    fields: [favorites.userId],
    references: [users.id],
  }),
  offer: one(offers, {
    fields: [favorites.offerId],
    references: [offers.id],
  }),
}));

export const conversationsRelations = relations(
  conversations,
  ({ one, many }) => ({
    offer: one(offers, {
      fields: [conversations.offerId],
      references: [offers.id],
    }),
    initiator: one(users, {
      fields: [conversations.initiatorId],
      references: [users.id],
    }),
    messages: many(messages),
    bookings: many(bookings),
  })
);

export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
  sender: one(users, {
    fields: [messages.senderId],
    references: [users.id],
  }),
}));
