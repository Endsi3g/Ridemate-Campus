'use client';

import {
  createRealtimeClient,
  type RealtimeClient,
  type SealedLiveQuery,
} from '@neon/realtime/client';
import type { ChatMessage, PublicAuthor } from '@/components/types';

export interface RealtimeMessageRow {
  id: number | string;
  conversation_id: number | string;
  sender_id: number | string;
  body: string;
  message_type?: string | null;
  system_meta?: unknown;
  read_at?: string | Date | null;
  edited_at?: string | Date | null;
  deleted_at?: string | Date | null;
  sent_at?: string | Date | null;
}

const clientsByUrl = new Map<string, RealtimeClient>();

function getOrCreateClient(url: string): RealtimeClient {
  const existing = clientsByUrl.get(url);
  if (existing) return existing;
  const client = createRealtimeClient({ url, logLevel: 'silent' });
  clientsByUrl.set(url, client);
  return client;
}

function toIsoString(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

function parseSystemMeta(raw: unknown): ChatMessage['systemMeta'] {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as ChatMessage['systemMeta'];
    } catch {
      return null;
    }
  }
  return raw as ChatMessage['systemMeta'];
}

export function mapRealtimeMessageRows(
  rows: readonly RealtimeMessageRow[],
  participantsById: Map<number, PublicAuthor>
): ChatMessage[] {
  return [...rows]
    .map((row): ChatMessage => {
      const id = Number(row.id);
      const senderId = Number(row.sender_id);
      const sender = participantsById.get(senderId);
      const deletedAt = toIsoString(row.deleted_at);
      return {
        id,
        conversationId: Number(row.conversation_id),
        senderId,
        senderFirstName: sender?.firstName ?? 'CSSDA',
        body: deletedAt ? '' : String(row.body ?? ''),
        emailNotified: false,
        sentAt: toIsoString(row.sent_at) ?? new Date().toISOString(),
        readAt: toIsoString(row.read_at),
        editedAt: toIsoString(row.edited_at),
        deletedAt,
        messageType:
          row.message_type === 'system_booking' ? 'system_booking' : 'text',
        systemMeta: parseSystemMeta(row.system_meta),
      };
    })
    .sort((a, b) => {
      const diff = new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime();
      return diff !== 0 ? diff : a.id - b.id;
    });
}

/**
 * Subscribes a conversation view to Neon Realtime live Postgres commits.
 * Degrades cleanly (returns an immediate no-op cleanup) if Realtime is not configured.
 */
export function subscribeToConversationLive(params: {
  getSealed: () => Promise<{ url: string; sealed: unknown } | null>;
  participantsById: Map<number, PublicAuthor>;
  onMessages: (messages: ChatMessage[]) => void;
  onStatus?: (status: 'connecting' | 'live' | 'unavailable') => void;
}): () => void {
  let disposed = false;
  let unsubscribeRows: (() => void) | null = null;
  let sub: { unsubscribe: () => void } | null = null;

  const cleanup = () => {
    disposed = true;
    unsubscribeRows?.();
    unsubscribeRows = null;
    sub?.unsubscribe();
    sub = null;
  };

  void params
    .getSealed()
    .then((payload) => {
      if (disposed || !payload?.url || !payload?.sealed) {
        if (!disposed) params.onStatus?.('unavailable');
        return;
      }

      const client = getOrCreateClient(payload.url);
      const subscription = client.subscribe<RealtimeMessageRow>(
        payload.sealed as SealedLiveQuery<RealtimeMessageRow>
      );

      if (disposed) {
        subscription.unsubscribe();
        return;
      }

      let renewing = false;
      sub = subscription;
      unsubscribeRows = subscription.onChange((snapshot) => {
        if (disposed) return;
        if (snapshot.status === 'live') {
          params.onStatus?.('live');
        } else if (snapshot.status === 'stale' && !renewing) {
          renewing = true;
          void params
            .getSealed()
            .then((next) => {
              if (!disposed && next?.sealed) {
                return subscription.renew(
                  next.sealed as SealedLiveQuery<RealtimeMessageRow>
                );
              }
            })
            .catch(() => {
              if (!disposed) params.onStatus?.('unavailable');
            })
            .finally(() => {
              renewing = false;
            });
        } else if (snapshot.status === 'error' || snapshot.status === 'closed') {
          params.onStatus?.('unavailable');
        }
        if (snapshot.data && snapshot.data.length > 0) {
          params.onMessages(
            mapRealtimeMessageRows(snapshot.data, params.participantsById)
          );
        }
      });
    })
    .catch(() => {
      if (!disposed) params.onStatus?.('unavailable');
    });

  return cleanup;
}
