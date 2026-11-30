'use client';

import React, { useId, useState } from 'react';

export function Tooltip({
  content,
  children,
  side = 'bottom',
  align = 'center',
  className = 'inline-flex items-center',
}: {
  content: string;
  children: React.ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
  align?: 'center' | 'start' | 'end';
  className?: string;
}) {
  const [visible, setVisible] = useState(false);
  const tooltipId = useId();

  if (!content) return <>{children}</>;

  const positionClass =
    side === 'top'
      ? 'bottom-full mb-2'
      : side === 'left'
        ? 'right-full mr-2.5 top-1/2 -translate-y-1/2'
        : side === 'right'
          ? 'left-full ml-2.5 top-1/2 -translate-y-1/2'
          : 'top-full mt-2';

  const alignClass =
    side === 'left' || side === 'right'
      ? ''
      : align === 'start'
        ? 'left-0'
        : align === 'end'
          ? 'right-0'
          : 'left-1/2 -translate-x-1/2';

  return (
    <span
      className={`relative ${className}`}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onClick={() => setVisible(false)}
      onFocus={(e) => {
        if (
          e.target instanceof HTMLElement &&
          e.target.matches(':focus-visible')
        ) {
          setVisible(true);
        }
      }}
      onBlur={() => setVisible(false)}
      aria-describedby={visible ? tooltipId : undefined}
    >
      {children}
      <span
        id={tooltipId}
        role="tooltip"
        aria-hidden={!visible}
        className={`pointer-events-none absolute z-50 px-2.5 py-1.5 rounded-md bg-ink text-bg text-[11px] font-medium leading-snug shadow-lg w-max max-w-[260px] whitespace-normal text-center transition-opacity duration-150 ${positionClass} ${alignClass} ${
          visible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {content}
      </span>
    </span>
  );
}
