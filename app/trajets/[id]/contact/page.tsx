import type { Metadata } from 'next';
import { ContactBookingFlow } from '@/components/ContactBookingFlow';

export const metadata: Metadata = {
  title: 'Demander une place',
  description:
    'Choisissez votre nombre de places et un point de rencontre public éclairé pour envoyer votre demande au conducteur.',
};

export default async function ContactTrajetPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const parsed = Number.parseInt(id, 10);
  return <ContactBookingFlow offerId={Number.isFinite(parsed) ? parsed : 0} />;
}
