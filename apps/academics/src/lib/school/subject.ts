/**
 * A classroom's colour and glyph from its course's subject area, so the
 * cards, the list and the quick look show the same subject the same way.
 */
import type { LucideIcon } from 'lucide-react'
import { BookOpen, Briefcase, Cpu, FlaskConical, HeartPulse, Landmark, Languages, Palette, Shapes, Sigma, Wrench } from 'lucide-react'

export type SubjectTone = 'violet' | 'blue' | 'gold' | 'orange' | 'teal' | 'red'

const SUBJECTS: Record<string, { tone: SubjectTone; icon: LucideIcon }> = {
  mathematics: { tone: 'blue', icon: Sigma },
  science: { tone: 'teal', icon: FlaskConical },
  social_studies: { tone: 'orange', icon: Landmark },
  english_language_arts: { tone: 'violet', icon: BookOpen },
  world_languages: { tone: 'violet', icon: Languages },
  arts: { tone: 'red', icon: Palette },
  physical_education: { tone: 'gold', icon: HeartPulse },
  technology: { tone: 'blue', icon: Cpu },
  business: { tone: 'gold', icon: Briefcase },
  vocational: { tone: 'orange', icon: Wrench },
}

const OTHER = { tone: 'violet' as const, icon: Shapes }

export function subjectStyle(subjectArea: string | undefined): { tone: SubjectTone; icon: LucideIcon } {
  return (subjectArea && SUBJECTS[subjectArea]) || OTHER
}

/** Soft background and ink text for a subject colour. */
export const SUBJECT_COVER: Record<SubjectTone, string> = {
  violet: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  blue: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  gold: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  orange: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  teal: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  red: 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]',
}
