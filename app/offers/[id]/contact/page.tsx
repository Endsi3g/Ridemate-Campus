import { redirect } from 'next/navigation';

function buildQuery(sp: Record<string, string | string[] | undefined>): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (Array.isArray(v)) {
      for (const item of v) params.append(k, item);
    } else if (typeof v === 'string') {
      params.set(k, v);
    }
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export default async function LegacyOfferContactRedirectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  redirect(`/trajets/${id}/contact${buildQuery(sp)}`);
}
