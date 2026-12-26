/**
 * globals.css owns the --duration-* values; this mirrors them because Framer
 * needs numbers. Change both.
 */

export const duration = {
  instant: 0.12,
  base: 0.22,
  enter: 0.38,
  sheet: 0.46,
  stage: 0.7,
  lift: 0.75,
} as const;

type Bezier = [number, number, number, number];

export const ease = {
  out: [0.25, 1, 0.5, 1] as Bezier,
  inOut: [0.65, 0, 0.35, 1] as Bezier,
  /**
   * For large surfaces: `out` covers half the distance in the first few frames,
   * which on a tall one reads as a jump-cut.
   */
  arrive: [0.4, 0, 0.2, 1] as Bezier,
} as const;

export const spring = {
  /**
   * Values that grow to represent a quantity: response bars. Just past
   * critical (2 * sqrt(150) ~ 24.5), so a bar fills without wobbling.
   */
  bar: { type: "spring", stiffness: 150, damping: 26 },
  slot: { type: "spring", stiffness: 200, damping: 30 },
  stamp: { type: "spring", duration: 0.45, bounce: 0.12 },
  tick: { type: "spring", duration: 0.4, bounce: 0.08 },
} as const;

export const fade = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0, transition: { duration: duration.base } },
  transition: { duration: duration.enter, ease: ease.out },
} as const;

export const rise = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4, transition: { duration: duration.base } },
  transition: { duration: duration.enter, ease: ease.out },
} as const;

export const stageCut = {
  initial: { opacity: 0, transform: "translateY(12px)" },
  animate: { opacity: 1, transform: "translateY(0px)" },
  exit: { opacity: 0, transition: { duration: duration.base } },
  transition: { duration: duration.stage, ease: ease.out },
} as const;

const STAGGER_STEP = 0.06;
const STAGGER_MAX = 0.42;

/** Capped so a long list still lands promptly. */
export function stagger(index: number): number {
  return Math.min(index * STAGGER_STEP, STAGGER_MAX);
}

export function revealRow(index: number) {
  return {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: {
      duration: duration.enter,
      ease: ease.out,
      delay: stagger(index),
    },
  } as const;
}
