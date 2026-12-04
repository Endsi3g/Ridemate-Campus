import type { Metadata } from 'next';
import { ProfileView } from '@/components/ProfileView';

export const metadata: Metadata = {
  title: 'Profil & confidentialité',
  description:
    'Gérez votre identité campus, votre véhicule, vos préférences et vos droits Loi 25.',
};

export default function ProfilePage() {
  return <ProfileView />;
}
