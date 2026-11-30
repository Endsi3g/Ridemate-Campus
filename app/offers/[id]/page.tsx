import type { Metadata } from 'next';
import { OfferDetail } from '@/components/OfferDetail';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Trajet #${id}`,
    description:
      'Consultez l’itinéraire, les places disponibles, le partage d’essence indicatif SAAQ et demandez une place en toute sécurité.',
  };
}

export default async function OfferDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const parsed = Number.parseInt(id, 10);
  return <OfferDetail offerId={Number.isFinite(parsed) ? parsed : 0} />;
}
