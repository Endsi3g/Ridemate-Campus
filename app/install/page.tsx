import type { Metadata } from 'next';
import { MobileAppFlow } from '@/components/MobileAppFlow';

export const metadata: Metadata = {
  title: 'Application mobile',
  description:
    'Installez RideMate Campus sur iPhone ou Android avec notre code QR scannable.',
};

export default function InstallPage() {
  return <MobileAppFlow />;
}
