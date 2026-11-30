'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-control)] font-sans text-sm font-medium transition-colors duration-150 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary:
          'bg-brand text-brand-fg hover:bg-brand-hover active:opacity-90',
        outline:
          'border border-border bg-surface text-ink hover:bg-surface-muted active:bg-surface-muted',
        ghost:
          'bg-transparent text-ink-soft hover:bg-surface-muted hover:text-ink active:bg-surface-muted',
        destructive:
          'bg-danger text-danger-fg hover:opacity-90 active:opacity-85',
        destructiveOutline:
          'border border-danger/40 bg-surface text-danger hover:bg-danger/10 active:bg-danger/15',
        link: 'h-auto min-h-0 rounded-none p-0 text-brand underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-10 min-h-[44px] px-4 text-sm',
        compact: 'h-8 min-h-[36px] px-3 text-sm',
        touch: 'h-12 min-h-[48px] px-6 text-base',
        icon: 'h-11 w-11 min-h-[44px] min-w-[44px] p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
  loadingLabel?: string;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      loading = false,
      loadingLabel,
      disabled,
      children,
      type = 'button',
      ...props
    },
    ref
  ) => {
    const isDisabled = Boolean(disabled || loading);
    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      >
        {loading && (
          <Loader2
            className="h-4 w-4 animate-spin"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        )}
        {loading && loadingLabel ? loadingLabel : children}
      </button>
    );
  }
);
Button.displayName = 'Button';

export { buttonVariants };
