import type { Metadata } from 'next';
import { ProfileView } from '@/components/ProfileView';

export const metadata: Metadata = {
  title: 'Confidentialité & notifications',
  description:
    'Contrôlez la visibilité de vos données personnelles (Loi 25), vos notifications (LCAP) et les comptes bloqués.',
};

export default function ProfilePrivacyPage() {
  return <ProfileView pageMode="privacy" />;
}
