'use client';

import React from 'react';
import Image from 'next/image';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';

export interface TestimonialItem {
  quote: string;
  author: string;
  role: string;
  school: string;
  imageUrl: string;
}

export function TrustedByPill({
  label,
  avatars,
  className,
}: {
  label: string;
  avatars: Array<{ src: string; alt: string }>;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'inline-flex w-fit max-w-full items-center gap-2.5 rounded-full border border-border bg-surface py-1 pr-3.5 pl-1.5 text-xs font-medium text-ink-soft',
        className
      )}
    >
      <div className="flex shrink-0 items-center -space-x-2">
        {avatars.slice(0, 3).map((avatar) => (
          <Image
            key={avatar.src}
            src={avatar.src}
            alt={avatar.alt}
            width={24}
            height={24}
            className="size-6 rounded-full object-cover object-top ring-2 ring-surface transition-transform duration-150 hover:z-10 hover:scale-110"
          />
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
          <div className="relative h-56 w-full overflow-hidden bg-surface-muted">
            <Image
              src={item.imageUrl}
              alt={item.author}
              fill
              sizes="(max-width: 768px) 100vw, 33vw"
              className="object-cover object-top transition-transform duration-200 group-hover:scale-[1.03]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-surface via-surface/35 to-transparent"
            />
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
