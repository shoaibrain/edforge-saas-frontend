import type { AgreementRow } from './agreement-view'

export type StandingTone = 'teal' | 'gold' | 'orange' | 'red' | 'grey'

/** The one word a row's standing pill says, most urgent first, and its colour. */
export function standingLabel(r: AgreementRow, k: (key: string, o?: Record<string, unknown>) => string): { text: string; tone: StandingTone } {
  const s = r.standing
  if (s.standing === 'ended') return { text: k(`standing.${s.ended ?? 'expired'}`), tone: 'grey' }
  if (s.standing === 'draft') return { text: k('standing.draft'), tone: 'gold' }
  if (s.behind) return { text: k('standing.behind'), tone: 'red' }
  if (s.notBilledYet) return { text: k('standing.not_billed'), tone: 'gold' }
  if (s.ending) return { text: k('standing.ending', { count: s.daysLeft }), tone: 'orange' }
  if (s.standing === 'upcoming') return { text: k('standing.upcoming'), tone: 'gold' }
  return { text: k('standing.in_force'), tone: 'teal' }
}

export const PILL: Record<StandingTone, string> = {
  teal: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  gold: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
  orange: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]',
  red: 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]',
  grey: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
}

export function firstNames(row: AgreementRow, unnamed: string): string {
  return row.kids.map((k) => (k.name ? k.name.split(' ')[0] : unnamed)).join(', ')
}
