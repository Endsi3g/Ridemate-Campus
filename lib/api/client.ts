import { MockApiClient } from '@/lib/mock/mock-client';
import { HttpApiClient } from './http-client';
import type { RideMateApiClient } from './types';

export * from './types';

/**
 * On branch dev/frontend, Mock Mode is enabled by default unless
 * NEXT_PUBLIC_USE_MOCK_DATA is explicitly set to "false".
 */
export function isMockMode(): boolean {
  return process.env.NEXT_PUBLIC_USE_MOCK_DATA !== 'false';
}

let cachedClient: RideMateApiClient | null = null;

export function getApiClient(): RideMateApiClient {
  if (cachedClient) return cachedClient;
  cachedClient = isMockMode() ? new MockApiClient() : new HttpApiClient();
  return cachedClient;
}
