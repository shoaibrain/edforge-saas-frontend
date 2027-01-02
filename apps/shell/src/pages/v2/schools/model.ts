/** All schools (design shell/schools/all-schools): which school needs the admin first, and the group's figures. */
import type { ApprovalInboxResponseDto } from '@aibrains/shared-types'
import type { SchoolPulse } from '../../../hooks/useSchoolPulses'

export interface SchoolFigures {
  id: string
  name: string
  pulse: SchoolPulse | undefined
}

export type SchoolWaiting =
  | { state: 'off' | 'loading' | 'failed' }
  /** `total` counts every kind the inbox holds; `staff` and `students` are the leave requests among them. */
  | { state: 'ready'; total: number; staff: number; students: number; oldestDays: number }

const LEAVE = ['staff_leave', 'student_leave'] as const

export function waitingOf(inbox: ApprovalInboxResponseDto, today: string, timeZone: string): SchoolWaiting {
  // A kind that didn't answer has no true 0.
  if (inbox.unavailable.length > 0) return { state: 'failed' }
  const dayOf = (at: string) => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone }).format(new Date(at))
  const ages = inbox.items
    .filter((i) => (LEAVE as readonly string[]).includes(i.kind) && i.since)
    .map((i) => Math.round((Date.parse(today) - Date.parse(dayOf(i.since!))) / 86_400_000))
  return { state: 'ready', total: inbox.total, staff: inbox.counts.staff_leave ?? 0, students: inbox.counts.student_leave ?? 0, oldestDays: Math.max(0, ...ages) }
}

export const openClasses = (p: SchoolPulse | undefined): number => (p && p.today.status === 'ready' ? Math.max(0, p.today.total - p.today.taken) : 0)

export const unread = (p: SchoolPulse | undefined): boolean => p?.today.status === 'failed' || p?.today.status === 'refused' || p?.moneyState === 'failed'

const paid = (p: SchoolPulse | undefined): number => p?.money?.rate ?? Number.POSITIVE_INFINITY

/** Classes not taken first (most first), then the furthest behind on fees, then by name. A school whose figures didn't load goes last. */
export function byNeed<T extends SchoolFigures>(schools: readonly T[]): T[] {
  return [...schools].sort((a, b) => Number(unread(a.pulse)) - Number(unread(b.pulse)) || openClasses(b.pulse) - openClasses(a.pulse) || paid(a.pulse) - paid(b.pulse) || a.name.localeCompare(b.name))
}

/** Whether this school has collected the smallest share of its fees, among two or more that gave one. */
export function furthestBehind(school: SchoolFigures, all: readonly SchoolFigures[]): boolean {
  const rates = all.map((s) => s.pulse?.money?.rate).filter((r): r is number => r != null)
  const own = school.pulse?.money?.rate
  return own != null && rates.length === all.length && rates.length > 1 && rates.every((r) => own <= r) && rates.some((r) => own < r)
}

/** "Quarry Hill" for "Quarry Hill School": its name without a last word "School". */
export const calledBy = (name: string): string => name.replace(/\s+School$/, '')

/** "Grade 11 A and 11 B": a word every name starts with is said once. */
export function classNames(names: readonly string[], language: string): string {
  const head = names[0]?.split(' ')[0] ?? ''
  const shared = names.length > 1 && names.every((n) => n.startsWith(`${head} `))
  return new Intl.ListFormat(language, { style: 'long', type: 'conjunction' }).format(shared ? names.map((n, i) => (i ? n.slice(head.length + 1) : n)) : [...names])
}

/** The period now running, once it has a quarter of an hour or less to go. */
export function periodNearlyOver(periods: ReadonlyArray<{ classPeriodName?: string; startTime: string; endTime: string }>, now: string): string | undefined {
  const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
  const at = minutes(now)
  return periods.find((p) => minutes(p.startTime) <= at && at < minutes(p.endTime) && minutes(p.endTime) - at <= 15)?.classPeriodName
}

/** The group's totals, each only when every school gave it: a missing school never reads as a smaller group. */
export function groupFigures(all: readonly SchoolFigures[]) {
  // In = present among those marked: the rate each school's Today shows, counted back to students.
  const students = all.every((s) => s.pulse?.students && s.pulse.today.status === 'ready' && s.pulse.today.rate != null)
    ? all.reduce((sum, s) => ({ in: sum.in + Math.round((s.pulse!.students!.marked * s.pulse!.today.rate!) / 100), enrolled: sum.enrolled + s.pulse!.students!.enrolled }), { in: 0, enrolled: 0 })
    : null
  const money = all.every((s) => s.pulse?.money)
    ? all.reduce((sum, s) => ({ collected: sum.collected + s.pulse!.money!.collected, billed: sum.billed + s.pulse!.money!.billed }), { collected: 0, billed: 0 })
    : null
  return { students, money: money && money.billed > 0 ? money : null }
}
