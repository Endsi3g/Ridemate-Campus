'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Building2, MapPin, Search } from 'lucide-react';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { SEED_SCHOOLS } from '@/lib/mock/seed-data';
import {
  getSchoolSlug,
  groupSchoolsByCategory,
  localizeSchoolName,
} from '@/lib/ridemate-rules';

export function SchoolsDirectoryView() {
  const { t, locale } = useThemeLocale();
  const { schools: storeSchools } = useRideMateStore();
  const [query, setQuery] = useState('');

  const allSchools = storeSchools.length > 0 ? storeSchools : SEED_SCHOOLS;
  const groups = useMemo(() => {
    const clean = query
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    const filtered = clean
      ? allSchools.filter((s) => {
          const haystack = `${s.name} ${s.nameFr ?? ''} ${s.campusLocation}`
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
          return haystack.includes(clean);
        })
      : allSchools;
    return groupSchoolsByCategory(filtered, locale);
  }, [allSchools, query, locale]);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <header className="space-y-3">
        <Badge variant="brand">{t.auth.verifiedBadge}</Badge>
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          {t.schoolsDirectory.heading}
        </h1>
        <p className="max-w-2xl text-base leading-relaxed text-ink-soft">
          {t.schoolsDirectory.subheading}
        </p>

        <div className="relative max-w-lg pt-2">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 mt-1 size-4 -translate-y-1/2 text-ink-soft"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.schoolsDirectory.searchPlaceholder}
            aria-label={t.schoolsDirectory.searchPlaceholder}
            className="h-11 rounded-[var(--radius-control)] border-border bg-surface pl-10 pr-4 text-sm text-ink"
          />
        </div>
      </header>

      {groups.length === 0 ? (
        <div className="rounded-[var(--radius-container)] border border-border bg-surface p-8 text-center text-sm text-ink-soft">
          {t.offers.emptyFilteredTitle}
        </div>
      ) : (
        <div className="space-y-8">
          {groups.map((group) => (
            <section key={group.key} className="space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <h2 className="font-display text-xl font-semibold text-ink">
                  {group.label}
                </h2>
                <span className="font-mono text-xs tabular-nums text-ink-soft">
                  {group.schools.length}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {group.schools.map((school) => {
                  const title = localizeSchoolName(
                    school.nameFr ?? school.name,
                    locale
                  );
                  const slug = getSchoolSlug(school);
                  return (
                    <Link
                      key={school.id}
                      href={`/etablissements/${slug}`}
                      className="group flex flex-col justify-between gap-3 rounded-[var(--radius-container)] border border-border bg-surface p-4 transition-colors duration-150 hover:border-brand/50 hover:bg-surface-muted/40"
                    >
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border bg-surface-muted text-ink-soft transition-colors group-hover:border-brand/30 group-hover:text-brand">
                          <Building2
                            className="size-4"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </span>
                        <div className="min-w-0 space-y-1">
                          <h3 className="text-sm font-semibold text-ink group-hover:text-brand">
                            {title}
                          </h3>
                          <p className="flex items-start gap-1 text-xs text-ink-soft">
                            <MapPin
                              className="mt-0.5 size-3.5 shrink-0"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            <span className="line-clamp-2">
                              {school.campusLocation}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-1 text-xs font-medium text-brand">
                        <span>{t.schoolsDirectory.viewSchool}</span>
                        <ArrowRight
                          className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
