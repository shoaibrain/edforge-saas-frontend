/**
 * Period sets as the school has them today (PD-02, plan §3.3 and §10.1).
 * Class periods are grouped by their free-text `periodSet`; each bell schedule
 * is its own set. Days come only from a bell schedule's `dayOfWeek[]`; neither
 * source carries grades until BE-CAL-1, so nothing here invents them.
 */
import { minutesOf } from '@edforge/date-utils'

export interface SourcePeriod {
  id: string
  name: string
  startTime: string
  endTime: string
  periodType?: string
  periodSet?: string
  sortOrder?: number
  dayOfWeek?: readonly string[]
}

export interface SourceSchedule {
  bellScheduleId: string
  bellScheduleName: string
  isDefault?: boolean
  classPeriods?: readonly (Omit<SourcePeriod, 'id' | 'name'> & { classPeriodName: string; periodNumber?: number })[]
}

export type SetRowKind = 'class' | 'break' | 'other'

export interface SetRow {
  id: string
  kind: SetRowKind
  /** 1-based among the set's classes; 0 for breaks and other rows. */
  number: number
  name: string
  periodType?: string
  startTime: string
  endTime: string
  start: number
  end: number
  minutes: number
}

export interface PeriodSet {
  key: string
  source: 'periods' | 'bell'
  /** The set's label ("Upper"), or null for class periods with no set. */
  label: string | null
  rows: SetRow[]
  start: number
  end: number
  classes: number
  /** Weekdays (0 = Sunday) the set runs on, or null when the data doesn't say. */
  days: number[] | null
  isDefault: boolean
}

export interface PossibleOverlap {
  a: { set: string; row: SetRow }
  b: { set: string; row: SetRow }
}

const BREAKS = new Set(['lunch', 'recess', 'passing'])
const CLASSES = new Set(['instructional'])
const KNOWN_ORDER = ['lower', 'upper', 'fri']
const FRIDAY = new Set(['fri', 'friday'])
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

function toRows(periods: readonly SourcePeriod[]): SetRow[] {
  const sorted = periods
    .filter((p) => !Number.isNaN(minutesOf(p.startTime)) && !Number.isNaN(minutesOf(p.endTime)))
    .sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime) || (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
  let number = 0
  return sorted.map((p) => {
    const type = p.periodType ?? 'instructional'
    const kind: SetRowKind = BREAKS.has(type) ? 'break' : CLASSES.has(type) ? 'class' : 'other'
    if (kind === 'class') number += 1
    const start = minutesOf(p.startTime)
    const end = minutesOf(p.endTime)
    return { id: p.id, kind, number: kind === 'class' ? number : 0, name: p.name, periodType: type, startTime: p.startTime, endTime: p.endTime, start, end, minutes: end - start }
  })
}

function makeSet(key: string, source: PeriodSet['source'], label: string | null, rows: SetRow[], days: number[] | null, isDefault = false): PeriodSet {
  return {
    key,
    source,
    label,
    rows,
    start: rows.length ? Math.min(...rows.map((r) => r.start)) : 0,
    end: rows.length ? Math.max(...rows.map((r) => r.end)) : 0,
    classes: rows.filter((r) => r.kind === 'class').length,
    days,
    isDefault,
  }
}

function labelRank(label: string): number {
  const i = KNOWN_ORDER.indexOf(label.trim().toLowerCase())
  return i < 0 ? KNOWN_ORDER.length : i
}

/** Lower, Upper, Fri, any other label (A to Z), periods with no set, then the bell schedules (the default first). */
export function buildPeriodSets(periods: readonly SourcePeriod[], schedules: readonly SourceSchedule[]): PeriodSet[] {
  const groups = new Map<string, SourcePeriod[]>()
  for (const p of periods) {
    const label = p.periodSet?.trim() ?? ''
    groups.set(label, [...(groups.get(label) ?? []), p])
  }
  const labels = [...groups.keys()].filter(Boolean).sort((a, b) => labelRank(a) - labelRank(b) || a.localeCompare(b))
  const sets = labels.map((label) => makeSet(`set:${label}`, 'periods', label, toRows(groups.get(label)!), null))
  if (groups.has('')) sets.push(makeSet('set:', 'periods', null, toRows(groups.get('')!), null))

  const bells = [...schedules].sort((a, b) => Number(!!b.isDefault) - Number(!!a.isDefault) || a.bellScheduleName.localeCompare(b.bellScheduleName))
  for (const s of bells) {
    const source = (s.classPeriods ?? []).map((p, i) => ({ ...p, id: `${s.bellScheduleId}:${i}`, name: p.classPeriodName, sortOrder: p.periodNumber ?? i }))
    sets.push(makeSet(`bell:${s.bellScheduleId}`, 'bell', s.bellScheduleName, toRows(source), scheduleDays(source), !!s.isDefault))
  }
  return sets.filter((s) => s.rows.length > 0)
}

/** The days a bell schedule's periods name, or null when none of them does. */
function scheduleDays(periods: readonly SourcePeriod[]): number[] | null {
  const named = periods.filter((p) => p.dayOfWeek?.length)
  if (!named.length) return null
  const days = new Set<number>()
  for (const p of named) for (const d of p.dayOfWeek!) if (WEEKDAYS.includes(d)) days.add(WEEKDAYS.indexOf(d))
  return days.size ? [...days].sort((a, b) => a - b) : null
}

/** School hours: the earliest start to the latest end across the sets, or null with no periods. */
export function schoolHours(sets: readonly PeriodSet[]): { start: number; end: number } | null {
  if (!sets.length) return null
  return { start: Math.min(...sets.map((s) => s.start)), end: Math.max(...sets.map((s) => s.end)) }
}

/**
 * Classes with the same number in two class-period sets whose times overlap
 * without being the same slot (Lower P3 11:35–12:15 and Upper P3 11:45–12:30).
 * Days aren't known for class periods, so this is only ever a possible
 * overlap; real detection is BE-CAL-1. The Fri set replaces the others on
 * Fridays (§10.1), so it is never compared with them.
 */
export function possibleOverlaps(sets: readonly PeriodSet[]): PossibleOverlap[] {
  const named = sets.filter((s) => s.source === 'periods' && s.label && !FRIDAY.has(s.label.trim().toLowerCase()))
  const out: PossibleOverlap[] = []
  for (let i = 0; i < named.length; i++) {
    for (let j = i + 1; j < named.length; j++) {
      for (const a of named[i].rows) {
        if (a.kind !== 'class') continue
        const b = named[j].rows.find((r) => r.kind === 'class' && r.number === a.number)
        if (!b) continue
        const same = a.start === b.start && a.end === b.end
        if (!same && a.start < b.end && b.start < a.end) out.push({ a: { set: named[i].label!, row: a }, b: { set: named[j].label!, row: b } })
      }
    }
  }
  return out
}

export function clockOf(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
