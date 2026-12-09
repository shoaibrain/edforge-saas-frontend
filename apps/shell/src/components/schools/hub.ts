/**
 * The Schools hub's rules (P-6, R4-6), one place for every width: the order
 * of the rows, the short names on the band's tiles, each school's attendance
 * by the Today rule, and the group figures, which add up from the rows or
 * are left out.
 */
import type { School } from '@edforge/types'
import { needsYou } from '../../lib/today-moments'
import type { SchoolPulse } from '../../hooks/useSchoolPulses'

const byName = (a: School, b: School) => a.name.localeCompare(b.name)

/** The Schools hub's own path: nothing there belongs to one school (no lit place, no module badges, the switcher reads All schools). */
export function isSchoolsHub(pathname: string): boolean {
  return pathname === '/schools' || pathname.startsWith('/schools/')
}

/**
 * The group's districts, counted from the school records (S12-04, L-25):
 * each district once, sorted. `complete` only when every school names its
 * district, so a header never claims "in 3 districts" over schools that have
 * none.
 */
export function districtsOf(schools: readonly School[]): { names: string[]; complete: boolean } {
  const of = schools.map((s) => s.address?.district?.trim() ?? '')
  const names = [...new Set(of.filter(Boolean))].sort((a, b) => a.localeCompare(b))
  return { names, complete: schools.length > 0 && of.every(Boolean) }
}

/** The province every school is in, when they share one; null otherwise. */
export function sharedProvince(schools: readonly School[]): string | null {
  const of = new Set(schools.map((s) => s.address?.province?.trim() ?? ''))
  if (of.size !== 1) return null
  const [only] = of
  return only || null
}

/**
 * Archetypes whose schools belong to an association of the same name
 * (S12-04, L-26). The association comes from the tenant's archetype, set at
 * provisioning, never from seeded organization or authority records.
 */
const ASSOCIATION_ARCHETYPES: ReadonlySet<string> = new Set(['PABSON'])

/** The group's association, from the tenant archetype; null when the archetype has none. */
export function associationFor(archetype: string | null | undefined): string | null {
  return archetype && ASSOCIATION_ARCHETYPES.has(archetype) ? archetype : null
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

/**
 * The band's tile names: the words every school's name starts with are the
 * group's, so a tile keeps what tells the schools apart ("Suryodaya
 * Montessori", "Suryodaya Basic School" → "Montessori", "Basic School").
 * A name that would be left empty keeps its full form.
 */
export function shortNames(names: readonly string[]): string[] {
  if (names.length < 2) return [...names]
  const words = names.map((n) => n.trim().split(/\s+/))
  let shared = 0
  const shortest = Math.min(...words.map((w) => w.length))
  while (shared < shortest && words.every((w) => w[shared].toLowerCase() === words[0][shared].toLowerCase())) shared++
  return words.map((w, i) => (w.length > shared ? w.slice(shared).join(' ') : names[i]))
}

/**
 * A school's attendance today by the Today rule (S12-03, L-22), from the same
 * reads and selectors as Today: students marked of enrolled and classrooms
 * taken until every classroom is taken ("113 of 272 marked · 4 of 10
 * classrooms"), then the share present ("93% present · all 8 classrooms").
 * Without the day's student counts, only the classrooms. Null when the day
 * has no figures (still loading, no classroom expected, not a school day or a
 * failed read: the row says that in words).
 */
export type AttendanceLine =
  | { kind: 'marked'; marked: number; enrolled: number; taken: number; total: number }
  | { kind: 'present'; rate: number; total: number }
  | { kind: 'classrooms'; taken: number; total: number }

export function attendanceLine(pulse: SchoolPulse | undefined): AttendanceLine | null {
  if (!pulse || pulse.today.status !== 'ready' || pulse.today.total === 0) return null
  const { taken, total, rate } = pulse.today
  if (taken >= total && rate != null) return { kind: 'present', rate, total }
  if (pulse.students) return { kind: 'marked', marked: pulse.students.marked, enrolled: pulse.students.enrolled, taken, total }
  return { kind: 'classrooms', taken, total }
}

/** A school's students: enrolled as today's attendance counts them, else across the year's open classrooms. */
export function studentsOf(pulse: SchoolPulse | undefined): number | null {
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
