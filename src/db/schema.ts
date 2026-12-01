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
import type { BookingSystemMeta } from '../../components/types';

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
    schoolId: integer('school_id').references(() => schools.id),
    role: text('role').default('student').notNull(), // 'student' | 'admin'
    authProvider: text('auth_provider').default('email').notNull(), // 'google' | 'apple' | 'email' | 'pilot'
    avatarUrl: text('avatar_url'),
    commuteRole: text('commute_role').default('both').notNull(), // 'driver' | 'passenger' | 'both'
    nurturingOptIn: boolean('nurturing_opt_in').default(true).notNull(),
    emailVerified: boolean('email_verified').default(false).notNull(),
    vehicleModel: text('vehicle_model').default('').notNull(),
    vehicleColor: text('vehicle_color').default('').notNull(),
    defaultSeats: integer('default_seats').default(3).notNull(),
    preferredAmenities: text('preferred_amenities').default('').notNull(), // comma-separated
    bio: text('bio').default('').notNull(),
    verificationCode: text('verification_code'), // SHA-256 hashed OTP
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
  (table) => [index('users_school_email_idx').on(table.schoolEmail)]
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
    description: text('description').default('').notNull(),
    vehicleModel: text('vehicle_model').default('').notNull(),
    vehicleColor: text('vehicle_color').default('').notNull(),
    photoUrl: text('photo_url'),
    ridePreferences: text('ride_preferences').default('').notNull(),
    recurrenceDays: text('recurrence_days').default('').notNull(), // comma-separated ISO weekday numbers 1..7
    returnOfferId: integer('return_offer_id'),
    seriesId: text('series_id'),
    estimatedKm: doublePrecision('estimated_km'),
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
    reviewedByPassenger: boolean('reviewed_by_passenger')
      .default(false)
      .notNull(),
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
