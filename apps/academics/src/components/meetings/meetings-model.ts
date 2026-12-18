/**
 * Pure shapes for the parent-teacher meeting screens: the board (each teacher
 * a column of times drawn to scale), the times a set of from/to/length opens,
 * and the afternoon's order for recording outcomes. Times are the server's
 * "HH:MM" on the school's clock.
 */
import { PTM_MAX_SLOTS_PER_CALL, type PtmResponseDto, type PtmSlotResponseDto } from '@aibrains/shared-types'

export type Slot = PtmSlotResponseDto
export type Day = PtmResponseDto

export const MANAGER_ROLES: ReadonlySet<string> = new Set(['TenantAdmin', 'Principal', 'VicePrincipal', 'Staff'])
export const LEADER_ROLES: ReadonlySet<string> = new Set(['TenantAdmin', 'Principal', 'VicePrincipal'])
export const MEETING_LENGTHS = [5, 10, 15, 20, 30] as const
export const MAX_SLOTS = PTM_MAX_SLOTS_PER_CALL
/** A space this long between two of a teacher's times is drawn as a break. */
const BREAK_MINUTES = 10

export function toMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm)
  return m ? Number(m[1]) * 60 + Number(m[2]) : Number.NaN
}

export function toHHMM(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** The starts the server opens for from/to/length: every whole meeting that ends by `to`. */
export function slotStarts(from: string, to: string, slotMinutes: number): number[] {
  const a = toMinutes(from)
  const b = toMinutes(to)
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a || slotMinutes < 5 || slotMinutes > 60) return []
  const out: number[] = []
  for (let m = a; m + slotMinutes <= b; m += slotMinutes) out.push(m)
  return out
}

export interface PlanCheck {
  starts: number[]
  /** Why it can't be opened as it stands, or null. */
  problem: 'order' | 'short' | 'too-many' | 'overlap' | null
}

/** Checks a from/to/length before it is sent, against the teacher's times already open. */
export function checkPlan(from: string, to: string, slotMinutes: number, existing: readonly Slot[]): PlanCheck {
  const a = toMinutes(from)
  const b = toMinutes(to)
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return { starts: [], problem: 'order' }
  const starts = slotStarts(from, to, slotMinutes)
  if (starts.length === 0) return { starts, problem: 'short' }
  if (starts.length > MAX_SLOTS) return { starts, problem: 'too-many' }
  const taken = existing.map((s) => [toMinutes(s.startTime), toMinutes(s.endTime)] as const)
  const clash = starts.some((s) => taken.some(([x, y]) => s < y && s + slotMinutes > x))
  return { starts, problem: clash ? 'overlap' : null }
}

export interface Column {
  teacherUserId: string
  location: string | null
  slots: Slot[]
  booked: number
  attended: number
  noShow: number
}

/** One column per teacher, in the order their first time starts; each column's times in order. */
export function columnsOf(slots: readonly Slot[]): Column[] {
  const by = new Map<string, Slot[]>()
  for (const s of slots) {
    const list = by.get(s.teacherUserId) ?? []
    list.push(s)
    by.set(s.teacherUserId, list)
  }
  const cols = [...by.entries()].map(([teacherUserId, list]) => {
    const sorted = [...list].sort((x, y) => toMinutes(x.startTime) - toMinutes(y.startTime))
    return {
      teacherUserId,
      location: mostCommon(sorted.map((s) => s.location).filter((l): l is string => !!l)),
      slots: sorted,
      booked: sorted.filter((s) => s.booked).length,
      attended: sorted.filter((s) => s.outcome === 'attended').length,
      noShow: sorted.filter((s) => s.outcome === 'no_show').length,
    }
  })
  return cols.sort((x, y) => toMinutes(x.slots[0].startTime) - toMinutes(y.slots[0].startTime) || x.teacherUserId.localeCompare(y.teacherUserId))
}

function mostCommon(values: readonly string[]): string | null {
  const n = new Map<string, number>()
  let best: string | null = null
  for (const v of values) {
    n.set(v, (n.get(v) ?? 0) + 1)
    if (best === null || (n.get(v) ?? 0) > (n.get(best) ?? 0)) best = v
  }
  return best
}

/** The clock the board is drawn against: whole half hours around every time. */
export function boardSpan(slots: readonly Pick<Slot, 'startTime' | 'endTime'>[], extra: readonly number[] = []): { from: number; to: number } {
  const starts = [...slots.map((s) => toMinutes(s.startTime)), ...extra]
  const ends = [...slots.map((s) => toMinutes(s.endTime)), ...extra]
  if (starts.length === 0) return { from: 13 * 60, to: 16 * 60 }
  return { from: Math.floor(Math.min(...starts) / 30) * 30, to: Math.ceil(Math.max(...ends) / 30) * 30 }
}

/** Breaks between a teacher's times: a space of BREAK_MINUTES or more. */
export function breaksOf(slots: readonly Slot[]): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = []
  for (let i = 1; i < slots.length; i++) {
    const end = toMinutes(slots[i - 1].endTime)
    const start = toMinutes(slots[i].startTime)
    if (start - end >= BREAK_MINUTES) out.push({ from: end, to: start })
  }
  return out
}

export interface Totals {
  times: number
  booked: number
  attended: number
  noShow: number
  rooms: number
}

export function totalsOf(cols: readonly Column[]): Totals {
  return cols.reduce<Totals>(
    (t, c) => ({ times: t.times + c.slots.length, booked: t.booked + c.booked, attended: t.attended + c.attended, noShow: t.noShow + c.noShow, rooms: t.rooms + 1 }),
    { times: 0, booked: 0, attended: 0, noShow: 0, rooms: 0 },
  )
}

export type Stage = 0 | 1 | 2

export function stageOf(day: Pick<Day, 'status'>): Stage {
  return day.status === 'draft' ? 0 : day.status === 'open' ? 1 : 2
}

/**
 * The day a meetings page opens on: today's or the next one (open first, then
 * draft), else the latest that has passed.
 */
export function pickDay(days: readonly Day[], today: string): Day | null {
  const live = days.filter((d) => d.date >= today).sort((a, b) => a.date.localeCompare(b.date) || rank(a) - rank(b))
  if (live.length) return live[0]
  const past = [...days].sort((a, b) => b.date.localeCompare(a.date))
  return past[0] ?? null
}

function rank(d: Day): number {
  return d.status === 'open' ? 0 : d.status === 'draft' ? 1 : 2
}

/** The booked times of one teacher's afternoon in order, and which one is on now. */
export function afternoonOf(slots: readonly Slot[], nowMinutes: number | null): { rows: Slot[]; current: number } {
  const rows = slots.filter((s) => s.booked).sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime))
  if (nowMinutes == null) return { rows, current: rows.findIndex((s) => !s.outcome) }
  const firstOpen = rows.findIndex((s) => !s.outcome && toMinutes(s.endTime) > nowMinutes)
  const anyOpen = rows.findIndex((s) => !s.outcome)
  return { rows, current: firstOpen >= 0 ? firstOpen : anyOpen }
}

/** Where the now line sits: the index of the first row that starts after now (rows.length when all have). */
export function nowLineAt(rows: readonly Slot[], nowMinutes: number | null): number | null {
  if (nowMinutes == null || rows.length === 0) return null
  const first = toMinutes(rows[0].startTime)
  const last = toMinutes(rows[rows.length - 1].endTime)
  if (nowMinutes < first || nowMinutes > last) return null
  const i = rows.findIndex((s) => toMinutes(s.startTime) > nowMinutes)
  return i < 0 ? rows.length : i
}
