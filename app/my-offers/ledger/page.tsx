import type { Metadata } from 'next';
import { DriverSaaqLedgerView } from '@/components/driver/DriverSaaqLedgerView';

export const metadata: Metadata = {
  title: 'Carnet de trajets & impact',
  description:
    'Suivi personnel 100 % gratuit de vos trajets partagés au CSSDA, kilomètres parcourus et CO₂ évité.',
};

export default function DriverLedgerPage() {
  return <DriverSaaqLedgerView />;
}
