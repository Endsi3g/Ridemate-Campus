import type { Metadata } from 'next';
import { OnboardingFlowView } from '@/components/AuthAndOnboardingFlow';

export const metadata: Metadata = {
  title: 'Configuration du profil',
  description:
    'Configurez votre établissement, votre rôle et vos préférences de covoiturage sur RideMate Campus.',
};

export default function OnboardingPage() {
  return <OnboardingFlowView />;
}
