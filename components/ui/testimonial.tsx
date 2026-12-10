'use client';

import React from 'react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';

export interface TestimonialItem {
  quote: string;
  author: string;
  role: string;
  school: string;
  imageUrl?: string;
}

function initialsOf(name: string): string {
  const parts = name
    .replace(/[^\p{L}\s-]/gu, ' ')
    .split(/[\s-]+/)
    .filter(Boolean);
  return (parts[0]?.[0] ?? 'R').concat(parts[1]?.[0] ?? '').toUpperCase();
}

const AVATAR_TONES = [
  'bg-brand/15 text-brand',
  'bg-success/15 text-success',
  'bg-warning/15 text-warning',
];

export function TrustedByPill({
  label,
  avatars,
  className,
}: {
  label: string;
  avatars: Array<{ src?: string; alt: string }>;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'inline-flex w-fit max-w-full items-center gap-2.5 rounded-full border border-border bg-surface py-1 pr-3.5 pl-1.5 text-xs font-medium text-ink-soft',
        className
      )}
    >
      <div className="flex shrink-0 items-center -space-x-1.5" aria-hidden="true">
        {avatars.slice(0, 3).map((avatar, idx) => (
          <span
            key={avatar.alt}
            className="relative inline-flex rounded-full bg-surface ring-2 ring-surface"
          >
            <span
              className={cn(
                'flex size-6 items-center justify-center rounded-full font-mono text-[10px] font-semibold',
                AVATAR_TONES[idx % AVATAR_TONES.length]
              )}
            >
              {initialsOf(avatar.alt)}
            </span>
          </span>
        ))}
      </div>
      <span className="truncate">{label}</span>
    </div>
  );
}

export function TestimonialGrid({
  items,
  className,
}: {
  items: TestimonialItem[];
  className?: string;
}) {
  return (
    <div className={cn('grid grid-cols-1 gap-4 md:grid-cols-3', className)}>
      {items.map((item, idx) => (
        <motion.article
          key={item.author}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, delay: idx * 0.04, ease: 'easeOut' }}
          className="group overflow-hidden rounded-[var(--radius-container)] border border-border bg-surface transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-[var(--shadow-elevated)]"
        >
          <div
            aria-hidden="true"
            className={cn(
              'flex h-28 w-full items-center justify-center font-display text-4xl font-semibold',
              AVATAR_TONES[idx % AVATAR_TONES.length]
            )}
          >
            {initialsOf(item.author)}
          </div>

          <div className="px-4 pt-3 pb-4">
            <p className="border-b border-border pb-3.5 font-serif text-[15px] leading-relaxed text-ink">
              &ldquo;{item.quote}&rdquo;
            </p>
            <p className="mt-3 text-sm font-semibold text-ink">{item.author}</p>
            <p className="mt-0.5 text-xs font-medium text-brand">
              {item.role} · {item.school}
            </p>
          </div>
        </motion.article>
      ))}
    </div>
  );
}
