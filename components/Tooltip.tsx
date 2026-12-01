'use client';

import React from 'react';
import {
  Tooltip as ShadcnTooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export interface TooltipProps {
  content: string;
  children: React.ReactElement;
  side?: 'top' | 'bottom' | 'left' | 'right';
  className?: string;
}

export function Tooltip({
  content,
  children,
  side = 'top',
  className,
}: TooltipProps) {
  if (!content) return children;

  return (
    <ShadcnTooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side={side} sideOffset={8} className={cn(className)}>
        {content}
      </TooltipContent>
    </ShadcnTooltip>
  );
}
