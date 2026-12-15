'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Car,
  Compass,
  Lightbulb,
  Map as MapIcon,
  MessageSquare,
  PlusCircle,
  Shield,
  Users,
} from 'lucide-react';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useAppRouter } from '@/components/layout/RouteTransitionProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type GuideTabId = 'passenger' | 'driver' | 'messaging';

export interface UserGuideViewProps {
  compact?: boolean;
  initialTab?: GuideTabId;
}

export function UserGuideView({
  compact = false,
  initialTab,
}: UserGuideViewProps) {
  const { t } = useThemeLocale();
  const { activeRoleView, currentUser } = useRideMateStore();
  const router = useAppRouter();

  const defaultTab: GuideTabId =
    initialTab ??
    (activeRoleView === 'driver' || currentUser?.commuteRole === 'driver'
      ? 'driver'
      : 'passenger');

  const [activeTab, setActiveTab] = useState<GuideTabId>(defaultTab);

  const tabs: Array<{
    id: GuideTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'passenger', label: t.guide.tabPassenger, icon: Compass },
    { id: 'driver', label: t.guide.tabDriver, icon: Car },
    { id: 'messaging', label: t.guide.tabMessaging, icon: MessageSquare },
  ];

  const intro =
    activeTab === 'passenger'
      ? t.guide.passengerIntro
      : activeTab === 'driver'
        ? t.guide.driverIntro
        : t.guide.messagingIntro;

  const steps =
    activeTab === 'passenger'
      ? t.guide.passengerSteps
      : activeTab === 'driver'
        ? t.guide.driverSteps
        : t.guide.messagingSteps;

  return (
    <section
      aria-labelledby="user-guide-heading"
      className={cn(
        compact
          ? 'space-y-5'
          : 'mx-auto max-w-[960px] space-y-6 px-4 py-8 sm:px-6 sm:py-10'
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Badge variant="neutral">
            <BookOpen className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            {t.guide.badge}
          </Badge>
          {compact ? (
            <h2
              id="user-guide-heading"
              className="font-display text-2xl font-bold tracking-tight text-ink"
            >
              {t.guide.compactHeading}
            </h2>
          ) : (
            <h1
              id="user-guide-heading"
              className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl"
            >
              {t.guide.title}
            </h1>
          )}
          <p className="max-w-[65ch] text-sm leading-relaxed text-ink-soft sm:text-base">
            {compact ? t.guide.compactSubtitle : t.guide.subtitle}
          </p>
        </div>

        {compact && (
          <Link
            href="/guide"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <span>{t.guide.openFullGuide}</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        )}
      </div>

      {/* Role selector tabs */}
      <div
        role="tablist"
        aria-label={t.guide.tabsAria}
        className="grid grid-cols-1 gap-2 rounded-[var(--radius-container)] border border-border bg-surface p-1.5 sm:grid-cols-3"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-control)] px-3 py-2 text-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                selected
                  ? 'bg-brand text-brand-fg'
                  : 'text-ink-soft hover:bg-surface-muted hover:text-ink'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active role guide body */}
      <div
        role="tabpanel"
        className="rounded-[var(--radius-container)] border border-border bg-surface p-5 sm:p-6"
      >
        <p className="text-sm leading-relaxed text-ink sm:text-base">{intro}</p>

        <ol className="mt-5 divide-y divide-border border-t border-border">
          {steps.map((step, index) => (
            <li key={step.title} className="py-4 first:pt-4 last:pb-0">
              <div className="flex items-start gap-3.5">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand/10 font-mono text-xs font-semibold tabular-nums text-brand">
                  0{index + 1}
                </span>
                <div className="min-w-0 space-y-1.5">
                  <h3 className="text-base font-semibold text-ink">{step.title}</h3>
                  <p className="text-sm leading-relaxed text-ink-soft">{step.body}</p>
                  <p className="flex items-start gap-2 rounded-[var(--radius-control)] bg-bg px-3 py-2 text-xs leading-relaxed text-ink-soft">
                    <Lightbulb
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>{step.tip}</span>
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ol>

        {/* Direct action bar */}
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border pt-5">
          {activeTab === 'passenger' && (
            <>
              <Button
                variant={compact ? 'outline' : 'primary'}
                size="touch"
                onClick={() => router.push('/trajets')}
              >
                <Compass className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.guide.passengerCta}</span>
              </Button>
              <Button
                variant="outline"
                size="touch"
                onClick={() => router.push('/planner')}
              >
                <MapIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.onboarding.goPlanner}</span>
              </Button>
            </>
          )}

          {activeTab === 'driver' && (
            <>
              <Button
                variant={compact ? 'outline' : 'primary'}
                size="touch"
                onClick={() => router.push('/publish')}
              >
                <PlusCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.guide.driverPublishCta}</span>
              </Button>
              <Button
                variant="outline"
                size="touch"
                onClick={() => router.push('/my-offers')}
              >
                <Car className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.guide.driverCta}</span>
              </Button>
            </>
          )}

          {activeTab === 'messaging' && (
            <>
              <Button
                variant={compact ? 'outline' : 'primary'}
                size="touch"
                onClick={() => router.push('/messages')}
              >
                <MessageSquare className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.guide.messagingCta}</span>
              </Button>
              <Button
                variant="outline"
                size="touch"
                onClick={() => router.push('/profile/privacy')}
              >
                <Shield className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.guide.safetyCta}</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Role switching & planner clarification */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex items-start gap-3 rounded-[var(--radius-container)] border border-border bg-surface p-4">
          <Users
            className="mt-0.5 h-4 w-4 shrink-0 text-brand"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <p className="text-xs leading-relaxed text-ink-soft sm:text-sm">
            {t.guide.roleSwitchNote}
          </p>
        </div>
        <div className="flex items-start gap-3 rounded-[var(--radius-container)] border border-border bg-surface p-4">
          <MapIcon
            className="mt-0.5 h-4 w-4 shrink-0 text-brand"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <p className="text-xs leading-relaxed text-ink-soft sm:text-sm">
            {t.guide.plannerNote}
          </p>
        </div>
      </div>
    </section>
  );
}
