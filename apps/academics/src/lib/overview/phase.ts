/**
 * Where the school is in its year (#717 plan §4 B5, spec §11.16), from its own
 * academic year and exams, and which Academics cards a person sees in what
 * order.
 *
 * - New session: the first four weeks of the year.
 * - Exams: from an exam's start until its results are published.
 * - Year end: from the final exam's start until the year ends.
 * - Teaching: the rest.
 */
import type { ExamResponseDto } from '@aibrains/shared-types'
import { daysFrom } from '../exams/dates'

export type Phase = 'newSession' | 'teaching' | 'exams' | 'yearEnd'
export type OverviewCard = 'admissions' | 'attendance' | 'marks' | 'closing'

/** The card each phase leads with. */
export const PHASE_CARD: Record<Phase, OverviewCard> = { newSession: 'admissions', teaching: 'attendance', exams: 'marks', yearEnd: 'closing' }
/** School-year order: admissions, then attendance, marks, closing. */
export const YEAR_ORDER: readonly OverviewCard[] = ['admissions', 'attendance', 'marks', 'closing']

const NEW_SESSION_DAYS = 28

type ExamLike = Pick<ExamResponseDto, 'examId' | 'examName' | 'examType' | 'status' | 'startDate' | 'endDate'>

/** Exams in their window today: started, not yet published. */
export function examsInWindow<E extends ExamLike>(exams: readonly E[], today: string): E[] {
  return exams.filter((e) => e.startDate <= today && e.status !== 'published' && e.status !== 'draft').sort((a, b) => a.endDate.localeCompare(b.endDate))
}

export function phaseOf(input: { today: string; yearStart: string; yearEnd: string; exams: readonly ExamLike[] }): Phase {
  const { today, yearStart, exams } = input
  if (exams.some((e) => e.examType === 'final' && e.startDate <= today) && today <= input.yearEnd) return 'yearEnd'
  if (examsInWindow(exams, today).length > 0) return 'exams'
  if (today >= yearStart && daysFrom(yearStart, today) < NEW_SESSION_DAYS) return 'newSession'
  return 'teaching'
}

/** The next exam to start, with how many days away it is. */
export function nextExam<E extends ExamLike>(exams: readonly E[], today: string): { exam: E; days: number } | null {
  const next = exams.filter((e) => e.startDate > today && e.status !== 'published').sort((a, b) => a.startDate.localeCompare(b.startDate))[0]
  return next ? { exam: next, days: daysFrom(today, next.startDate) } : null
}

export interface ArrangePrefs {
  follow: boolean
  pinned: OverviewCard[]
  hidden: OverviewCard[]
}

export const DEFAULT_PREFS: ArrangePrefs = { follow: true, pinned: [], hidden: [] }

/**
 * The cards in the order they show: pinned first, in the person's order;
 * then, following the school year, the phase's card and the rest in
 * school-year order. A hidden card comes back by itself when its phase comes.
 */
export function arrangeCards(phase: Phase, prefs: ArrangePrefs): OverviewCard[] {
  const lead = PHASE_CARD[phase]
  const hidden = new Set(prefs.hidden.filter((c) => !(prefs.follow && c === lead)))
  const rest = prefs.follow ? [lead, ...YEAR_ORDER.filter((c) => c !== lead)] : [...YEAR_ORDER]
  const pinned = prefs.pinned.filter((c) => !hidden.has(c))
  return [...pinned, ...rest.filter((c) => !pinned.includes(c) && !hidden.has(c))]
}

const KEY = 'edforge.academics.arrange'

/** Per person and school, on this device, until a preferences field exists (D5). */
export function prefsKey(userId: string | undefined, schoolId: string): string {
  return `${KEY}.${userId ?? 'anon'}.${schoolId}`
}

export function readPrefs(raw: string | null): ArrangePrefs {
  if (!raw) return DEFAULT_PREFS
  try {
    const p = JSON.parse(raw) as Partial<ArrangePrefs>
    const cards = (v: unknown) => (Array.isArray(v) ? v.filter((c): c is OverviewCard => (YEAR_ORDER as readonly string[]).includes(c as string)) : [])
    return { follow: p.follow !== false, pinned: cards(p.pinned), hidden: cards(p.hidden) }
  } catch {
    return DEFAULT_PREFS
  }
}
