'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Circle,
  Snowflake,
  Sparkles,
} from 'lucide-react';
import type { UserProfile } from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { computeDriverReadiness } from '@/lib/ridemate-rules';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export function DriverReadinessCard({
  user,
  onSelectItem,
  showPublishLink = false,
  className,
}: {
  user: UserProfile;
  onSelectItem?: (
    key: 'email' | 'vehicle' | 'attestation' | 'profile_or_corridor' | 'winter_tires'
  ) => void;
  showPublishLink?: boolean;
  className?: string;
}) {
  const { t } = useThemeLocale();
  const report = computeDriverReadiness(user);
  const needsWinterNotice =
    report.isWinterSeason && !user.winterTiresEquipped;

  return (
    <Card
      aria-label={t.driver.readiness.title}
      className={cn(
        'rounded-[var(--radius-container)] border border-border bg-surface shadow-none',
        className
      )}
    >
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="font-display text-lg font-semibold text-ink">
              {t.driver.readiness.title}
            </CardTitle>
            <Badge variant={report.score >= 100 ? 'success' : 'warning'}>
              {report.score >= 100
                ? t.driver.readiness.readyBadge
                : t.driver.readiness.incompleteBadge}
            </Badge>
          </div>
          <p className="text-xs text-ink-soft">{t.driver.readiness.subtitle}</p>
        </div>

        <span className="font-mono text-2xl font-bold tabular-nums text-ink">
          {report.score}%
        </span>
      </CardHeader>

      <CardContent className="space-y-4">
        <div
          role="progressbar"
          aria-valuenow={report.score}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2 w-full overflow-hidden rounded-full bg-surface-muted"
        >
          <motion.div
            className="h-full rounded-full bg-brand"
            initial={false}
            animate={{ width: `${Math.min(100, Math.max(0, report.score))}%` }}
            transition={{ duration: 0.24, ease: 'easeOut' }}
          />
        </div>

        {needsWinterNotice && (
          <Alert className="rounded-[var(--radius-control)] border-warning/35 bg-warning/10 p-3 text-ink">
            <Snowflake
              className="h-4 w-4 text-warning"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <AlertDescription className="text-xs text-ink">
              {t.driver.readiness.winterSeasonNotice}
            </AlertDescription>
          </Alert>
        )}

        <ul className="divide-y divide-border">
          {report.items.map((item) => {
            const label = t.driver.readiness.items[item.key];
            const content = (
              <div className="flex min-h-[44px] items-center justify-between gap-3 py-2">
                <span className="flex items-center gap-2.5 text-sm text-ink">
                  {item.done ? (
                    <motion.span
                      initial={{ scale: 0.7 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                      className="inline-flex shrink-0"
                    >
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-success"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </motion.span>
                  ) : (
                    <Circle
                      className="h-4 w-4 shrink-0 text-ink-soft"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={
                      item.done
                        ? 'text-ink-soft line-through'
                        : 'font-medium text-ink'
                    }
                  >
                    {label}
                  </span>
                </span>
                <span className="font-mono text-xs tabular-nums text-ink-soft">
                  +{item.weight}%
                </span>
              </div>
            );

            return (
              <li key={item.key}>
                {onSelectItem && !item.done ? (
                  <button
                    type="button"
                    onClick={() => onSelectItem(item.key)}
                    className="w-full rounded-[var(--radius-control)] px-1 text-left transition-[transform,background-color] duration-150 hover:bg-surface-muted/60 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                  >
                    {content}
                  </button>
                ) : (
                  content
                )}
              </li>
            );
          })}
        </ul>

        {showPublishLink && report.readyToPublish && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <Link
              href="/publish"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface-muted px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface"
            >
              <Sparkles className="h-4 w-4 text-brand" aria-hidden="true" />
              {t.driver.readiness.ctaPublishNow}
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
