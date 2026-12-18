/**
 * The week runs on the bell, not the clock (FS-20): the left edge is the
 * timetable's periods, every period the same height, the break thin, with a
 * short band before the first period and a longer one after the last. A time
 * maps to a place inside its band, so the now line sits at the right spot of
 * the current period.
 */
import { minutesOf } from '@edforge/date-utils'

export interface BellPeriod {
  periodId: string
  classPeriodName: string
  startTime: string
  endTime: string
  periodType: string
  periodSet?: string
  sortOrder?: number
}

const PERIOD_HEIGHT = 60
const BREAK_HEIGHT = 30
const BEFORE_HEIGHT = 44
const AFTER_HEIGHT = 76
const BEFORE_MINUTES = 60
const AFTER_MINUTES = 90
const BREAKS = new Set(['lunch', 'recess', 'passing'])

export interface Band {
  key: string
  kind: 'before' | 'period' | 'break' | 'after'
  start: number
  end: number
  top: number
  height: number
  /** 1-based among the periods; periods only. */
  number?: number
  periodId?: string
  name?: string
  periodType?: string
  startTime?: string
  /** A school with no bell: the band is read by its clock time, with no period name. */
  unnamed?: boolean
}

/**
 * The period set that makes the school's day: the one with the most periods
 * (a Friday or exam set is shorter), the lower set first on a tie.
 */
export function chooseBell(periods: readonly BellPeriod[]): BellPeriod[] {
  const sets = new Map<string, BellPeriod[]>()
  for (const p of periods) {
    if (Number.isNaN(minutesOf(p.startTime)) || Number.isNaN(minutesOf(p.endTime))) continue
    const list = sets.get(p.periodSet ?? '') ?? []
    list.push(p)
    sets.set(p.periodSet ?? '', list)
  }
  let best: BellPeriod[] = []
  for (const list of sets.values()) if (list.length > best.length) best = list
  return [...best].sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime) || (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
}

const slot = (n: number, startTime: string, endTime: string, periodType = 'class'): BellPeriod => ({ periodId: `open-${n}`, classPeriodName: '', startTime, endTime, periodType })

/*
 * There is no approved screen for a school with no bell. The grid keeps the
 * approved geometry (design cal.js BANDS: before school from 8:30, 45-minute
 * bands with a short break to 4:00, after school to 5:30) and names its bands
 * by their clock time only, so the days, the now line and the tiles work.
 */
const NO_BELL: readonly BellPeriod[] = [
  slot(1, '09:30', '10:15'),
  slot(2, '10:15', '11:00'),
  slot(3, '11:00', '11:45'),
  slot(4, '11:45', '12:15', 'lunch'),
  slot(5, '12:15', '13:00'),
  slot(6, '13:00', '13:45'),
  slot(7, '13:45', '14:30'),
  slot(8, '14:30', '15:15'),
  slot(9, '15:15', '16:00'),
]

export function bandsOf(bell: readonly BellPeriod[]): Band[] {
  if (bell.length === 0) return bandsOf(NO_BELL).map((b) => ({ ...b, unnamed: true }))
  const bands: Band[] = []
  let top = 0
  const push = (band: Omit<Band, 'top'>) => {
    bands.push({ ...band, top })
    top += band.height
  }
  const first = minutesOf(bell[0]!.startTime)
  push({ key: 'before', kind: 'before', start: first - BEFORE_MINUTES, end: first, height: BEFORE_HEIGHT })
  let number = 0
  for (const p of bell) {
    const isBreak = BREAKS.has(p.periodType)
    if (!isBreak) number += 1
    push({
      key: p.periodId,
      kind: isBreak ? 'break' : 'period',
      start: minutesOf(p.startTime),
      end: minutesOf(p.endTime),
      height: isBreak ? BREAK_HEIGHT : PERIOD_HEIGHT,
      ...(!isBreak && { number }),
      periodId: p.periodId,
      name: p.classPeriodName,
      periodType: p.periodType,
      startTime: p.startTime,
    })
  }
  const last = minutesOf(bell[bell.length - 1]!.endTime)
  push({ key: 'after', kind: 'after', start: last, end: last + AFTER_MINUTES, height: AFTER_HEIGHT })
  return bands
}

export const heightOf = (bands: readonly Band[]) => bands.reduce((sum, b) => sum + b.height, 0)

/** The place of a minute of the day, in pixels from the grid's top, level within its band. */
export function yOf(minute: number, bands: readonly Band[]): number {
  for (let i = 0; i < bands.length; i++) {
    const b = bands[i]!
    if (minute <= b.end || i === bands.length - 1) return b.top + Math.max(0, Math.min(1, (minute - b.start) / (b.end - b.start))) * b.height
  }
  return 0
}

interface Placed<T> {
  item: T
  start: number
  end: number
  /** Position among items that start together, 0 or 1. */
  slot: 0 | 1
  /** Items that share the slot's start: 1 or 2. */
  across: 1 | 2
  /** Steps in from the left for a later item that overlaps an earlier one. */
  depth: number
}

export interface Cascade<T> {
  placed: Placed<T>[]
  /** Items that start with a pair already side by side: "+N" at the foot of the second. */
  hidden: { host: Placed<T>; items: T[] }[]
}

const SIDE_BY_SIDE_MINUTES = 30
const STEP_PX = 14
const MAX_DEPTH = 3

/**
 * Items that start within 30 minutes of one another sit two side by side, then
 * "+N" at the foot of the second; a later one that overlaps steps in 14px (CL-3).
 */
