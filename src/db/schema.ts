import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const schools = pgTable('schools', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  emailDomains: text('email_domains').notNull(), // comma-separated allowed domains
  campusLocation: text('campus_location').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  googlePlaceId: text('google_place_id'),
  verifiedByGoogle: boolean('verified_by_google').default(false).notNull(),
  institutionType: text('institution_type').default('university').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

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
    showSchoolOnProfile: boolean('show_school_on_profile').default(true).notNull(),
    allowDirectMessages: boolean('allow_direct_messages').default(true).notNull(),
    sameSchoolOnly: boolean('same_school_only').default(false).notNull(),
    hideAvatarPublicly: boolean('hide_avatar_publicly').default(false).notNull(),
    emailVerified: boolean('email_verified').default(false).notNull(),
    verificationCode: text('verification_code'),
    verificationExpiresAt: timestamp('verification_expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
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
    departureTime: timestamp('departure_time').notNull(),
    seats: integer('seats').notNull(),
    description: text('description').default('').notNull(),
    vehicleModel: text('vehicle_model').default('').notNull(),
    vehicleColor: text('vehicle_color').default('').notNull(),
    photoUrl: text('photo_url'),
    ridePreferences: text('ride_preferences').default('').notNull(),
    status: text('status').default('open').notNull(), // 'open' | 'full' | 'expired' | 'deleted'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('offers_status_departure_idx').on(table.status, table.departureTime),
    index('offers_author_id_idx').on(table.authorId),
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
  createdAt: timestamp('created_at').defaultNow().notNull(),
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
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('conversations_offer_initiator_idx').on(
      table.offerId,
      table.initiatorId
    ),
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
    emailNotified: boolean('email_notified').default(true).notNull(),
    sentAt: timestamp('sent_at').defaultNow().notNull(),
  },
  (table) => [
    index('messages_conversation_sent_idx').on(
      table.conversationId,
      table.sentAt
    ),
  ]
);

export const reports = pgTable(
  'reports',
  {
    id: serial('id').primaryKey(),
    authorId: integer('author_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    targetType: text('target_type').notNull(), // 'offer' | 'message'
    targetId: integer('target_id').notNull(),
    reason: text('reason').notNull(),
    details: text('details').default('').notNull(),
    status: text('status').default('open').notNull(), // 'open' | 'reviewed' | 'resolved'
    createdAt: timestamp('created_at').defaultNow().notNull(),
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
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('blocks_author_blocked_idx').on(table.authorId, table.blockedId),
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
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('favorites_user_offer_idx').on(table.userId, table.offerId),
  ]
);

export const reservations = pgTable(
  'reservations',
  {
    id: serial('id').primaryKey(),
    offerId: integer('offer_id')
      .references(() => offers.id, { onDelete: 'cascade' })
      .notNull(),
    passengerId: integer('passenger_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    seatsReserved: integer('seats_reserved').default(1).notNull(),
    status: text('status').default('confirmed').notNull(), // 'confirmed' | 'cancelled'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('reservations_offer_passenger_idx').on(
      table.offerId,
      table.passengerId
    ),
    index('reservations_passenger_idx').on(table.passengerId),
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
}));

export const offersRelations = relations(offers, ({ one, many }) => ({
  author: one(users, {
    fields: [offers.authorId],
    references: [users.id],
  }),
  conversations: many(conversations),
  favorites: many(favorites),
  reservations: many(reservations),
}));

export const reservationsRelations = relations(reservations, ({ one }) => ({
  offer: one(offers, {
    fields: [reservations.offerId],
    references: [offers.id],
  }),
  passenger: one(users, {
    fields: [reservations.passengerId],
    references: [users.id],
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
