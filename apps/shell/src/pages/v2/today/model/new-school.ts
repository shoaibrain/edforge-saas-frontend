/**
 * Which view a new school's Today holds, and the one step that comes next
 * (design shell/today/new-school). A step is done when its records exist.
 */
export const SETUP_STEPS = ['details', 'year', 'classes', 'day', 'staff', 'students', 'timetable', 'fees'] as const
export type SetupStep = (typeof SETUP_STEPS)[number]

export type NewSchoolView =
  | { view: 'empty' | 'part-way'; next: SetupStep; done: readonly SetupStep[]; later: readonly SetupStep[] }
  | { view: 'countdown' | 'first-morning' }

export interface NewSchoolFacts {
  /** The school's day, YYYY-MM-DD. */
  today: string
  /** The first day of the school's first year; null while no year is set. */
  firstDay: string | null
  /** A school that has run a year before is not new, whatever it still lacks. */
  ranBefore: boolean
  has: Readonly<Record<SetupStep, boolean>>
}

/** Null once the ordinary Today holds: from the day after the first school day. */
export function newSchoolView({ today, firstDay, ranBefore, has }: NewSchoolFacts): NewSchoolView | null {
  if (ranBefore) return null
  if (firstDay && today > firstDay) return null
  if (firstDay && today === firstDay) return { view: 'first-morning' }
  const open = SETUP_STEPS.filter((s) => !has[s])
  const next = open[0]
  if (!next) return firstDay ? { view: 'countdown' } : null
  return { view: firstDay ? 'part-way' : 'empty', next, done: SETUP_STEPS.filter((s) => has[s]), later: open.slice(1) }
}

const NAMES: Record<SetupStep, string> = {
  details: 'school details',
  year: 'the school year',
  classes: 'grades and classes',
  day: 'the school day',
  staff: 'staff',
  students: 'students',
  timetable: 'the timetable',
  fees: 'fees',
}

/** "Then students, the timetable and fees." */
export function thenSentence(later: readonly SetupStep[]): string | null {
  const names = later.map((s) => NAMES[s])
  if (!names.length) return null
  return `Then ${names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`}.`
}
