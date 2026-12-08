'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { Spinner } from '@/components/ui/spinner';
import { useRouteTransition } from '@/components/layout/RouteTransitionProvider';
import { cn } from '@/lib/utils';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

/**
 * Sidebar group collapsible par son titre (Linear). En mode icônes, le groupe
 * reste toujours déployé pour garder chaque icône accessible.
 */
export function NavGroup({
  label,
  items,
  isActive,
  defaultOpen = true,
  hideHeader = false,
  badgedIcons = false,
}: {
  label: string;
  items: NavItem[];
  isActive: (href: string) => boolean;
  defaultOpen?: boolean;
  hideHeader?: boolean;
  badgedIcons?: boolean;
}) {
  const { state } = useSidebar();
  const { isNavigating, pendingHref } = useRouteTransition();
  const [open, setOpen] = useState(defaultOpen);
  const iconMode = state === 'collapsed';
  const hasActiveItem = items.some((item) => isActive(item.href));

  return (
    <Collapsible open={open || iconMode || hasActiveItem || hideHeader} onOpenChange={setOpen}>
      <SidebarGroup className="px-2 py-1">
        {!hideHeader && (
          <CollapsibleTrigger
            className={cn(
              'group/label mb-0.5 flex h-6 w-full items-center gap-1.5 rounded-md px-2 text-xs font-medium text-ink-soft transition-colors duration-150 hover:text-ink focus-visible:outline-2 focus-visible:outline-brand',
              iconMode && 'hidden'
            )}
          >
            <ChevronDown
              className="size-3 transition-transform duration-150 -rotate-90 group-data-[panel-open]/label:rotate-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{label}</span>
          </CollapsibleTrigger>
        )}
        <CollapsibleContent className="h-(--collapsible-panel-height) data-ending-style:h-0 data-starting-style:h-0">
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                const loadingThis = isNavigating && pendingHref === item.href;
                return (
                  <SidebarMenuItem key={item.href} className="relative">
                    {active && (
                      <motion.span
                        layoutId="sidebar-active-bar"
                        transition={{
                          type: 'spring',
                          stiffness: 520,
                          damping: 36,
                        }}
                        className="pointer-events-none absolute top-1.5 bottom-1.5 left-0 z-10 w-[2.5px] rounded-full bg-brand"
                        aria-hidden="true"
                      />
                    )}
                    <SidebarMenuButton
                      render={<Link href={item.href} />}
                      isActive={active}
                      tooltip={item.label}
                      className={cn(
                        'h-8 rounded-[8px] px-2 text-[13px] transition-[transform,background-color,color] duration-150 active:scale-[0.98]',
                        active
                          ? 'bg-surface-muted font-semibold text-ink hover:bg-surface-muted'
                          : 'text-ink-soft hover:bg-surface-muted/70 hover:text-ink'
                      )}
                    >
                      {loadingThis ? (
                        <Spinner
                          className="size-4 text-brand"
                          aria-hidden="true"
                        />
                      ) : badgedIcons ? (
                        <span
                          className={cn(
                            'flex size-5 shrink-0 items-center justify-center rounded-[6px] border transition-colors duration-150',
                            active
                              ? 'border-brand/30 bg-brand text-brand-fg'
                              : 'border-border bg-surface text-ink-soft'
                          )}
                        >
                          <Icon className="size-3" strokeWidth={1.9} />
                        </span>
                      ) : (
                        <Icon
                          className={cn('size-4', active ? 'text-brand' : 'text-ink-soft')}
                          strokeWidth={1.75}
                        />
                      )}
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                    {item.badge !== undefined && item.badge > 0 && (
                      <SidebarMenuBadge className="rounded-full bg-brand px-1.5 font-mono text-[10px] font-semibold text-brand-fg">
                        <motion.span
                          key={item.badge}
                          initial={{ scale: 0.78, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ duration: 0.15 }}
                        >
                          {item.badge}
                        </motion.span>
                      </SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </CollapsibleContent>
      </SidebarGroup>
    </Collapsible>
  );
}
