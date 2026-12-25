/**
 * Motion presets (design language M-2): the Framer Motion side of the motion
 * tokens in @edforge/theme (tokens.css `--duration-*`, `--ease-*`). Import a
 * preset instead of writing a curve or a duration by hand.
 *
 * Exits run at about two thirds of the entry; nothing in chrome runs longer
 * than 320ms; a drag release is a spring with no visible overshoot.
 */
import type { Transition } from 'framer-motion'

/** Seconds, the same values as `--duration-*`. */
export const durations = {
  instant: 0.08,
  fast: 0.15,
  base: 0.22,
  slow: 0.32,
  data: 0.6,
} as const

/** The same curves as `--ease-*`. */
export const ease = {
  out: [0.16, 1, 0.3, 1],
  inOut: [0.4, 0, 0.2, 1],
  in: [0.4, 0, 1, 1],
  sheet: [0.32, 0.72, 0, 1],
  spring: [0.34, 1.56, 0.64, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>

const tween = (duration: number, curve: readonly number[]): Transition => ({
  type: 'tween',
  duration,
  ease: curve as [number, number, number, number],
})

/** M-4 default for the app root's MotionConfig: anything arriving. */
export const defaultTransition = tween(durations.base, ease.out)

export const motionPresets = {
  /** M-7 a sheet rising, or a drawer. */
  sheet: tween(durations.slow, ease.sheet),
  /** M-7 a sheet or drawer leaving (two thirds of the entry). */
  sheetExit: tween(durations.base, ease.in),
  /** M-6 a pushed screen on a phone, and Back. */
  push: tween(durations.slow, ease.sheet),
  /** M-9 menus, popovers, the command bar. */
  menu: tween(durations.base, ease.out),
  menuExit: tween(durations.fast, ease.in),
  /** M-12 a toast arriving. */
  toast: tween(durations.base, ease.out),
  /** M-10 a row inserted. */
  insert: tween(durations.base, ease.out),
  /** M-10 a row removed. */
  remove: tween(durations.base, ease.in),
  /** M-8, M-14, M-15 content replacing content. */
  crossFade: tween(durations.fast, ease.out),
  /** M-13 a figure changing while you watch. */
  data: tween(durations.data, ease.out),
  /** M-5 press: scale back from 0.96. */
  press: tween(durations.fast, ease.spring),
  /** M-7 a finger lets go of a sheet. */
  release: { type: 'spring', stiffness: 420, damping: 40 } satisfies Transition,
} as const satisfies Record<string, Transition>

