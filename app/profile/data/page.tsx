import type { Metadata } from 'next';
import { ProfileView } from '@/components/ProfileView';

export const metadata: Metadata = {
  title: 'Accès aux données & Loi 25',
  description:
    'Téléchargez vos données personnelles (JSON), consultez vos droits Loi 25 du Québec ou supprimez votre compte.',
};

export default function ProfileDataPage() {
  return <ProfileView pageMode="data" />;
}
