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

export interface SetupCopy {
  headline: string
  line: string
  button: string
  /** The design route the button opens. */
  to: string
  /** The one filled button on the page is the admin's. */
  filled: boolean
  then: string
}

const PATHS: Record<SetupStep, string> = {
  details: '/academics/setup',
  year: '/academics/setup/year',
  classes: '/academics/setup/classes',
  day: '/academics/setup/day',
  staff: '/people/staff/new',
  students: '/academics/students/import',
  timetable: '/academics/setup/timetable',
  fees: '/finance/configuration/fee-structures',
}

export const setupPath = (step: SetupStep) => PATHS[step]

/** The page's words for the step that comes next, for the admin and for the principal. */
export function setupCopy(next: SetupStep, later: readonly SetupStep[], who: 'admin' | 'principal', school: string, classes: number): SetupCopy | null {
  const admin = who === 'admin'
  const count = classes === 1 ? '1 class' : `${classes} classes`
  const words: Partial<Record<SetupStep, { admin: [string, string, string]; principal: [string, string, string] }>> = {
    year: {
      admin: ['Start with the school year', 'Set the first day, the last day and the terms. Classes, attendance and bills all follow these dates.', 'Set the school year'],
      principal: [`${school} is being set up`, 'Nothing needs you yet. The school year comes next, and an admin sets it.', 'See the school year'],
    },
    classes: {
      admin: ['Add the grades and classes next', `Choose the grades ${school} teaches, and the classes in each one. Teachers and students are placed in them.`, 'Add grades and classes'],
      principal: [`${school} has its school year`, 'Nothing needs you yet. Grades and classes come next, and an admin adds them.', 'See grades and classes'],
    },
    day: {
      admin: ['Set the school day next', 'Set when school starts and ends, the periods and lunch. Attendance and the timetable follow these times.', 'Set the school day'],
      principal: [`${school} has its classes`, 'Nothing needs you yet. The school day comes next, and an admin sets it.', 'See the school day'],
    },
    staff: {
      admin: ['Add the staff next', `${school} has ${count}, and no homeroom teachers yet.`, 'Add staff'],
      principal: [`${school} has its school day`, `Nothing needs you yet. Staff come next, so the ${count} get their homeroom teachers. An admin usually adds them, and you can too.`, 'Add staff'],
    },
    students: {
      admin: ['Add the students next', `All ${count} have a homeroom teacher, and no students yet.`, 'Add students'],
      principal: [`${school} has its teachers`, 'Nothing needs you yet. Students come next. An admin usually adds them, and you can too.', 'Add students'],
    },
    timetable: {
      admin: ['Make the timetable next', 'Give each class its subjects, teachers and rooms, period by period. Teachers see their own day from it.', 'Make the timetable'],
      principal: [`${school} has its students`, 'Nothing needs you yet. The timetable comes next. An admin usually makes it, and you can too.', 'Make the timetable'],
    },
    fees: {
      admin: ['Set the fees next', 'Set what each grade pays and when it is due. The first bills are made from it, and none goes out until someone sends it.', 'Set the fees'],
      principal: [`${school} has its timetable`, 'Nothing needs you yet. Fees come next. An admin usually sets them, and you can too.', 'Set the fees'],
    },
  }
  const found = words[next]?.[who]
  if (!found) return null
  const [headline, line, button] = found
  return { headline, line, button, to: PATHS[next], filled: admin, then: thenSentence(later) ?? 'That is the last step before the first day.' }
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** "Monday to Friday", or the days named where they don't run together. */
export function weekWords(schoolDays: readonly number[]): string | null {
  const days = [...new Set(schoolDays)].sort((a, b) => a - b)
  if (!days.length) return null
  const run = days.every((d, i) => i === 0 || d === days[i - 1]! + 1)
  if (run && days.length > 2) return `${DAY_NAMES[days[0]!]} to ${DAY_NAMES[days.at(-1)!]}`
  return days.map((d) => DAY_NAMES[d]).join(', ')
}
