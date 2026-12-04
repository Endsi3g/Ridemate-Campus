import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { MessagesView } from '@/components/MessagesView';
import { InboxSkeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'Messagerie',
  description:
    'Suivez vos demandes de place, confirmez vos covoitureurs et coordonnez le point de rencontre en toute confidentialité.',
};

export default function MessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <InboxSkeleton />
        </div>
      }
    >
      <MessagesView />
    </Suspense>
  );
}
