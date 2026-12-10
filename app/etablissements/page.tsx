import type { Metadata } from 'next';
import React from 'react';
import { SchoolsDirectoryView } from '@/components/SchoolsDirectoryView';

export const metadata: Metadata = {
  title: 'Les 20 établissements du CSSDA',
  description:
    'Consultez les fiches, adresses, cartes et trajets de covoiturage des 20 écoles secondaires, CFP et centres d’éducation des adultes du CSSDA.',
};

export default function SchoolsDirectoryPage() {
  return <SchoolsDirectoryView />;
}
