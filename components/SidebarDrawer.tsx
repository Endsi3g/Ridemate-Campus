'use client';

import React, { useEffect, useRef } from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type PanInfo,
  type Variants,
} from 'motion/react';
import {
  Bookmark,
  Car,
  CheckCircle2,
  Compass,
  LogIn,
  LogOut,
  Map as MapIcon,
  MessageSquare,
  PlusCircle,
  Smartphone,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { localizeSchoolName, type Locale } from '../lib/ridemate-rules';
import type { Translations } from '../lib/i18n';
import type { AppView, UserProfile } from './types';

const DRAWER_SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 34,
  mass: 0.9,
};

export function SidebarDrawer({
  open,
  view,
  currentUser,
  favoriteCount,
  locale,
  t,
  onClose,
  onNavigate,
  onOpenAuth,
  onOpenPwaModal,
  onSignOut,
}: {
  open: boolean;
  view: AppView;
  currentUser: UserProfile | null;
  favoriteCount: number;
  locale: Locale;
  t: Translations;
  onClose: () => void;
  onNavigate: (target: AppView) => void;
  onOpenAuth: (mode: 'signin' | 'signup') => void;
  onOpenPwaModal: () => void;
  onSignOut: () => Promise<void>;
}) {
  const prefersReduced = useReducedMotion();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  // Lock background scroll and manage Escape + initial focus when opened
  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 60);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const handlePanEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.x > 75 || info.velocity.x > 420) {
      onClose();
    }
  };

  const panelVariants: Variants = prefersReduced
    ? {
        hidden: { opacity: 0 },
        visible: { opacity: 1, transition: { duration: 0.08 } },
        exit: { opacity: 0, transition: { duration: 0.08 } },
      }
    : {
        hidden: { x: '100%' },
        visible: {
          x: 0,
          transition: {
            ...DRAWER_SPRING,
            staggerChildren: 0.026,
            delayChildren: 0.05,
          },
        },
        exit: {
          x: '100%',
          transition: { duration: 0.2, ease: [0.4, 0, 1, 1] },
        },
      };

  const listVariants: Variants = prefersReduced
    ? {
        hidden: { opacity: 1 },
        visible: { opacity: 1 },
        exit: { opacity: 1 },
      }
    : {
        hidden: {},
        visible: {
          transition: {
            staggerChildren: 0.028,
          },
        },
        exit: {
          transition: {
            staggerChildren: 0.012,
            staggerDirection: -1,
          },
        },
      };

  const itemVariants: Variants = prefersReduced
    ? {
        hidden: { opacity: 1 },
        visible: { opacity: 1 },
        exit: { opacity: 1 },
      }
    : {
        hidden: { opacity: 0, x: 14 },
        visible: {
          opacity: 1,
          x: 0,
          transition: { duration: 0.22, ease: [0.16, 1, 0.3, 1] },
        },
        exit: {
          opacity: 0,
          x: 8,
          transition: { duration: 0.12, ease: 'easeIn' },
        },
      };

  const initials = currentUser
    ? currentUser.firstName.slice(0, 2).toUpperCase()
    : 'RM';

  const navItems: Array<{
    id: AppView;
    label: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }> = [
    {
      id: 'offers',
      label: t.nav.offers,
      desc:
        locale === 'fr'
          ? 'Parcourir les trajets et la carte'
          : 'Browse rides and live map',
      icon: Compass,
    },
    {
      id: 'planner',
      label: locale === 'fr' ? 'Carte & Planifier' : 'Map & Plan Trip',
      desc:
        locale === 'fr'
          ? 'Visualiser votre itinéraire et ETA'
          : 'Preview your route & ETA live',
      icon: MapIcon,
    },
    {
      id: 'favorites',
      label: t.nav.favorites,
      desc:
        locale === 'fr'
          ? 'Vos trajets sauvegardés'
          : 'Your bookmarked rides',
      icon: Bookmark,
      badge: favoriteCount > 0 ? String(favoriteCount) : undefined,
    },
    {
      id: 'my-offers',
      label: t.nav.myOffers,
      desc:
        locale === 'fr'
          ? 'Gérer vos trajets publiés'
          : 'Manage your posted rides',
      icon: Car,
    },
    {
      id: 'publish',
      label: t.nav.postOffer,
      desc:
        locale === 'fr'
          ? 'Proposer des places libres'
          : 'Offer empty seats on campus',
      icon: PlusCircle,
    },
    {
      id: 'messages',
      label: t.nav.messages,
      desc:
        locale === 'fr'
          ? currentUser
            ? 'Vos discussions sécurisées'
            : 'Mode démo interactif'
          : currentUser
            ? 'Your private campus chats'
            : 'Interactive demo inbox',
      icon: MessageSquare,
    },
    {
      id: 'profile',
      label: t.nav.profile,
      desc:
        locale === 'fr'
          ? currentUser
            ? 'Paramètres, école & Loi 25'
            : 'Aperçu du profil étudiant'
          : currentUser
            ? 'Settings, school & Law 25'
            : 'Student profile preview',
      icon: User,
    },
  ];

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end overflow-hidden">
          {/* Animated Backdrop */}
          <motion.div
            key="sidebar-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: prefersReduced ? 0.08 : 0.24,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="fixed inset-0 bg-stone-950/45 backdrop-blur-[2px]"
            onClick={onClose}
            aria-hidden="true"
          />

          {/* Right-Side Spring-Animated & Swipe-to-Dismiss Drawer Panel */}
          <motion.aside
            key="sidebar-panel"
            role="dialog"
            aria-modal="true"
            aria-label={
              locale === 'fr' ? 'Menu latéral' : 'Sidebar navigation'
            }
            variants={panelVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onPanEnd={prefersReduced ? undefined : handlePanEnd}
            className="relative z-10 w-[328px] max-w-[88vw] bg-white h-full border-l border-stone-200 shadow-2xl flex flex-col will-change-transform touch-pan-y"
          >
            {/* Subtle Swipe Handle Indicator on Left Edge */}
            <div
              aria-hidden="true"
              className="hidden sm:flex absolute left-1.5 top-1/2 -translate-y-1/2 h-10 w-1 rounded-full bg-stone-200/80 pointer-events-none"
            />

            {/* Top Brand + Close */}
            <motion.div
              variants={itemVariants}
              className="px-5 py-4 border-b border-stone-200 flex items-center justify-between"
            >
              <div>
                <p className="text-base font-bold text-stone-900 tracking-tight">
                  {t.brand}
                </p>
                <p className="text-xs text-stone-500">
                  {locale === 'fr'
                    ? 'Navigation rapide'
                    : 'Quick campus navigation'}
                </p>
              </div>
              <motion.button
                ref={closeButtonRef}
                type="button"
                onClick={onClose}
                whileTap={prefersReduced ? undefined : { scale: 0.92 }}
                aria-label={t.common.close}
                className="min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center text-stone-500 hover:text-stone-900 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/40 transition-colors"
              >
                <X className="w-5 h-5" />
              </motion.button>
            </motion.div>

            {/* User Profile Card / Guest Status */}
            <motion.div
              variants={itemVariants}
              className="p-4 border-b border-stone-200 bg-[#FAFAF9]"
            >
              {currentUser ? (
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-[#C2410C] text-white font-bold text-sm flex items-center justify-center shrink-0">
                    {initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-semibold text-stone-900 truncate">
                        {currentUser.firstName}
                      </p>
                      {currentUser.emailVerified && (
                        <CheckCircle2
                          className="w-3.5 h-3.5 text-emerald-600 shrink-0"
                          aria-label={t.auth.verifiedBadge}
                        />
                      )}
                    </div>
                    <p className="text-xs text-stone-600 truncate">
                      {localizeSchoolName(currentUser.schoolName ?? 'Campus', locale)}
                    </p>
                    <p className="text-xs text-stone-500 truncate">
                      {currentUser.schoolEmail}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-stone-900">
                      {locale === 'fr'
                        ? 'Visiteur · Mode découverte'
                        : 'Guest · Discovery Mode'}
                    </p>
                    <p className="text-xs text-stone-600 mt-0.5 leading-relaxed">
                      {locale === 'fr'
                        ? 'Connectez-vous ou inscrivez-vous pour publier un trajet et écrire aux conducteurs.'
                        : 'Sign in or create an account to post rides and message student drivers.'}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <motion.button
                      type="button"
                      whileTap={prefersReduced ? undefined : { scale: 0.97 }}
                      onClick={() => {
                        onClose();
                        onOpenAuth('signin');
                      }}
                      className="min-h-[44px] px-3 py-2 text-xs font-semibold text-white bg-[#C2410C] hover:bg-[#9A3412] rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>{t.nav.signIn}</span>
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={prefersReduced ? undefined : { scale: 0.97 }}
                      onClick={() => {
                        onClose();
                        onOpenAuth('signup');
                      }}
                      className="min-h-[44px] px-3 py-2 text-xs font-semibold text-stone-800 bg-white border border-stone-300 hover:border-stone-400 rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>{locale === 'fr' ? 'S’inscrire' : 'Sign up'}</span>
                    </motion.button>
                  </div>
                </div>
              )}
            </motion.div>

            {/* Staggered Animated Navigation Links */}
            <motion.nav
              variants={listVariants}
              className="flex-1 overflow-y-auto p-3 space-y-1"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  view === item.id ||
                  (item.id === 'offers' && view === 'offer-detail');
                return (
                  <motion.button
                    key={item.id}
                    variants={itemVariants}
                    whileTap={prefersReduced ? undefined : { scale: 0.985 }}
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate(item.id);
                    }}
                    className={`relative w-full text-left px-3 py-2.5 min-h-[52px] rounded-xl flex items-center gap-3 transition-colors ${
                      active
                        ? 'text-[#C2410C]'
                        : 'text-stone-700 hover:bg-stone-100 hover:text-stone-900'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="ridemate-sidebar-active"
                        transition={
                          prefersReduced
                            ? { duration: 0.01 }
                            : { type: 'spring', stiffness: 420, damping: 34 }
                        }
                        className="absolute inset-0 rounded-xl bg-[#C2410C]/10 pointer-events-none"
                      />
                    )}
                    <Icon className="relative z-10 w-4 h-4 shrink-0" />
                    <div className="relative z-10 min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold truncate">
                          {item.label}
                        </span>
                        {item.badge && (
                          <span className="text-xs font-mono font-semibold text-[#C2410C] tabular-nums">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-stone-500 truncate">
                        {item.desc}
                      </p>
                    </div>
                  </motion.button>
                );
              })}
            </motion.nav>

            {/* Bottom Actions: Mobile App Download + Sign Out */}
            <motion.div
              variants={itemVariants}
              className="p-4 border-t border-stone-200 space-y-2.5 bg-[#FAFAF9]"
            >
              <motion.button
                type="button"
                whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                onClick={() => {
                  onClose();
                  onOpenPwaModal();
                }}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Smartphone className="w-4 h-4 text-[#FB923C]" />
                <span>
                  {locale === 'fr'
                    ? 'Télécharger l’app mobile'
                    : 'Download Mobile App'}
                </span>
              </motion.button>

              {currentUser && (
                <motion.button
                  type="button"
                  whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                  onClick={async () => {
                    onClose();
                    await onSignOut();
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{t.auth.signOut}</span>
                </motion.button>
              )}
            </motion.div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
