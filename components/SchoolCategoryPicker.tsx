'use client';

import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  GraduationCap,
  MapPin,
  PlusCircle,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import {
  groupSchoolsByCategory,
  localizeSchoolName,
  normalizeSchoolCategory,
  type Locale,
  type SchoolCategoryKey,
} from '../lib/ridemate-rules';
import type { SchoolItem } from './types';

interface CategoryTheme {
  shortFr: string;
  shortEn: string;
  badgeClass: string;
  headerClass: string;
  activeTabClass: string;
  dotClass: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const CATEGORY_THEMES: Record<SchoolCategoryKey, CategoryTheme> = {
  secondary: {
    shortFr: 'Secondaires',
    shortEn: 'High Schools',
    badgeClass:
      'bg-orange-500/12 text-orange-700 dark:text-orange-300 border-orange-500/25',
    headerClass:
      'bg-orange-500/8 text-orange-800 dark:text-orange-200 border-orange-500/20',
    activeTabClass:
      'bg-[#C2410C] text-white border-[#C2410C] shadow-xs',
    dotClass: 'bg-[#C2410C]',
    Icon: GraduationCap,
  },
  cfp: {
    shortFr: 'CFP',
    shortEn: 'CFP',
    badgeClass:
      'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    headerClass:
      'bg-emerald-500/8 text-emerald-800 dark:text-emerald-200 border-emerald-500/20',
    activeTabClass:
      'bg-emerald-700 text-white border-emerald-700 shadow-xs',
    dotClass: 'bg-emerald-600',
    Icon: Wrench,
  },
  cea: {
    shortFr: 'CEA (Adultes)',
    shortEn: 'CEA (Adult Ed.)',
    badgeClass:
      'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/25',
    headerClass:
      'bg-indigo-500/8 text-indigo-800 dark:text-indigo-200 border-indigo-500/20',
    activeTabClass:
      'bg-indigo-700 text-white border-indigo-700 shadow-xs',
    dotClass: 'bg-indigo-600',
    Icon: BookOpen,
  },
  cegep: {
    shortFr: 'Cégeps',
    shortEn: 'Cégeps',
    badgeClass:
      'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
    headerClass:
      'bg-sky-500/8 text-sky-800 dark:text-sky-200 border-sky-500/20',
    activeTabClass: 'bg-sky-700 text-white border-sky-700 shadow-xs',
    dotClass: 'bg-sky-600',
    Icon: Building2,
  },
  university: {
    shortFr: 'Universités',
    shortEn: 'Universities',
    badgeClass:
      'bg-purple-500/12 text-purple-700 dark:text-purple-300 border-purple-500/25',
    headerClass:
      'bg-purple-500/8 text-purple-800 dark:text-purple-200 border-purple-500/20',
    activeTabClass: 'bg-purple-700 text-white border-purple-700 shadow-xs',
    dotClass: 'bg-purple-600',
    Icon: GraduationCap,
  },
  training_center: {
    shortFr: 'Centres',
    shortEn: 'Centers',
    badgeClass:
      'bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/25',
    headerClass:
      'bg-teal-500/8 text-teal-800 dark:text-teal-200 border-teal-500/20',
    activeTabClass: 'bg-teal-700 text-white border-teal-700 shadow-xs',
    dotClass: 'bg-teal-600',
    Icon: Building2,
  },
  other: {
    shortFr: 'Autres',
    shortEn: 'Other',
    badgeClass:
      'bg-stone-500/12 text-stone-700 dark:text-stone-300 border-stone-500/25',
    headerClass:
      'bg-stone-500/8 text-stone-800 dark:text-stone-200 border-stone-500/20',
    activeTabClass: 'bg-stone-700 text-white border-stone-700 shadow-xs',
    dotClass: 'bg-stone-500',
    Icon: Building2,
  },
};

export interface SchoolCategoryPickerProps {
  id?: string;
  schools: SchoolItem[];
  selectedSchoolId: number;
  locale: Locale;
  onSelectSchool: (schoolId: number) => void;
  onSelectOther?: () => void;
  isOtherSelected?: boolean;
  /** When true, displays a compact trigger button that expands the rich picker on click */
  collapsible?: boolean;
  /** Surface variant to match both editorial theme tokens and modal light stone styling */
  variant?: 'editorial' | 'stone';
}

export function SchoolCategoryPicker({
  id,
  schools,
  selectedSchoolId,
  locale,
  onSelectSchool,
  onSelectOther,
  isOtherSelected = false,
  collapsible = false,
  variant = 'editorial',
}: SchoolCategoryPickerProps) {
  const [expanded, setExpanded] = useState(!collapsible);
  const [activeCategory, setActiveCategory] = useState<
    SchoolCategoryKey | 'all'
  >('all');
  const [query, setQuery] = useState('');

  const allGroups = useMemo(
    () => groupSchoolsByCategory(schools, locale),
    [schools, locale]
  );

  const selectedSchool = useMemo(
    () => schools.find((s) => s.id === selectedSchoolId) ?? schools[0] ?? null,
    [schools, selectedSchoolId]
  );

  const selectedCategory: SchoolCategoryKey = selectedSchool
    ? normalizeSchoolCategory(selectedSchool.institutionType, selectedSchool.name)
    : 'secondary';
  const selectedTheme = CATEGORY_THEMES[selectedCategory];
  const SelectedIcon = selectedTheme.Icon;

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allGroups
      .filter((g) => activeCategory === 'all' || g.key === activeCategory)
      .map((g) => ({
        ...g,
        schools: g.schools.filter((s) => {
          if (!q) return true;
          const locName = localizeSchoolName(s.name, locale).toLowerCase();
          return (
            s.name.toLowerCase().includes(q) ||
            locName.includes(q) ||
            (s.campusLocation ?? '').toLowerCase().includes(q)
          );
        }),
      }))
      .filter((g) => g.schools.length > 0);
  }, [allGroups, activeCategory, query, locale]);

  const containerSurface =
    variant === 'stone'
      ? 'border-stone-300 bg-white text-stone-900'
      : 'border-border bg-bg text-ink';

  const cardSurface =
    variant === 'stone'
      ? 'border-stone-200 bg-stone-50/70 hover:bg-white hover:border-stone-300'
      : 'border-border bg-surface hover:border-brand/40';

  const mutedText = variant === 'stone' ? 'text-stone-500' : 'text-ink-soft';

  const handlePick = (schoolId: number) => {
    onSelectSchool(schoolId);
    if (collapsible) {
      setExpanded(false);
    }
  };

  return (
    <div className="space-y-2.5">
      {collapsible && (
        <button
          id={id}
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className={`w-full min-h-[50px] px-3.5 py-2 rounded-xl border ${containerSurface} flex items-center justify-between gap-2.5 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${selectedTheme.badgeClass}`}
            >
              <SelectedIcon className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-semibold truncate">
                  {isOtherSelected
                    ? locale === 'fr'
                      ? 'Autre établissement (Google Places)'
                      : 'Other school (Google Places)'
                    : selectedSchool
                      ? localizeSchoolName(selectedSchool.name, locale)
                      : locale === 'fr'
                        ? 'Choisir un établissement'
                        : 'Select an institution'}
                </span>
                {!isOtherSelected && selectedSchool && (
                  <span
                    className={`inline-flex items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded-full border ${selectedTheme.badgeClass}`}
                  >
                    {locale === 'en'
                      ? selectedTheme.shortEn
                      : selectedTheme.shortFr}
                  </span>
                )}
              </div>
              {!isOtherSelected && selectedSchool?.campusLocation && (
                <p className={`text-[11px] truncate ${mutedText}`}>
                  {selectedSchool.campusLocation}
                </p>
              )}
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 shrink-0 transition-transform ${mutedText} ${
              expanded ? 'rotate-180' : ''
            }`}
          />
        </button>
      )}

      {expanded && (
        <div
          className={`rounded-2xl border p-3 space-y-3 ${
            variant === 'stone'
              ? 'border-stone-200 bg-stone-50/60'
              : 'border-border bg-bg'
          }`}
        >
          {/* Category Filter Pills */}
          <div
            role="tablist"
            aria-label={
              locale === 'fr'
                ? 'Filtrer par catégorie d’établissement'
                : 'Filter by institution category'
            }
            className="flex flex-wrap gap-1.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === 'all'}
              onClick={() => setActiveCategory('all')}
              className={`px-2.5 py-1.5 rounded-full text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 ${
                activeCategory === 'all'
                  ? variant === 'stone'
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-ink text-bg border-ink'
                  : variant === 'stone'
                    ? 'bg-white text-stone-700 border-stone-200 hover:border-stone-300'
                    : 'bg-surface text-ink-soft border-border hover:text-ink'
              }`}
            >
              <span>{locale === 'fr' ? 'Toutes' : 'All'}</span>
              <span className="opacity-75 text-[11px] tabular-nums">
                ({schools.length})
              </span>
            </button>

            {allGroups.map((group) => {
              const theme = CATEGORY_THEMES[group.key];
              const Icon = theme.Icon;
              const isActive = activeCategory === group.key;
              return (
                <button
                  key={group.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveCategory(group.key)}
                  className={`px-2.5 py-1.5 rounded-full text-xs font-semibold border transition-all inline-flex items-center gap-1.5 ${
                    isActive
                      ? theme.activeTabClass
                      : variant === 'stone'
                        ? 'bg-white text-stone-700 border-stone-200 hover:border-stone-300'
                        : 'bg-surface text-ink border-border hover:border-brand/40'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{locale === 'en' ? theme.shortEn : theme.shortFr}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-black/5 dark:bg-white/10'
                    }`}
                  >
                    {group.schools.length}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Instant Search Input */}
          <div className="relative">
            <Search
              className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${mutedText}`}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                locale === 'fr'
                  ? 'Rechercher une école, un CFP, un CEA ou une ville…'
                  : 'Search school, CFP, CEA, or city…'
              }
              className={`w-full min-h-[38px] pl-8 pr-8 py-1.5 text-xs rounded-xl border focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand ${
                variant === 'stone'
                  ? 'border-stone-200 bg-white text-stone-900 placeholder:text-stone-400'
                  : 'border-border bg-surface text-ink placeholder:text-ink-soft/70'
              }`}
            />
            {query && (
              <button
                type="button"
                aria-label={locale === 'fr' ? 'Effacer' : 'Clear'}
                onClick={() => setQuery('')}
                className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-black/5 ${mutedText}`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Categorized School Sections */}
          <div className="max-h-64 overflow-y-auto space-y-3 pr-1">
            {filteredGroups.length === 0 ? (
              <p className={`text-xs text-center py-4 ${mutedText}`}>
                {locale === 'fr'
                  ? 'Aucun établissement ne correspond à cette recherche.'
                  : 'No institution matches your search.'}
              </p>
            ) : (
              filteredGroups.map((group) => {
                const theme = CATEGORY_THEMES[group.key];
                const Icon = theme.Icon;
                return (
                  <div key={group.key} className="space-y-1.5">
                    <div
                      className={`sticky top-0 z-10 px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 backdrop-blur-xs ${theme.headerClass}`}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider">
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{group.label}</span>
                      </div>
                      <span className="text-[11px] font-bold tabular-nums opacity-80">
                        {group.schools.length}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5">
                      {group.schools.map((school) => {
                        const isSelected =
                          !isOtherSelected && school.id === selectedSchoolId;
                        const displayName = localizeSchoolName(
                          school.name,
                          locale
                        );
                        return (
                          <button
                            key={school.id}
                            type="button"
                            onClick={() => handlePick(school.id)}
                            className={`w-full px-3 py-2 rounded-xl border text-left transition-all flex items-center justify-between gap-2.5 ${
                              isSelected
                                ? variant === 'stone'
                                  ? 'border-[#C2410C] bg-[#C2410C]/8 ring-1 ring-[#C2410C]/30'
                                  : 'border-brand bg-brand/8 ring-1 ring-brand/30'
                                : cardSurface
                            }`}
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${theme.dotClass}`}
                                />
                                <span className="text-xs sm:text-sm font-semibold truncate">
                                  {displayName}
                                </span>
                                {school.verifiedByGoogle && (
                                  <span className="text-[10px] font-semibold text-emerald-600">
                                    ✓
                                  </span>
                                )}
                              </div>
                              {school.campusLocation && (
                                <p
                                  className={`text-[11px] flex items-center gap-1 truncate pl-3.5 ${mutedText}`}
                                >
                                  <MapPin className="w-3 h-3 shrink-0 opacity-70" />
                                  <span className="truncate">
                                    {school.campusLocation}
                                  </span>
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`hidden sm:inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded-full border ${theme.badgeClass}`}
                              >
                                {locale === 'en'
                                  ? theme.shortEn
                                  : theme.shortFr}
                              </span>
                              {isSelected && (
                                <CheckCircle2
                                  className={`w-4 h-4 shrink-0 ${
                                    variant === 'stone'
                                      ? 'text-[#C2410C]'
                                      : 'text-brand'
                                  }`}
                                />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}

            {onSelectOther && (
              <button
                type="button"
                onClick={() => {
                  onSelectOther();
                  if (collapsible) setExpanded(false);
                }}
                className={`w-full px-3 py-2.5 rounded-xl border text-left text-xs font-semibold flex items-center gap-2 transition-colors ${
                  isOtherSelected
                    ? 'border-brand bg-brand/10 text-brand'
                    : variant === 'stone'
                      ? 'border-dashed border-stone-300 bg-white hover:border-[#C2410C] text-[#C2410C]'
                      : 'border-dashed border-border bg-surface hover:border-brand text-brand'
                }`}
              >
                <PlusCircle className="w-4 h-4 shrink-0" />
                <span>
                  {locale === 'fr'
                    ? 'Autre école / Centre de formation (vérifier sur Google)'
                    : 'Other school / Training center (verify via Google)'}
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
