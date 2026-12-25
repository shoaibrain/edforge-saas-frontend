/** What each role's calendar opens on, what a view covers and where it steps to. */
import { addIsoDays } from '@edforge/date-utils'
import type { CalendarItem, CalendarRange, LayerId, TimePeriod, TimeView } from '@edforge/ui'
import type { V2Role } from '../../../config/nav-v2'
import { weekdayOf, weekStartOf, type Dates } from './dates'

export const PERIODS: readonly TimePeriod[] = ['day', 'week', 'month', 'term', 'year']
export const isView = (value: string | null): value is TimeView => value === 'schedule' || PERIODS.some((period) => period === value)

/** The one view switched on for a role, where not all of them are yet. roles.ts `units` tells the design check the same. */
export const onlyView = (role: V2Role): TimeView | undefined => (role === 'parent' || role === 'student' ? 'schedule' : undefined)

const LEADERS: readonly V2Role[] = ['admin', 'principal', 'vice-principal']
export const leads = (role: V2Role) => LEADERS.includes(role)

/** CL-2: a day's own work opens on Day, what is coming on Schedule, a month's money on Month. */
export function opensOn(role: V2Role, phone: boolean): TimeView {
  if (role === 'teacher' || role === 'student') return 'day'
  if (phone || role === 'nurse' || role === 'parent') return 'schedule'
  return role === 'accountant' ? 'month' : 'day'
}

/** The layer a role came for: it leads a month's cells. */
export const leadLayer = (role: V2Role): LayerId | undefined => (role === 'accountant' ? 'fees' : undefined)

/** How far a person's own day looks ahead, and what that is called. */
export function comingUpTo(role: V2Role, date: string, weekStart: number): { to: string; note: string } {
  const weekEnd = addIsoDays(weekStartOf(date, weekStart), 6)
  if (role === 'nurse') return { to: addIsoDays(weekEnd, 7), note: 'This week and next' }
  if (role === 'accountant') return { to: addIsoDays(date, 21), note: 'Next 3 weeks' }
  if (role === 'staff') return { to: addIsoDays(date, 30), note: 'This month' }
  return { to: weekEnd, note: 'This week' }
}

interface Run {
  start: string
  end: string
}

/** The term a day is in; between terms, the one that comes next. */
export function termFor<Term extends Run>(terms: readonly Term[], date: string): Term | undefined {
  return terms.find((term) => date <= term.end) ?? terms[terms.length - 1]
}

const holds = (run: Run, date: string) => run.start <= date && date <= run.end

export interface StepContext {
  dates: Dates
  today: string
  weekend: readonly number[]
  terms: readonly Run[]
}

/** The day the page stands on after moving one period; the same day where there is nowhere to go. */
export function step(view: TimeView, from: string, by: 1 | -1, { dates, today, weekend, terms }: StepContext): string {
  switch (view) {
    case 'day': {
      let next = addIsoDays(from, by)
      if (weekend.length < 7) while (weekend.includes(weekdayOf(next))) next = addIsoDays(next, by)
      return next
    }
    case 'week':
    case 'schedule':
      return addIsoDays(from, 7 * by)
    case 'month': {
      const start = by > 0 ? dates.nextMonth(from) : dates.previousMonth(from)
      return holds({ start, end: addIsoDays(dates.nextMonth(start), -1) }, today) ? today : start
    }
    case 'term': {
      const at = termFor(terms, from)
      const term = at && terms[terms.indexOf(at) + by]
      if (!term) return from
      return holds(term, today) ? today : term.start
    }
    // Only the current school year is read.
    case 'year':
      return from
  }
}

/** A student's Schedule says which class comes next today, and how many follow it. */
export function nextClass(lessons: readonly { id: string; date: string; start: number; end: number; subject?: string; teacher?: string; title: string; where: string }[], today: string, now: number): CalendarItem | undefined {
  const [next, ...after] = lessons.filter((each) => each.date === today && each.start > now).sort((a, b) => a.start - b.start)
  if (!next) return undefined
  const left = after.length === 0 ? undefined : `${after.length} more ${after.length === 1 ? 'class' : 'classes'} today`
  const where = [next.where, next.teacher].filter(Boolean).join(' · ')
  return { id: next.id, kind: 'academic', title: `${next.subject ?? next.title} is next`, start: today, startMinute: next.start, endMinute: next.end, ...(where && { where }), ...(left && { who: left }) }
}

/** A term's exams are named on the day they begin; from then on each day has its own. */
export function examsBegin(items: readonly CalendarItem[], { from, to }: CalendarRange): readonly CalendarItem[] {
  return items.map((item) => {
    if (item.kind !== 'exam' || item.startMinute !== undefined || !item.end || item.start < from || item.start > to) return item
    return { ...item, end: undefined, title: `${item.title} begin`, short: 'Exams begin' }
  })
}
