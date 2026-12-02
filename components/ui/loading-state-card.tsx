'use client';

import React from 'react';
import { motion } from 'motion/react';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';

export function LoadingStateCard({
  title = 'Préparation de votre espace',
  description = 'Cela peut prendre quelques secondes…',
  fullHeight = true,
  className,
}: {
  title?: string;
  description?: string;
  fullHeight?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex w-full items-center justify-center px-4',
        fullHeight && 'min-h-[60vh]',
        className
      )}
    >
      <motion.div
        role="status"
        aria-live="polite"
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.16, ease: 'easeOut' }}
        className="w-full max-w-md rounded-[var(--radius-container)] border border-border bg-surface px-8 py-12 text-center"
      >
        <Spinner
          className="mx-auto size-5 text-ink-soft"
          aria-hidden="true"
        />
        <p className="mt-4 text-sm font-semibold tracking-tight text-ink">
          {title}
        </p>
        <p className="mt-1.5 text-xs text-ink-soft">{description}</p>
      </motion.div>
    </div>
  );
}
