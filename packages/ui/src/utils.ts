/**
 * Utility Functions for @edforge/ui
 */

import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// The phone type scale (packages/theme base.css). Unknown to twMerge, it reads as a colour and gets dropped.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [
        { text: ['phone-footnote', 'phone-subhead', 'phone-body', 'phone-headline', 'phone-title3', 'phone-title2', 'phone-title1', 'phone-figure'] },
      ],
    },
  },
})

/**
 * Merge Tailwind CSS classes with clsx
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Shared semantic focus ring for interactive primitives.
 *
 * Uses the current theme token (`--border-focus`) so components stop
 * baking raw teal utilities into their focus-visible state. Stream 2 can
 * alias this token to `--border-focus` without changing primitive code.
 */
export const focusRing = [
  'focus-visible:outline-none',
  'focus-visible:ring-2',
  'focus-visible:ring-[rgb(var(--border-focus))]',
  'focus-visible:ring-offset-2',
  'focus-visible:ring-offset-[rgb(var(--background-primary))]',
].join(' ')

/**
 * Compact focus treatment for dense controls that cannot afford ring offset.
 */
export const focusRingInset = [
  'focus-visible:outline-none',
  'focus-visible:ring-2',
  'focus-visible:ring-inset',
  'focus-visible:ring-[rgb(var(--border-focus))]',
].join(' ')

