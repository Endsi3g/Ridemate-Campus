import type { Variants } from 'motion/react';

export const EDITORIAL_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const SLOW_EDITORIAL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const EDITORIAL_SPRING = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 30,
  mass: 0.9,
};

export const TACTILE_SPRING = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 26,
};

export const PAGE_TRANSITION = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.24, ease: EDITORIAL_EASE },
};

export const STAGGER_CONTAINER: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.045,
      delayChildren: 0.04,
    },
  },
};

export const STAGGER_ITEM: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.26, ease: EDITORIAL_EASE },
  },
};

export const STEP_SLIDE_VARIANTS: Variants = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? 24 : -24,
  }),
  center: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.28, ease: EDITORIAL_EASE },
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? -24 : 24,
    transition: { duration: 0.2, ease: EDITORIAL_EASE },
  }),
};

export type OnboardingStepId = 'role' | 'school' | 'vehicle' | 'profile';

/**
 * Pure adaptive onboarding step sequence:
 * Inserts the Vehicle & Onboard Comfort step ONLY when the student chooses Driver or Both.
 */
export function getAdaptiveOnboardingSteps(
  commuteRole: 'passenger' | 'driver' | 'both'
): OnboardingStepId[] {
  if (commuteRole === 'passenger') {
    return ['role', 'school', 'profile'];
  }
  return ['role', 'school', 'vehicle', 'profile'];
}

/**
 * Generates a deterministic-format safety report case reference ID for user confirmation screens.
 */
export function formatSafetyCaseReference(
  targetType: 'offer' | 'message',
  targetId: number,
  timestampMs = Date.now()
): string {
  const prefix = targetType === 'offer' ? 'RM-OFF' : 'RM-MSG';
  const suffix = String(Math.abs(Math.floor(timestampMs / 1000)) % 10000).padStart(
    4,
    '0'
  );
  return `${prefix}-${targetId}-${suffix}`;
}
