/** The crayon dot beside a line of a list (an event, an effect of a plan). Always paired with words. */
export type DotTone = 'teal' | 'blue' | 'violet' | 'gold' | 'orange' | 'red' | 'muted'

export const DOT_CLASS: Record<DotTone, string> = {
  teal: 'bg-[rgb(var(--crayon-teal))]',
  blue: 'bg-[rgb(var(--crayon-blue))]',
  violet: 'bg-[rgb(var(--crayon-violet))]',
  gold: 'bg-[rgb(var(--crayon-gold))]',
  orange: 'bg-[rgb(var(--crayon-orange))]',
  red: 'bg-[rgb(var(--crayon-red))]',
  muted: 'bg-[rgb(var(--text-tertiary))]',
}
