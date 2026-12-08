import { desc, eq } from 'drizzle-orm';
import { createRealtime } from '@neon/realtime';
import { drizzleAdapter } from '@neon/realtime-drizzle';
import { db } from '../db/index.ts';
import { messages, offers } from '../db/schema.ts';

function resolveNeonDbName(): string {
  const url =
    process.env.DATABASE_URL?.trim() || process.env.DATABASE_URL_UNPOOLED?.trim();
  if (url) {
    try {
      const parsed = new URL(url);
      const name = parsed.pathname.replace(/^\/+/, '').trim();
      if (name) return name;
    } catch {
      // Fallback to SQL_DB_NAME or neondb
    }
  }
  return process.env.SQL_DB_NAME?.trim() || 'neondb';
}

export function getNeonRealtimeUrl(): string | null {
  const url =
    process.env.NEON_REALTIME_URL?.trim() ||
    process.env.NEXT_PUBLIC_NEON_REALTIME_URL?.trim();
  return url || null;
}

export function isNeonRealtimeConfigured(): boolean {
  return Boolean(getNeonRealtimeUrl() && process.env.NEON_REALTIME_SECRET?.trim());
}

function buildRealtimeClient() {
  const secret = process.env.NEON_REALTIME_SECRET?.trim();
  const url = getNeonRealtimeUrl();
  const dbName = resolveNeonDbName();

  if (!secret || !url) {
    throw new Error('Neon Realtime is not configured.');
  }

  return createRealtime({
    secret,
    url,
    db: dbName,
    adapter: drizzleAdapter(),
  });
}

let cachedRealtime: ReturnType<typeof buildRealtimeClient> | null = null;
let cachedKey = '';

export function getNeonRealtime() {
  const secret = process.env.NEON_REALTIME_SECRET?.trim() ?? '';
  const url = getNeonRealtimeUrl() ?? '';
  const dbName = resolveNeonDbName();
  const cacheKey = `${url}|${dbName}|${secret.slice(0, 8)}`;

  if (!cachedRealtime || cachedKey !== cacheKey) {
    cachedRealtime = buildRealtimeClient();
    cachedKey = cacheKey;
  }

  return cachedRealtime;
}

/**
 * Seals a deterministic read-only Drizzle query for open RideMate offers.
 * Excludes any PII and avoids non-deterministic SQL functions like now().
 */
export async function sealOpenOffersQuery() {
  const realtime = getNeonRealtime();
  const query = db
    .select({
      id: offers.id,
      author_id: offers.authorId,
      departure: offers.departure,
      destination: offers.destination,
      departure_time: offers.departureTime,
      seats: offers.seats,
      initial_seats: offers.initialSeats,
      trip_phase: offers.tripPhase,
      status: offers.status,
      created_at: offers.createdAt,
    })
    .from(offers)
    .where(eq(offers.status, 'open'))
    .orderBy(desc(offers.id))
    .limit(50);

  return realtime.seal({ query });
}

/**
 * Seals a deterministic read-only Drizzle query for a single conversation's messages.
 */
export async function sealConversationMessagesQuery(conversationId: number) {
  const realtime = getNeonRealtime();
  const query = db
    .select({
      id: messages.id,
      conversation_id: messages.conversationId,
      sender_id: messages.senderId,
      body: messages.body,
      message_type: messages.messageType,
      system_meta: messages.systemMeta,
      read_at: messages.readAt,
      edited_at: messages.editedAt,
      deleted_at: messages.deletedAt,
      sent_at: messages.sentAt,
    })
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(desc(messages.id))
    .limit(100);

  return realtime.seal({ query });
}
