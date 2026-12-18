export type SubjectTone = 'violet' | 'blue' | 'gold' | 'orange' | 'teal' | 'red'

/** Soft background and ink text for a subject colour. */
export const SUBJECT_COVER: Record<SubjectTone, string> = {
  violet: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  blue: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  gold: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  orange: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  teal: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  red: 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]',
}
