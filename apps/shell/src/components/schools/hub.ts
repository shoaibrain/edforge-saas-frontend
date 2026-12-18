/**
 * The Schools hub's rules (P-6, R4-6), one place for every width: the order
 * of the rows and the group figures, which add up from the rows or are left out.
 */
import type { School } from '@edforge/types'
import { needsYou } from '../../lib/today-moments'
import type { SchoolPulse } from '../../hooks/useSchoolPulses'

const byName = (a: School, b: School) => a.name.localeCompare(b.name)

/** The Schools hub's own path: nothing there belongs to one school (no lit place, no module badges, the switcher reads All schools). */
export function isSchoolsHub(pathname: string): boolean {
  return pathname === '/schools' || pathname.startsWith('/schools/')
}

/** The school's figures need the admin: attendance still open, or marks due. */
export function pulseNeedsYou(pulse: SchoolPulse | undefined): boolean {
  return !!pulse?.moment && needsYou(pulse.moment)
}

/**
 * Needs you first, then by name (board 1). Until every listed school has
 * answered the rows keep their name order, so nothing jumps while they load.
 */
export function orderSchools(schools: readonly School[], pulses: Readonly<Record<string, SchoolPulse>>, settled: boolean): School[] {
  const named = [...schools].sort(byName)
  if (!settled) return named
  const urgent = (s: School) => (pulseNeedsYou(pulses[s.id]) ? 0 : 1)
  return named.sort((a, b) => urgent(a) - urgent(b) || byName(a, b))
}

/** A school's students: enrolled as today's attendance counts them, else across the year's open classrooms. */
function studentsOf(pulse: SchoolPulse | undefined): number | null {
  return pulse?.students?.enrolled ?? pulse?.studentsInYear ?? null
}

export interface GroupTotals {
  /** Students per school in the rows' order, and their sum; null unless each school gave its count. */
  students: { total: number; parts: number[] } | null
  /** Students marked today of those enrolled, over the schools with school today; null unless each gave both. */
  marked: { marked: number; enrolled: number } | null
  /** Classrooms taken today of those expected, over every counted school; null unless each answered. */
  classrooms: { taken: number; total: number } | null
  /** Paid this year by value across the schools; null unless each school's owed model has figures. */
  fees: { collected: number; billed: number; rate: number | null } | null
  /** Schools whose figures need the admin; null until every school answered. */
  needs: number | null
}

/**
 * The group figures add up from the rows (board 1: "the band adds up"). A
 * figure is given only when every listed school gave its own, so a missing
 * school never reads as a smaller group.
 */
export function groupTotals(ids: readonly string[], pulses: Readonly<Record<string, SchoolPulse>>, withMoney: boolean): GroupTotals {
  const rows = ids.map((id) => pulses[id])
  if (rows.length === 0 || rows.some((p) => !p?.settled)) return { students: null, marked: null, classrooms: null, fees: null, needs: null }

  const parts = rows.map(studentsOf)
  const students = parts.every((n): n is number => n !== null) ? { total: parts.reduce((a, b) => a + b, 0), parts } : null

  const days = rows.filter((p) => p.today.status !== 'no_school')
  const counted = days.every((p) => p.today.status === 'ready')
  const marked = counted && days.length > 0 && days.every((p) => p.students)
    ? days.reduce((sum, p) => ({ marked: sum.marked + p.students!.marked, enrolled: sum.enrolled + p.students!.enrolled }), { marked: 0, enrolled: 0 })
    : null
  const classrooms = counted && days.length > 0
    ? days.reduce((sum, p) => ({ taken: sum.taken + p.today.taken, total: sum.total + p.today.total }), { taken: 0, total: 0 })
    : null

  const money = withMoney && rows.every((p) => p.money) ? rows.map((p) => p.money!) : null
  const fees = money
    ? (() => {
        const collected = money.reduce((n, m) => n + m.collected, 0)
        const billed = money.reduce((n, m) => n + m.billed, 0)
        return { collected, billed, rate: billed > 0 ? (collected / billed) * 100 : null }
      })()
    : null

  return { students, marked, classrooms, fees, needs: rows.filter(pulseNeedsYou).length }
}
