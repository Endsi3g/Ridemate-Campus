const VALID_FUNCTION_SLUG = /^[a-z0-9]{1,20}$/;

export function buildNeonFunctionBaseUrl(
  slug: string,
  env: Readonly<Record<string, string | undefined>> = process.env
): string | null {
  if (!VALID_FUNCTION_SLUG.test(slug)) {
    return null;
  }
  const branchId = env.NEON_BRANCH_ID?.trim();
  const suffixRaw = env.NEON_FUNCTION_HOST_SUFFIX?.trim();
  if (!branchId || !suffixRaw) {
    return null;
  }
  const suffix = suffixRaw.startsWith('.') ? suffixRaw : `.${suffixRaw}`;
  return `https://${branchId}-${slug}${suffix}`;
}

export function getHelloFunctionUrl(): string | null {
  const override = process.env.NEON_HELLO_FUNCTION_URL?.trim();
  if (override) {
    return override.replace(/\/+$/, '');
  }
  return buildNeonFunctionBaseUrl('hello', process.env);
}

export function isNeonFunctionConfigured(): boolean {
  return Boolean(getHelloFunctionUrl());
}

export async function invokeHelloFunction(): Promise<{
  ok: boolean;
  status: number;
  url: string | null;
  data?: unknown;
}> {
  const url = getHelloFunctionUrl();
  if (!url) {
    return { ok: false, status: 0, url: null };
  }

  try {
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
    });
    const data = await res.json().catch(() => null);
    return {
      ok: res.ok,
      status: res.status,
      url,
      data,
    };
  } catch {
    return { ok: false, status: 0, url };
  }
}
