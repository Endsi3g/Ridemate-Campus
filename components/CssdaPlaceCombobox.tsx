'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronsUpDown,
  Flag,
  GraduationCap,
  MapPin,
  School,
  Search,
  X,
} from 'lucide-react';
import type { SchoolItem } from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  groupSchoolsByCategory,
  localizeSchoolName,
} from '@/lib/ridemate-rules';
import { cn } from '@/lib/utils';

type PlaceCategory = 'all' | 'hub' | 'cfp' | 'cea' | 'secondary';

interface PlaceOption {
  id: string;
  value: string;
  label: string;
  subtitle: string;
  category: Exclude<PlaceCategory, 'all'>;
  searchIndex: string;
}

const TRANSIT_HUBS: Array<{ value: string; subtitle: string }> = [
  {
    value: 'Repentigny — Secteur Le Gardeur',
    subtitle: 'Repentigny · Lanaudière-Sud',
  },
  {
    value: 'Repentigny — Boul. Brien (Centre)',
    subtitle: 'Repentigny · Lanaudière-Sud',
  },
  {
    value: 'Terrebonne — Boul. des Seigneurs',
    subtitle: 'Terrebonne · Lanaudière-Sud',
  },
  {
    value: 'Mascouche — Centre-ville',
    subtitle: 'Mascouche · Lanaudière-Sud',
  },
  {
    value: "L'Assomption — Centre-ville",
    subtitle: "L'Assomption · Lanaudière-Sud",
  },
  {
    value: 'Charlemagne — Rue Notre-Dame',
    subtitle: 'Charlemagne · Lanaudière-Sud',
  },
];

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function CategoryIcon({
  category,
  className = 'h-4 w-4 shrink-0',
}: {
  category: Exclude<PlaceCategory, 'all'>;
  className?: string;
}) {
  switch (category) {
    case 'hub':
      return <MapPin className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'cfp':
      return <GraduationCap className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'cea':
      return <BookOpen className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'secondary':
      return <School className={className} strokeWidth={1.75} aria-hidden="true" />;
  }
}

export interface CssdaPlaceComboboxProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  schools: SchoolItem[];
  variant?: 'departure' | 'destination';
}

