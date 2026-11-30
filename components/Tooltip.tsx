'use client';

import React from 'react';
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip';
import { cn } from '@/lib/utils';

export interface TooltipProps {
  content: string;
  children: React.ReactElement;
  side?: 'top' | 'bottom' | 'left' | 'right';
  className?: string;
}

/**
 * Accessible Portal Tooltip powered by @base-ui/react/tooltip:
 * - Never clipped by overflow-hidden ancestors
 * - Viewport collision avoidance
 * - Escape key dismissal (WCAG 1.4.13)
 * - Proper aria-describedby wired directly onto trigger element
 */
export function Tooltip({
  content,
  children,
  side = 'top',
  className,
}: TooltipProps) {
  if (!content) return children;

  return (
    <BaseTooltip.Root>
      <BaseTooltip.Trigger render={children} />
      <BaseTooltip.Portal>
        <BaseTooltip.Positioner side={side} sideOffset={8} className="z-[70]">
          <BaseTooltip.Popup
            className={cn(
              'max-w-xs rounded-[var(--radius-control)] border border-border bg-ink px-3 py-1.5 text-xs font-medium text-bg shadow-[var(--shadow-elevated)] transition-opacity duration-150',
              className
            )}
          >
            {content}
          </BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  );
}
