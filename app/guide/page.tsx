import type { Metadata } from 'next';
import { UserGuideView } from '@/components/UserGuideView';

export const metadata: Metadata = {
  title: 'Guide d’utilisation',
  description:
    'Guide pratique étape par étape pour utiliser RideMate CSSDA comme passager ou conducteur.',
};

export default function GuidePage() {
  return <UserGuideView />;
}