export function CssdaPlaceCombobox({
  id,
  value,
  onChange,
  placeholder,
  schools,
  variant = 'departure',
}: CssdaPlaceComboboxProps) {
  const { t, locale } = useThemeLocale();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<PlaceCategory>('all');
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const allOptions = useMemo<PlaceOption[]>(() => {
    const grouped = groupSchoolsByCategory(schools, locale);
    const items: PlaceOption[] = [];

    for (const hub of TRANSIT_HUBS) {
      items.push({
        id: `hub:${hub.value}`,
        value: hub.value,
        label: hub.value,
        subtitle: hub.subtitle,
        category: 'hub',
        searchIndex: normalizeSearch(`${hub.value} ${hub.subtitle}`),
      });
    }

    for (const group of grouped) {
      const category: 'cfp' | 'cea' | 'secondary' =
        group.key === 'cfp' || group.key === 'cea' ? group.key : 'secondary';
      for (const s of group.schools) {
        const display = localizeSchoolName(s.name, locale);
        items.push({
          id: `${category}:${s.id}`,
          value: s.name,
          label: display,
          subtitle: s.campusLocation,
          category,
          searchIndex: normalizeSearch(
            `${s.name} ${display} ${s.campusLocation} ${category}`
          ),
        });
      }
    }

    return items;
  }, [schools, locale]);

  const filteredOptions = useMemo(() => {
    const q = normalizeSearch(query);
    return allOptions.filter((opt) => {
      if (activeCategory !== 'all' && opt.category !== activeCategory) {
        return false;
      }
      if (!q) return true;
      return opt.searchIndex.includes(q);
    });
  }, [allOptions, activeCategory, query]);

  const groupedVisible = useMemo(() => {
    const order: Array<Exclude<PlaceCategory, 'all'>> = [
      'hub',
      'cfp',
      'cea',
      'secondary',
    ];
    const labels: Record<Exclude<PlaceCategory, 'all'>, string> = {
      hub: t.offers.placePicker.hubsCategory,
      cfp: t.offers.placePicker.cfpCategory,
      cea: t.offers.placePicker.ceaCategory,
      secondary: t.offers.placePicker.secondaryCategory,
    };
    return order
      .map((cat) => ({
        category: cat,
        title: labels[cat],
        items: filteredOptions.filter((opt) => opt.category === cat),
      }))
      .filter((g) => g.items.length > 0);
  }, [filteredOptions, t]);

  const flatSelectable = useMemo(
    () => groupedVisible.flatMap((g) => g.items),
    [groupedVisible]
  );

  const trimmedQuery = query.trim();
  const exactMatchExists = useMemo(() => {
    if (!trimmedQuery) return true;
    const norm = normalizeSearch(trimmedQuery);
    return allOptions.some(
      (o) => normalizeSearch(o.value) === norm || normalizeSearch(o.label) === norm
    );
  }, [allOptions, trimmedQuery]);

  const selectedDisplay = useMemo(() => {
    if (!value.trim()) return '';
    const found = allOptions.find(
      (o) => o.value.toLowerCase() === value.trim().toLowerCase()
    );
    return found ? found.label : value;
  }, [allOptions, value]);

  const handleSelect = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
    setQuery('');
    setHighlightedIdx(0);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setHighlightedIdx(0);
      requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
    } else {
      setQuery('');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const total = flatSelectable.length;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (total > 0) setHighlightedIdx((i) => (i + 1) % total);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (total > 0) setHighlightedIdx((i) => (i - 1 + total) % total);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (flatSelectable[highlightedIdx]) {
        handleSelect(flatSelectable[highlightedIdx].value);
      } else if (trimmedQuery) {
        handleSelect(trimmedQuery);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    }
  };

  const categoryPills: Array<{ id: PlaceCategory; label: string }> = [
    { id: 'all', label: t.offers.placePicker.allCategories },
    { id: 'hub', label: t.offers.placePicker.hubsCategory },
    { id: 'cfp', label: t.offers.placePicker.cfpCategory },
    { id: 'cea', label: t.offers.placePicker.ceaCategory },
    { id: 'secondary', label: t.offers.placePicker.secondaryCategory },
  ];

  const LeadingIcon = variant === 'destination' ? Flag : MapPin;

  return (
    <div className="relative">
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger
          id={id}
          type="button"
          aria-expanded={open}
          className={cn(
            'flex h-10 min-h-[44px] w-full items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border bg-bg px-3 text-left text-sm transition-colors duration-150 sm:min-h-[40px]',
            'hover:border-ink-soft/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
            open && 'border-brand ring-2 ring-brand/20',
            value ? 'text-ink' : 'text-ink-soft'
          )}
        >
          <span
            className={cn(
              'flex min-w-0 items-center gap-2',
              value && 'pr-7'
            )}
          >
            <LeadingIcon
              className={cn(
                'h-4 w-4 shrink-0',
                value ? 'text-brand' : 'text-ink-soft'
              )}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span className="truncate font-normal">
              {selectedDisplay || placeholder}
            </span>
          </span>
          <ChevronsUpDown
            className="h-4 w-4 shrink-0 text-ink-soft"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </PopoverTrigger>

        <PopoverContent
          align="start"
          sideOffset={6}
          className="w-[var(--anchor-width)] min-w-[290px] max-w-[calc(100vw-2rem)] gap-0 overflow-hidden rounded-[var(--radius-container)] border border-border bg-surface p-0 text-ink shadow-[var(--shadow-elevated)] ring-0 sm:min-w-[360px]"
        >
          {/* Search input */}
          <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
            <Search
              className="h-4 w-4 shrink-0 text-ink-soft"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setHighlightedIdx(0);
              }}
              onKeyDown={handleKeyDown}
              placeholder={t.offers.placePicker.searchPlaceholder}
              className="h-7 w-full bg-transparent text-sm text-ink placeholder:text-ink-soft focus:outline-none"
            />
            {query && (
              <button
                type="button"
                aria-label={t.offers.placePicker.clearSelection}
                onClick={() => {
                  setQuery('');
                  searchInputRef.current?.focus();
                }}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-soft transition-colors hover:bg-surface-muted hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Interactive category filter pills */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-b border-border bg-surface-muted/45 px-3 py-2">
            {categoryPills.map((pill) => {
              const active = activeCategory === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setActiveCategory(pill.id);
                    setHighlightedIdx(0);
                  }}
                  className={cn(
                    'h-8 shrink-0 whitespace-nowrap rounded-full border px-2.5 text-xs font-medium transition-colors duration-150',
                    active
                      ? 'border-brand bg-brand text-brand-fg'
                      : 'border-border bg-surface text-ink-soft hover:text-ink'
                  )}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          {/* Categorized scrollable results */}
          <div className="max-h-[280px] overflow-y-auto p-1.5" role="listbox">
            {groupedVisible.map((group) => (
              <div key={group.category} className="mb-1.5 last:mb-0">
                <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-ink-soft">
                  {group.title}
                </div>
                {group.items.map((opt) => {
                  const flatIndex = flatSelectable.indexOf(opt);
                  const isSelected =
                    value.trim().toLowerCase() === opt.value.toLowerCase();
                  const isHighlighted = flatIndex === highlightedIdx;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightedIdx(flatIndex)}
                      onClick={() => handleSelect(opt.value)}
                      className={cn(
                        'flex min-h-[44px] w-full items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 py-2 text-left transition-colors duration-120',
                        isHighlighted
                          ? 'bg-surface-muted text-ink'
                          : 'text-ink hover:bg-surface-muted/70',
                        isSelected && 'bg-brand/8'
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-8 shrink-0 items-center justify-center rounded-lg border',
                          isSelected
                            ? 'border-brand/30 bg-brand/10 text-brand'
                            : 'border-border bg-bg text-ink-soft'
                        )}
                      >
                        <CategoryIcon category={opt.category} className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink">
                          {opt.label}
                        </span>
                        <span className="block truncate text-xs text-ink-soft">
                          {opt.subtitle}
                        </span>
                      </span>
                      {isSelected && (
                        <Check
                          className="h-4 w-4 shrink-0 text-brand"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            ))}

            {/* Custom free-text option */}
            {trimmedQuery && !exactMatchExists && (
              <button
                type="button"
                onClick={() => handleSelect(trimmedQuery)}
                className="mt-1 flex min-h-[44px] w-full items-center gap-2.5 rounded-[var(--radius-control)] border border-dashed border-border px-2.5 py-2 text-left text-sm font-medium text-brand transition-colors hover:bg-surface-muted"
              >
                <MapPin className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="truncate">
                  {t.offers.placePicker.useCustomPlace(trimmedQuery)}
                </span>
              </button>
            )}

            {groupedVisible.length === 0 && !trimmedQuery && (
              <p className="px-3 py-6 text-center text-xs text-ink-soft">
                {t.offers.placePicker.noMatches}
              </p>
            )}
          </div>
        </PopoverContent>
      </Popover>

      {value && (
        <button
          type="button"
          aria-label={t.offers.placePicker.clearSelection}
          onClick={(e) => {
            e.stopPropagation();
            onChange('');
          }}
          className="absolute right-8 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-ink-soft transition-colors hover:bg-surface-muted hover:text-ink"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
