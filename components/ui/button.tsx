'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-control)] font-sans text-sm font-medium transition-[transform,background-color,border-color,color,opacity,box-shadow] duration-150 ease-out active:scale-[0.97] select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*="size-"])]:size-4',
  {
    variants: {
      variant: {
        default:
          'bg-brand text-brand-fg hover:bg-brand-hover active:opacity-90',
        primary:
          'bg-brand text-brand-fg hover:bg-brand-hover active:opacity-90',
        secondary:
          'bg-surface-muted text-ink hover:bg-border/60 active:opacity-90',
        outline:
          'border border-border bg-surface text-ink hover:bg-surface-muted active:bg-surface-muted',
        ghost:
          'bg-transparent text-ink-soft hover:bg-surface-muted hover:text-ink active:bg-surface-muted',
        destructive:
          'bg-danger text-danger-fg hover:opacity-90 active:opacity-85',
        destructiveOutline:
          'border border-danger/40 bg-surface text-danger hover:bg-danger/10 active:bg-danger/15',
        link: 'h-auto min-h-0 rounded-none p-0 text-brand underline-offset-4 hover:underline active:scale-100',
      },
      size: {
        default: 'h-10 min-h-[44px] px-4 text-sm',
        compact: 'h-11 min-h-[44px] sm:h-9 sm:min-h-[36px] px-3 text-sm',
        sm: 'h-9 min-h-[36px] px-3 text-xs',
        xs: 'h-7 min-h-[28px] px-2 text-xs',
        lg: 'h-11 min-h-[44px] px-5 text-sm',
        touch: 'h-12 min-h-[48px] px-6 text-base',
        icon: 'h-11 w-11 min-h-[44px] min-w-[44px] p-0',
        'icon-sm': 'h-8 w-8 min-h-[32px] min-w-[32px] p-0',
        'icon-xs': 'h-6 w-6 min-h-[24px] min-w-[24px] p-0',
        'icon-lg': 'h-11 w-11 min-h-[44px] min-w-[44px] p-0',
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
        data-slot="button"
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
