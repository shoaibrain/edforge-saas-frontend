/**
 * Area accents for the guided-form primitives. A page passes its product
 * area's crayon (Academics violet, Finance gold, People orange, Home teal);
 * the soft crayon fills, its ink carries text. A chosen border uses the
 * crayon, except gold and orange, which are fill-only on light paper (under
 * 3:1) and border in their ink. Classes are written out in full so Tailwind
 * sees them.
 */
export type GuidedAccent = 'teal' | 'violet' | 'gold' | 'orange' | 'blue'

interface AccentClasses {
  /** Step number badge at rest. */
  badge: string
  /** A chosen chip or option card. */
  selected: string
  /** Text inside a chosen chip or card. */
  ink: string
}

export const GUIDED_ACCENT: Record<GuidedAccent, AccentClasses> = {
  teal: {
    badge: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
    selected:
      'border-[rgb(var(--crayon-teal))] bg-[rgb(var(--crayon-teal-soft))] shadow-[inset_0_0_0_1px_rgb(var(--crayon-teal))]',
    ink: 'text-[rgb(var(--crayon-teal-ink))]',
  },
  violet: {
    badge: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
    selected:
      'border-[rgb(var(--crayon-violet))] bg-[rgb(var(--crayon-violet-soft))] shadow-[inset_0_0_0_1px_rgb(var(--crayon-violet))]',
    ink: 'text-[rgb(var(--crayon-violet-ink))]',
  },
  gold: {
    badge: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
    selected:
      'border-[rgb(var(--crayon-gold-ink))] bg-[rgb(var(--crayon-gold-soft))] shadow-[inset_0_0_0_1px_rgb(var(--crayon-gold-ink))]',
    ink: 'text-[rgb(var(--crayon-gold-ink))]',
  },
  orange: {
    badge: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]',
    selected:
      'border-[rgb(var(--crayon-orange-ink))] bg-[rgb(var(--crayon-orange-soft))] shadow-[inset_0_0_0_1px_rgb(var(--crayon-orange-ink))]',
    ink: 'text-[rgb(var(--crayon-orange-ink))]',
  },
  blue: {
    badge: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
    selected:
      'border-[rgb(var(--crayon-blue))] bg-[rgb(var(--crayon-blue-soft))] shadow-[inset_0_0_0_1px_rgb(var(--crayon-blue))]',
    ink: 'text-[rgb(var(--crayon-blue-ink))]',
  },
}
