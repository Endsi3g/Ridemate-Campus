'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { EmptyState } from '@/components/ui/empty-state';

export default function NotFound() {
  const router = useRouter();
  const { t } = useThemeLocale();

  return (
    <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
      <EmptyState
        variant="no-results"
        title={t.errors.notFoundTitle}
        body={t.errors.notFoundBody}
        actionLabel={t.errors.notFoundCta}
        onAction={() => router.push('/trajets')}
        secondaryActionLabel={t.nav.home}
        onSecondaryAction={() => router.push('/')}
      />
    </div>
  );
}
