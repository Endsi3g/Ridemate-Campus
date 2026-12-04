import type { Metadata } from 'next';
import { MyOffersView } from '@/components/MyOffersView';

export const metadata: Metadata = {
  title: 'Mes offres',
  description:
    'Centre de contrôle conducteur : ajustez vos places, acceptez les demandes et republiez vos trajets campus.',
};

export default function MyOffersPage() {
  return <MyOffersView />;
}
