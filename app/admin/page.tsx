import type { Metadata } from 'next';
import React from 'react';
import { AdminApprovalsView } from '@/components/AdminApprovalsView';

export const metadata: Metadata = {
  title: 'Administration CSSDA — RideMate',
  description:
    'Validation des élèves autorisés et approbation des conducteurs du Centre de services scolaire des Affluents.',
};

export default function AdminPage() {
  return <AdminApprovalsView />;
}
