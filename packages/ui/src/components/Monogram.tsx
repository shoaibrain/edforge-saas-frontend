/**
 * Initials as a picture of a person or a school (R1/R2 of the Phase 3 review).
 *
 * The letters are drawn as CSS content (`data-initials` + `before:content`),
 * not as text, so they never join the name of the button, link or row around
 * them (WCAG 2.5.3, label in name): "Your account, Asha Rai", not "ARYour
 * account". A monogram is decorative unless it is given a `label`, which makes
 * it an image with that name, for a monogram that stands alone.
 */
import { cn } from '../utils'

/**
 * "Bibek Thapa" → "BT": the first letter of the first `max` words, upper case.
 * Counts code points, so a Devanagari or accented first letter stays whole.
 * Empty for a missing or blank name; callers choose their own stand-in.
 */
export function initialsOf(name: string | null | undefined, max = 2): string {
  if (!name) return ''
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, max)
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toUpperCase()
}

/**
 * A person's initials (A-1): the first letters of their first and last
 * names, in the name's own script ("Asha Kumari Rai" → "AR", "सीता राई" → "सर").
 */
export function personInitialsOf(name: string | null | undefined): string {
  const words = (name ?? '').split(/\s+/).filter(Boolean)
  return initialsOf(words.length > 2 ? `${words[0]} ${words[words.length - 1]}` : words.join(' '))
}

export interface MonogramProps {
  /** What to draw: initials, or a short count such as "4". */
  text: string
  /** Name it for screen readers when nothing beside it says who it is. */
  label?: string
  className?: string
}

export function Monogram({ text, label, className }: MonogramProps) {
  return (
    <span
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      data-initials={text}
      className={cn('select-none before:content-[attr(data-initials)]', className)}
    />
  )
}
