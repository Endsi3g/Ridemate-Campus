import type { Variants } from 'motion/react';

export {
  formatSafetyCaseReference,
  getAdaptiveOnboardingSteps,
  type OnboardingStepId,
} from '@/lib/ridemate-rules';

/**
 * Disciplined motion curves & timings (Visual Design Section 12):
 * - UI feedback: 120–180ms
 * - Layout transitions: 200–280ms
 * - Strictly nothing over 400ms
 * - ease-out for entering, ease-in for leaving
 */
export const EDITORIAL_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const EXIT_EASE: [number, number, number, number] = [0.4, 0, 1, 1];

export const EDITORIAL_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 32,
  mass: 0.85,
};

export const STEP_SLIDE_VARIANTS: Variants = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? 16 : -16,
  }),
  center: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.22, ease: EDITORIAL_EASE },
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? -16 : 16,
    transition: { duration: 0.16, ease: EXIT_EASE },
  }),
};
