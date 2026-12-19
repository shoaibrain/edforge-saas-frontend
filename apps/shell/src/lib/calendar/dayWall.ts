/**
 * The Day wall (FS-20, shell-calendar-day): classes down, periods across, ink
 * only where something is wrong. Built from the whole-school day read
 * (`scope=school`): a classroom with no teacher (every teacher on approved
 * leave, or none assigned), one whose attendance is not marked in a period that
 * has begun, and one a substitute covers.
 *
 * Gap: "Library" (a class away in the library) has no read, so it is never marked.
 */
import { minutesOf } from '@edforge/date-utils'
import type { TimetablePeriodDto } from '@aibrains/shared-types'
import type { BellPeriod } from './weekLayout'

export type DayMark = 'noTeacher' | 'notMarked' | 'cover'
export const MARKS: readonly DayMark[] = ['noTeacher', 'notMarked', 'cover']
export type Phase = 'past' | 'now' | 'next'

export interface DayColumn {
  id: string
  /** 1-based among the periods; 0 for a break. */
  number: number
  isBreak: boolean
  name: string
  startTime: string
  endTime: string
  phase: Phase
}

export interface DayCell {
  period: TimetablePeriodDto
  mark: DayMark | null
  /** Matches the find words. */
  hit: boolean
}

export interface DayRow {
  sectionId: string
  name: string
  group: string
  /** First of its grade after another: a hairline and a gap above. */
  first: boolean
  cells: Map<string, DayCell>
}

const BREAKS = new Set(['lunch', 'recess', 'passing'])

/** How far through a period `now` is, 0 to 1. */
export function progressOf(now: number, start: string, end: string): number {
  return Math.max(0, Math.min(1, (now - minutesOf(start)) / (minutesOf(end) - minutesOf(start))))
}

/** Where `now` (minutes into the school's day) sits against a period; a day gone is all past, a day to come all next. */
export function phaseOf(day: string, today: string, now: number | null, start: string, end: string): Phase {
  if (day < today) return 'past'
  if (day > today || now == null) return 'next'
  if (now >= minutesOf(end)) return 'past'
  return now >= minutesOf(start) ? 'now' : 'next'
}

/** The bell's periods, plus any period the day read names that the bell does not. */
export function columnsOf(bell: readonly BellPeriod[], periods: readonly TimetablePeriodDto[], day: string, today: string, now: number | null): DayColumn[] {
  const byId = new Map<string, Omit<DayColumn, 'phase' | 'number'> & { type?: string }>()
  for (const b of bell) {
    byId.set(b.periodId, { id: b.periodId, isBreak: BREAKS.has(b.periodType), name: b.classPeriodName, startTime: b.startTime, endTime: b.endTime, type: b.periodType })
  }
  for (const p of periods) {
    if (byId.has(p.classPeriodId) || !p.startTime || !p.endTime) continue
    byId.set(p.classPeriodId, { id: p.classPeriodId, isBreak: false, name: p.periodName ?? '', startTime: p.startTime, endTime: p.endTime })
  }
  let number = 0
  return [...byId.values()]
    .sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime))
    .map(({ type: _type, ...c }) => ({ ...c, number: c.isBreak ? 0 : ++number, phase: phaseOf(day, today, now, c.startTime, c.endTime) }))
}

const gradeOf = (name: string): { group: string; rank: number } => {
  const digits = /(\d+)/.exec(name)
  return digits ? { group: digits[1]!, rank: Number(digits[1]) } : { group: 'pre', rank: -1 }
}

export const firstName = (name: string | undefined) => name?.trim().split(/\s+/)[0] ?? ''

const teachers = (p: TimetablePeriodDto) => p.staff.filter((s) => s.role !== 'staff')

export function markOf(p: TimetablePeriodDto, phase: Phase): DayMark | null {
  if (p.coverNeeded || teachers(p).length === 0) return 'noTeacher'
  if (p.cover) return 'cover'
  return p.attendanceTaken === false && phase === 'past' ? 'notMarked' : null
}

const wordsOf = (p: TimetablePeriodDto) =>
  [p.courseName, p.sectionName, p.room, ...p.staff.map((s) => s.name), p.cover?.substituteName].filter(Boolean).join(' ').toLowerCase()

export function rowsOf(periods: readonly TimetablePeriodDto[], columns: readonly DayColumn[], query: string): DayRow[] {
  const phase = new Map(columns.map((c) => [c.id, c.phase]))
  const find = query.trim().toLowerCase()
  const sections = new Map<string, DayRow & { rank: number; seen: number }>()
  for (const p of periods) {
    if (!phase.has(p.classPeriodId)) continue
    let row = sections.get(p.sectionId)
    if (!row) {
      const { group, rank } = gradeOf(p.sectionName)
      row = { sectionId: p.sectionId, name: p.sectionName, group, rank, seen: sections.size, first: false, cells: new Map() }
      sections.set(p.sectionId, row)
    }
    row.cells.set(p.classPeriodId, { period: p, mark: markOf(p, phase.get(p.classPeriodId)!), hit: !!find && wordsOf(p).includes(find) })
  }
  const rows = [...sections.values()].sort((a, b) => a.rank - b.rank || a.seen - b.seen)
  rows.forEach((r, i) => {
    r.first = i > 0 && rows[i - 1]!.group !== r.group
  })
  return rows
}

export interface DayTally {
  total: Record<DayMark, number>
  /** Per column id. */
  per: Map<string, Record<DayMark, number> & { n: number }>
  hits: number
  hitsNow: number
}

export function tallyOf(rows: readonly DayRow[], columns: readonly DayColumn[]): DayTally {
  const empty = () => ({ noTeacher: 0, notMarked: 0, cover: 0 })
  const total = empty()
  const per = new Map(columns.map((c) => [c.id, { ...empty(), n: 0 }]))
  let hits = 0
  let hitsNow = 0
  const now = new Set(columns.filter((c) => c.phase === 'now').map((c) => c.id))
  for (const r of rows) {
    for (const [id, cell] of r.cells) {
      const slot = per.get(id)!
      slot.n += 1
      if (cell.mark) {
        total[cell.mark] += 1
        slot[cell.mark] += 1
      }
      if (cell.hit) {
        hits += 1
        if (now.has(id)) hitsNow += 1
      }
    }
  }
  return { total, per, hits, hitsNow }
}
