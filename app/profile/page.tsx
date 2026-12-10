import type { Metadata } from 'next';
import { ProfileView } from '@/components/ProfileView';

export const metadata: Metadata = {
  title: 'Profil — Identité & préférences',
  description:
    'Modifiez votre identité CSSDA, photo de profil, bannière, préférences d’affichage et informations de véhicule.',
};

export default function ProfilePage() {
  return <ProfileView pageMode="profile" />;
}