export function cascade<T>(list: readonly { item: T; start: number; end: number }[]): Cascade<T> {
  const sorted = [...list].sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start))
  const placed: Placed<T>[] = []
  const groups = new Map<Placed<T>, Placed<T>[]>()
  const hiddenBy = new Map<Placed<T>, T[]>()
  for (const entry of sorted) {
    const active = placed.filter((o) => o.start < entry.end && entry.start < o.end)
    const partner = active.find((o) => entry.start - o.start < SIDE_BY_SIDE_MINUTES)
    if (partner) {
      const lead = [...groups.entries()].find(([, members]) => members.includes(partner))?.[0] ?? partner
      const members = groups.get(lead) ?? [lead]
      if (members.length >= 2) {
        hiddenBy.set(members[members.length - 1]!, [...(hiddenBy.get(members[members.length - 1]!) ?? []), entry.item])
        continue
      }
      const next: Placed<T> = { ...entry, slot: 1, across: 2, depth: lead.depth }
      lead.across = 2
      members.push(next)
      groups.set(lead, members)
      placed.push(next)
      continue
    }
    const depth = active.length > 0 ? Math.min(Math.max(...active.map((o) => o.depth)) + 1, MAX_DEPTH) : 0
    const lead: Placed<T> = { ...entry, slot: 0, across: 1, depth }
    groups.set(lead, [lead])
    placed.push(lead)
  }
  return { placed, hidden: [...hiddenBy.entries()].map(([host, items]) => ({ host, items })) }
}

export interface DayEntry<T> {
  item: T
  start: number
  end: number
}

export interface DayBox<T> {
  key: string
  kind: 'item' | 'own' | 'more'
  item?: T
  /** The items "+N" stands for. */
  more?: T[]
  top: number
  height: number
  /** CSS left and width. */
  left: string
  width: string
  z: number
  /** The item's own room: the tile fits its words in this much. */
  room: number
}

const GAP = 3
const MIN_HEIGHT = 26
const OWN_WIDTH = 60
const overlaps = (a: DayEntry<unknown>, b: DayEntry<unknown>) => a.start < b.end - 1 && b.start < a.end - 1

/**
 * One day's boxes. Items cascade (two side by side, then "+N", later ones
 * stepped in). With a teacher's own periods the periods keep a 60px column and
 * school items beside them take the rest, one at a time with "+N" for the next,
 * so nothing is drawn narrower than a readable tile.
 */
export function layoutDay<T>(input: { items: readonly DayEntry<T>[]; own?: readonly DayEntry<T>[]; bands: readonly Band[] }): DayBox<T>[] {
  const { bands } = input
  const own = input.own ?? []
  const boxes: DayBox<T>[] = []
  const heightFor = (e: DayEntry<unknown>) => Math.max(yOf(e.end, bands) - yOf(e.start, bands) - 2, MIN_HEIGHT)

  own.forEach((e, i) => {
    const beside = input.items.some((item) => overlaps(item, e))
    const height = Math.max(yOf(e.end, bands) - yOf(e.start, bands) - 2, MIN_HEIGHT)
    boxes.push({
      key: `own:${i}`,
      kind: 'own',
      item: e.item,
      top: yOf(e.start, bands) + 1,
      height,
      left: `${GAP}px`,
      width: beside ? `${OWN_WIDTH}px` : `calc(100% - ${GAP * 2}px)`,
      z: 1,
      room: height,
    })
  })

  if (own.length > 0) {
    const hosts: { entry: DayEntry<T>; more: T[] }[] = []
    for (const entry of [...input.items].sort((a, b) => a.start - b.start)) {
      const host = hosts.find((h) => overlaps(h.entry, entry))
      if (host) host.more.push(entry.item)
      else hosts.push({ entry, more: [] })
    }
    for (const { entry, more } of hosts) {
      const height = heightFor(entry)
      const beside = own.some((o) => overlaps(o, entry))
      const top = yOf(entry.start, bands) + 1
      boxes.push({
        key: `item:${boxes.length}`,
        kind: 'item',
        item: entry.item,
        top,
        height,
        left: beside ? `${OWN_WIDTH + GAP * 2}px` : `${GAP}px`,
        width: beside ? `calc(100% - ${OWN_WIDTH + GAP * 3}px)` : `calc(100% - ${GAP * 2}px)`,
        z: 2,
        room: more.length > 0 ? height - 28 : height,
      })
      if (more.length > 0) {
        boxes.push({ key: `more:${boxes.length}`, kind: 'more', more, top: top + height - 27, height: 22, left: 'auto', width: 'auto', z: 6, room: 22 })
      }
    }
    return boxes
  }

  const { placed, hidden } = cascade(input.items)
  for (const p of placed) {
    const height = heightFor(p)
    const top = yOf(p.start, bands) + 1
    const step = p.depth * STEP_PX
    const share = 100 / p.across
    const foot = hidden.some((h) => h.host === p)
    const covered = placed.reduce(
      (room, o) => (o !== p && o.depth > p.depth && o.start > p.start && o.start < p.end ? Math.min(room, yOf(o.start, bands) - yOf(p.start, bands) - 1) : room),
      height,
    )
    boxes.push({
      key: `item:${boxes.length}`,
      kind: 'item',
      item: p.item,
      top,
      height,
      left: `calc(${p.slot * share}% + ${step - (p.slot * step) / p.across + GAP}px)`,
      width: `calc(${share}% - ${step / p.across + GAP * 2}px)`,
      z: 1 + p.depth,
      room: foot ? Math.min(covered, height - 28) : covered,
    })
  }
  for (const h of hidden) {
    const height = heightFor(h.host)
    boxes.push({ key: `more:${boxes.length}`, kind: 'more', more: h.items, top: yOf(h.host.start, bands) + height - 25, height: 22, left: 'auto', width: 'auto', z: 6, room: 22 })
  }
  return boxes
}
