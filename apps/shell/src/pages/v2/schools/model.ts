/** All schools (design shell/schools/all-schools): which school needs the admin first, and the group's figures. */
import type { SchoolPulse } from '../../../hooks/useSchoolPulses'

export interface SchoolFigures {
  id: string
  name: string
  pulse: SchoolPulse | undefined
}

export const openClasses = (p: SchoolPulse | undefined): number => (p && p.today.status === 'ready' ? Math.max(0, p.today.total - p.today.taken) : 0)

const paid = (p: SchoolPulse | undefined): number => p?.money?.rate ?? Number.POSITIVE_INFINITY

/** Classes not taken first (most first), then the furthest behind on fees, then by name. */
export function byNeed<T extends SchoolFigures>(schools: readonly T[]): T[] {
  return [...schools].sort((a, b) => openClasses(b.pulse) - openClasses(a.pulse) || paid(a.pulse) - paid(b.pulse) || a.name.localeCompare(b.name))
}

/** Whether this school has collected the smallest share of its fees, among two or more that gave one. */
export function furthestBehind(school: SchoolFigures, all: readonly SchoolFigures[]): boolean {
  const rates = all.map((s) => s.pulse?.money?.rate).filter((r): r is number => r != null)
  const own = school.pulse?.money?.rate
  return own != null && rates.length > 1 && rates.every((r) => own <= r) && rates.some((r) => own < r)
}

/** The group's totals, each only when every school gave it: a missing school never reads as a smaller group. */
export function groupFigures(all: readonly SchoolFigures[]) {
  // In = present among those marked: the rate each school's Today shows, counted back to students.
  const students = all.every((s) => s.pulse?.students && s.pulse.today.rate != null)
    ? all.reduce((sum, s) => ({ in: sum.in + Math.round((s.pulse!.students!.marked * s.pulse!.today.rate!) / 100), enrolled: sum.enrolled + s.pulse!.students!.enrolled }), { in: 0, enrolled: 0 })
    : null
  const money = all.every((s) => s.pulse?.money)
    ? all.reduce((sum, s) => ({ collected: sum.collected + s.pulse!.money!.collected, billed: sum.billed + s.pulse!.money!.billed }), { collected: 0, billed: 0 })
    : null
  return { students, money: money && money.billed > 0 ? money : null }
}
