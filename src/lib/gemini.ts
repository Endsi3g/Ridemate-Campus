import { GoogleGenAI } from '@google/genai';

let cachedClient: GoogleGenAI | null = null;

export const DEFAULT_GEMINI_MODEL =
  process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';

export const DEFAULT_NEON_AI_MODEL =
  process.env.NEON_AI_GATEWAY_MODEL?.trim() || 'google/gemini-2.5-flash';

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function isNeonAiGatewayConfigured(): boolean {
  return Boolean(
    process.env.NEON_AI_GATEWAY_BASE_URL?.trim() &&
      process.env.NEON_AI_GATEWAY_TOKEN?.trim()
  );
}

function getNeonAiGatewayCredentials(): { baseUrl: string; token: string } | null {
  const baseUrl = process.env.NEON_AI_GATEWAY_BASE_URL?.trim().replace(/\/+$/, '');
  const token = process.env.NEON_AI_GATEWAY_TOKEN?.trim();
  if (!baseUrl || !token) return null;
  return { baseUrl, token };
}

export interface NeonAiModelsStatus {
  configured: boolean;
  reachable: boolean;
  status: number;
  totalModels: number;
  enabledModels: number;
  unavailableReason?: string;
}

export async function checkNeonAiGatewayModels(): Promise<NeonAiModelsStatus> {
  const creds = getNeonAiGatewayCredentials();
  if (!creds) {
    return {
      configured: false,
      reachable: false,
      status: 0,
      totalModels: 0,
      enabledModels: 0,
      unavailableReason: 'not_configured',
    };
  }

  try {
    const res = await fetch(`${creds.baseUrl}/v1/models`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${creds.token}`,
        'User-Agent': 'RideMate-Campus/1.0',
      },
      cache: 'no-store',
    });
    const payload = (await res.json().catch(() => ({}))) as {
      data?: Array<{ enabled?: boolean; unavailable_reason?: string }>;
      error?: { code?: string; message?: string };
    };
    const models = Array.isArray(payload.data) ? payload.data : [];
    const enabledModels = models.filter((m) => m.enabled === true).length;
    const firstReason =
      models.find((m) => typeof m.unavailable_reason === 'string')?.unavailable_reason ||
      payload.error?.code;

    return {
      configured: true,
      reachable: res.ok,
      status: res.status,
      totalModels: models.length,
      enabledModels,
      unavailableReason: firstReason,
    };
  } catch {
    return {
      configured: true,
      reachable: false,
      status: 0,
      totalModels: 0,
      enabledModels: 0,
      unavailableReason: 'network_error',
    };
  }
}

export type NeonAiCompletionResult =
  | { ok: true; text: string; model: string }
  | { ok: false; status: number; reason: string };

export async function generateNeonGatewayText(
  prompt: string,
  options?: { model?: string; systemPrompt?: string }
): Promise<NeonAiCompletionResult> {
  const creds = getNeonAiGatewayCredentials();
  if (!creds) {
    return { ok: false, status: 0, reason: 'not_configured' };
  }

  const model = options?.model?.trim() || DEFAULT_NEON_AI_MODEL;
  const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
  if (options?.systemPrompt?.trim()) {
    messages.push({ role: 'system', content: options.systemPrompt.trim() });
  }
  messages.push({ role: 'user', content: prompt });

  try {
    const res = await fetch(`${creds.baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'RideMate-Campus/1.0',
      },
      body: JSON.stringify({
        model,
        messages,
      }),
      cache: 'no-store',
    });

    const data = (await res.json().catch(() => ({}))) as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { code?: string; type?: string; message?: string };
    };

    if (!res.ok) {
      const reason =
        data.error?.code ||
        data.error?.type ||
        (res.status === 402 || res.status === 403
          ? 'paid_plan_required'
          : `http_${res.status}`);
      return { ok: false, status: res.status, reason };
    }

    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) {
      return { ok: false, status: res.status, reason: 'empty_completion' };
    }

    return { ok: true, text, model };
  } catch {
    return { ok: false, status: 0, reason: 'network_error' };
  }
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'RideMate-Campus/1.0',
        },
      },
    });
  }
  return cachedClient;
}
