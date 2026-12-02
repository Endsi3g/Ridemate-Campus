'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Car,
  Download,
  FileSpreadsheet,
  Leaf,
  Route,
  Users,
} from 'lucide-react';
import type {
  DriverFuelLedgerEntry,
  DriverLedgerSummary,
} from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useAnalytics } from '@/components/providers/AnalyticsProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip } from '@/components/Tooltip';
import { getApiClient, type ApiError } from '@/lib/api/client';
import {
  buildDriverLedgerCsv,
  summarizeDriverLedger,
} from '@/lib/ridemate-rules';
import { formatRideDate } from '@/lib/i18n';

type PeriodKey = 'month' | 'term' | 'all';

/**
 * Carnet de trajets & impact — 100 % gratuit (0 $ partout).
 * Built with official shadcn/ui Table (desktop), Cards (mobile), Tabs, and Alert.
 */
export function DriverSaaqLedgerView() {
  const router = useRouter();
  const { t, locale } = useThemeLocale();
  const { currentUser, sessionReady } = useRideMateStore();
  const { track } = useAnalytics();
  const api = getApiClient();

  const [period, setPeriod] = useState<PeriodKey>('all');
  const [ledgerState, setLedgerState] = useState<{
    period: PeriodKey;
    entries: DriverFuelLedgerEntry[];
    summary: DriverLedgerSummary;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    void api
      .listDriverLedger(period)
      .then((res) => {
        if (active) {
          setLedgerState({
            period,
            entries: res.entries,
            summary: res.summary,
            error: null,
          });
        }
      })
      .catch((err) => {
        if (!active) return;
        const apiErr = err as ApiError;
        setLedgerState({
          period,
          entries: [],
          summary: summarizeDriverLedger([]),
          error: apiErr.isOffline
            ? t.errors.offlineAction
            : t.errors.networkAction,
        });
      });
    return () => {
      active = false;
    };
  }, [api, currentUser, period, t.errors.networkAction, t.errors.offlineAction]);

  if (!sessionReady) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
        <Skeleton className="h-9 w-64" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <Skeleton className="h-60 w-full" />
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <EmptyState
          variant="no-permission"
          title={t.errors.signInRequiredTitle}
          body={t.errors.signInRequiredBody}
          actionLabel={t.errors.signInCta}
          onAction={() => router.push('/auth?next=/my-offers/ledger')}
        />
      </div>
    );
  }

  const loading = ledgerState?.period !== period;
  const entries = ledgerState?.period === period ? ledgerState.entries : [];
  const summary =
    ledgerState?.period === period
      ? ledgerState.summary
      : summarizeDriverLedger([]);
  const loadError = ledgerState?.period === period ? ledgerState.error : null;

  const handleExportCsv = () => {
    const csv = buildDriverLedgerCsv(entries, locale);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ridemate-cssda-impact-${period}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    track('driver_ledger_exported', { format: 'csv', count: entries.length });
  };

  const handleExportJson = () => {
    // Strictly zero monetary fields in JSON export
    const payload = {
      exportedAt: new Date().toISOString(),
      period,
      summary: {
        totalRides: summary.totalRides,
        totalKm: summary.totalKm,
        totalCo2Kg: summary.totalCo2Kg,
        avgOccupancyPct: summary.avgOccupancyPct,
      },
      entries: entries.map((e) => ({
        date: e.departureIso,
        corridor: e.corridor,
        distanceKm: e.distanceKm,
        onboardPassengers: e.onboardPassengers,
        seatsOffered: e.seatsOffered,
        powertrain: e.powertrain,
        co2SavedKg: e.co2SavedKg,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ridemate-cssda-impact-${period}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    track('driver_ledger_exported', { format: 'json', count: entries.length });
  };

  return (
    <div className="w-full px-4 py-6 sm:px-6 lg:py-8">
      <Link
        href="/my-offers"
        className="inline-flex min-h-[40px] items-center gap-2 text-sm font-medium text-ink-soft hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t.driver.ledger.backToMyOffers}
      </Link>

      <header className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-bold text-ink">
            {t.driver.ledger.heading}
          </h1>
          <p className="text-sm text-ink-soft">{t.driver.ledger.subheading}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Tooltip content={t.driver.ledger.exportCsvCta}>
            <Button
              variant="primary"
              size="default"
              disabled={entries.length === 0}
              onClick={handleExportCsv}
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              {t.driver.ledger.exportCsvCta}
            </Button>
          </Tooltip>
          <Tooltip content={t.driver.ledger.exportJsonCta}>
            <Button
              variant="outline"
              size="default"
              disabled={entries.length === 0}
              onClick={handleExportJson}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {t.driver.ledger.exportJsonCta}
            </Button>
          </Tooltip>
        </div>
      </header>

      {/* Period Switcher (shadcn Tabs) */}
      <Tabs
        value={period}
        onValueChange={(v) => {
          if (v === 'month' || v === 'term' || v === 'all') setPeriod(v);
        }}
        className="mt-6"
      >
        <TabsList className="h-10 rounded-[var(--radius-control)] bg-surface-muted p-1">
          <TabsTrigger value="month" className="px-3 text-xs font-medium">
            {t.driver.ledger.periodMonth}
          </TabsTrigger>
          <TabsTrigger value="term" className="px-3 text-xs font-medium">
            {t.driver.ledger.periodTerm}
          </TabsTrigger>
          <TabsTrigger value="all" className="px-3 text-xs font-medium">
            {t.driver.ledger.periodAll}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* 4 Zero-Dollar Tabular KPIs (Linear/Vercel precision) */}
      <dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card className="rounded-[var(--radius-container)] border border-border bg-surface shadow-none transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-[1px] hover:border-brand/30 hover:shadow-[var(--shadow-elevated)]">
          <CardContent className="p-4">
            <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.05em] text-ink-soft">
              <Car className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
              {t.driver.ledger.kpiRides}
            </dt>
            <dd className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-ink">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={period}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14 }}
                  className="inline-block"
                >
                  {summary.totalRides}
                </motion.span>
              </AnimatePresence>
            </dd>
          </CardContent>
        </Card>

        <Card className="rounded-[var(--radius-container)] border border-border bg-surface shadow-none transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-[1px] hover:border-brand/30 hover:shadow-[var(--shadow-elevated)]">
          <CardContent className="p-4">
            <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.05em] text-ink-soft">
              <Route className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
              {t.driver.ledger.kpiKm}
            </dt>
            <dd className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-ink">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={period}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14 }}
                  className="inline-block"
                >
                  {summary.totalKm} {t.common.kmUnit}
                </motion.span>
              </AnimatePresence>
            </dd>
          </CardContent>
        </Card>

        <Card className="rounded-[var(--radius-container)] border border-border bg-surface shadow-none transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-[1px] hover:border-brand/30 hover:shadow-[var(--shadow-elevated)]">
          <CardContent className="p-4">
            <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.05em] text-ink-soft">
              <Leaf className="h-3.5 w-3.5 text-success" aria-hidden="true" />
              {t.driver.ledger.kpiCo2}
            </dt>
            <dd className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-ink">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={period}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14 }}
                  className="inline-block"
                >
                  {summary.totalCo2Kg} kg
                </motion.span>
              </AnimatePresence>
            </dd>
          </CardContent>
        </Card>

        <Card className="rounded-[var(--radius-container)] border border-border bg-surface shadow-none transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-[1px] hover:border-brand/30 hover:shadow-[var(--shadow-elevated)]">
          <CardContent className="p-4">
            <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.05em] text-ink-soft">
              <Users className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
              {t.driver.ledger.kpiOccupancy}
            </dt>
            <dd className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-ink">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={period}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14 }}
                  className="inline-block"
                >
                  {summary.avgOccupancyPct}%
                </motion.span>
              </AnimatePresence>
            </dd>
          </CardContent>
        </Card>
      </dl>

      {loadError && (
        <div className="mt-6">
          <ErrorBanner
            whatHappened={t.errors.whatHappenedDefault}
            whatToDo={loadError}
          />
        </div>
      )}

      {/* Completed Rides Impact Table (Desktop) + Cards (Mobile) */}
      <div className="mt-6">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${period}-${loading ? 'loading' : entries.length}`}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
          >
            {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : entries.length === 0 ? (
          <EmptyState
            variant="first-run"
            title={t.driver.ledger.emptyTitle}
            body={t.driver.ledger.emptyBody}
            actionLabel={t.driver.ledger.emptyCta}
            onAction={() => router.push('/my-offers')}
          />
        ) : (
          <>
            {/* Desktop Linear-style shadcn Table */}
            <div className="hidden overflow-hidden rounded-[var(--radius-container)] border border-border bg-surface md:block">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="text-xs uppercase tracking-[0.05em] text-ink-soft">
                      {t.driver.ledger.colDate}
                    </TableHead>
                    <TableHead className="text-xs uppercase tracking-[0.05em] text-ink-soft">
                      {t.driver.ledger.colCorridor}
                    </TableHead>
                    <TableHead className="text-right text-xs uppercase tracking-[0.05em] text-ink-soft">
                      {t.driver.ledger.colDistance}
                    </TableHead>
                    <TableHead className="text-right text-xs uppercase tracking-[0.05em] text-ink-soft">
                      {t.driver.ledger.colPassengers}
                    </TableHead>
                    <TableHead className="text-xs uppercase tracking-[0.05em] text-ink-soft">
                      {t.driver.ledger.colPowertrain}
                    </TableHead>
                    <TableHead className="text-right text-xs uppercase tracking-[0.05em] text-ink-soft">
                      {t.driver.ledger.colCo2}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {entries.map((entry) => (
                    <TableRow key={entry.id} className="border-border">
                      <TableCell className="font-mono text-xs tabular-nums text-ink-soft">
                        {formatRideDate(entry.departureIso, locale)}
                      </TableCell>
                      <TableCell className="font-medium text-ink">
                        {entry.corridor}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums text-ink">
                        {entry.distanceKm} {t.common.kmUnit}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums text-ink">
                        {entry.onboardPassengers}/{entry.seatsOffered}
                      </TableCell>
                      <TableCell>
                        <Badge variant="neutral">
                          {t.driver.vehicle.powertrains[entry.powertrain]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tabular-nums text-success">
                        {entry.co2SavedKg} kg
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Mobile stacked Cards */}
            <ul className="space-y-3 md:hidden">
              {entries.map((entry) => (
                <li key={entry.id}>
                  <Card className="rounded-[var(--radius-container)] border border-border bg-surface shadow-none">
                    <CardContent className="space-y-2 p-4">
                      <div className="flex items-center justify-between gap-2 font-mono text-xs tabular-nums text-ink-soft">
                        <span>{formatRideDate(entry.departureIso, locale)}</span>
                        <span className="font-semibold text-success">
                          {entry.co2SavedKg} kg CO₂
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-ink">
                        {entry.corridor}
                      </h3>
                      <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums text-ink-soft">
                        <span>
                          {entry.distanceKm} {t.common.kmUnit}
                        </span>
                        <span>·</span>
                        <span>
                          {entry.onboardPassengers}/{entry.seatsOffered}{' '}
                          {t.driver.ledger.colPassengers.toLowerCase()}
                        </span>
                        <Badge variant="neutral" className="ml-auto font-sans">
                          {t.driver.vehicle.powertrains[entry.powertrain]}
                        </Badge>
                      </div>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          </>
        )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
