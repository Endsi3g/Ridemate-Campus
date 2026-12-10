'use client';

import React, { useSyncExternalStore } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft, Compass, Home, MapPinOff } from 'lucide-react';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { Button } from '@/components/ui/button';

const emptySubscribe = () => () => {};

export default function NotFound() {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useThemeLocale();
  const displayPath = useSyncExternalStore(
    emptySubscribe,
    () => (pathname && pathname !== '/_not-found' ? pathname : null),
    () => null
  );

  return (
    <div className="mx-auto max-w-[720px] px-4 py-12 sm:px-6 sm:py-16">
      <section
        role="alert"
        aria-labelledby="not-found-title"
        className="flex flex-col items-center rounded-[var(--radius-container)] border border-border bg-surface px-6 py-12 text-center sm:px-10"
      >
        <div className="mb-4 flex size-12 items-center justify-center rounded-[var(--radius-control)] bg-surface-muted text-ink-soft">
          <MapPinOff className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
        </div>

        <span className="mb-3 rounded-full border border-border bg-surface-muted px-3 py-1 font-mono text-xs font-semibold tabular-nums text-ink-soft">
          {t.errors.notFoundCode}
        </span>

        <p
          aria-hidden="true"
          className="font-mono text-5xl font-bold tracking-tight tabular-nums text-ink"
        >
          404
        </p>

        <h1
          id="not-found-title"
          className="mt-3 font-display text-2xl font-semibold text-ink"
        >
          {t.errors.notFoundTitle}
        </h1>

        <p className="mt-2 max-w-[65ch] text-base leading-relaxed text-ink-soft">
          {t.errors.notFoundBody}
        </p>

        {displayPath && (
          <p className="mt-4 max-w-full break-all rounded-[var(--radius-control)] border border-border bg-surface-muted px-3 py-1.5 font-mono text-xs text-ink-soft">
            <span>{t.errors.notFoundPathLabel}: </span>
            <span className="text-ink">{displayPath}</span>
          </p>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button
            variant="primary"
            className="min-h-[44px]"
            onClick={() => router.push('/trajets')}
          >
            <Compass className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{t.errors.notFoundCta}</span>
          </Button>

          <Button
            variant="outline"
            className="min-h-[44px]"
            onClick={() => router.back()}
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{t.errors.notFoundBack}</span>
          </Button>

          <Button
            variant="outline"
            className="min-h-[44px]"
            onClick={() => router.push('/')}
          >
            <Home className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{t.nav.home}</span>
          </Button>
        </div>
      </section>
    </div>
  );
}
