import type { Metadata } from 'next';
import { DriverLiveCockpit } from '@/components/driver/DriverLiveCockpit';

export const metadata: Metadata = {
  title: 'Écran de conduite',
  description:
    'Vue conducteur mobile en direct pour l’embarquement des passagers, les points de rencontre et le trajet vers le campus.',
};

export default async function DriverLivePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const offerId = Number(id);
  return (
    <DriverLiveCockpit offerId={Number.isFinite(offerId) ? offerId : 0} />
  );
}
