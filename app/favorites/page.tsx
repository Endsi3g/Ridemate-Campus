import type { Metadata } from 'next';
import { FavoritesView } from '@/components/FavoritesView';

export const metadata: Metadata = {
  title: 'Favoris',
  description: 'Vos trajets de covoiturage sauvegardés sur RideMate Campus.',
};

export default function FavoritesPage() {
  return <FavoritesView />;
}
