/**
 * The week runs on the bell, not the clock (CL-3): the left edge is the
 * timetable's periods, every period the same height and the break thin, with a
 * short band before the first period and a longer one after the last. A time
 * maps to a place inside its band, so the now line sits at the right spot of
 * the current period.
 */

export interface BellPeriod {
  id: string
  /** As the school's timetable words it: "Period 1", "Lunch". */
  name: string
  /** Minutes from midnight. */
  start: number
  end: number
  /** Lunch, recess: drawn thin. */
  isBreak?: boolean
}

export interface Band {
  key: string
  kind: 'before' | 'period' | 'break' | 'after'
  start: number
  end: number
  top: number
  height: number
  /** The timetable's own name; absent before and after school. */
  name?: string
}

const PERIOD_HEIGHT = 60
const BREAK_HEIGHT = 30
const BEFORE = { minutes: 60, height: 44 }
const AFTER = { minutes: 90, height: 76 }

/** Empty when the school has no bell: the design has no week for that, so the caller must not draw one. */
export function bandsOf(bell: readonly BellPeriod[]): Band[] {
  const periods = [...bell].sort((a, b) => a.start - b.start)
  const first = periods[0]
  const last = periods[periods.length - 1]
  if (!first || !last) return []
  const bands: Band[] = []
  let top = 0
  const push = (band: Omit<Band, 'top'>) => {
    bands.push({ ...band, top })
    top += band.height
  }
  push({ key: 'before', kind: 'before', start: first.start - BEFORE.minutes, end: first.start, height: BEFORE.height })
  for (const p of periods) {
    if (p.isBreak) push({ key: p.id, kind: 'break', name: p.name, start: p.start, end: p.end, height: BREAK_HEIGHT })
    else push({ key: p.id, kind: 'period', name: p.name, start: p.start, end: p.end, height: PERIOD_HEIGHT })
  }
  push({ key: 'after', kind: 'after', start: last.end, end: last.end + AFTER.minutes, height: AFTER.height })
  return bands
}

export const gridHeight = (bands: readonly Band[]) => bands.reduce((sum, b) => sum + b.height, 0)

/** The place of a minute of the day in pixels from the grid's top; a minute off the grid sits at its nearest edge. */
export function yOf(minute: number, bands: readonly Band[]): number {
  const band = bands.find((b) => minute <= b.end) ?? bands[bands.length - 1]
  if (!band) return 0
  const share = (minute - band.start) / (band.end - band.start)
  return band.top + Math.max(0, Math.min(1, share)) * band.height
}

export interface DayEntry<T> {
  item: T
  /** Minutes from midnight. */
  start: number
  end: number
}

export interface DayBox<T> {
  kind: 'item' | 'own' | 'more'
  /** The item drawn; for "+N", the item it sits on. */
  item: T
  /** The items "+N" stands for. */
  more?: T[]
  top: number
  height: number
  /** CSS lengths. */
  left: string
  width: string
  z: number
  /** The height the box's words may use: less than `height` when a later box or a "+N" covers its foot. */
  room: number
  /** Drawn beside one of the viewer's own periods. */
  beside?: boolean
  /** How many share the width. */
  across: number
  /** Stepped in over an item still running. */
  stacked?: boolean
}

interface Group<T> {
  depth: number
  members: DayEntry<T>[]
  hidden: DayEntry<T>[]
}

interface Placed<T> {
  entry: DayEntry<T>
  group: Group<T>
}

const SIDE_BY_SIDE_MINUTES = 30
const STEP = 14
const MAX_DEPTH = 3
const INSET = 3
const MIN_HEIGHT = 26
const MORE_HEIGHT = 24
const MORE_ROOM = 28
const OWN_WIDTH = 60

const overlaps = (a: DayEntry<unknown>, b: DayEntry<unknown>) => a.start < b.end && b.start < a.end

/**
 * Items that start within 30 minutes of one another sit two side by side; when
 * more start together "+N" stands for the rest. A later one that overlaps steps
 * in and sits on top.
 */
function cascade<T>(entries: readonly DayEntry<T>[]): Placed<T>[] {
  const placed: Placed<T>[] = []
  const sorted = [...entries].sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start))
  for (const entry of sorted) {
    const active = placed.filter((p) => overlaps(p.entry, entry))
    const partner = active.find((p) => entry.start - p.entry.start < SIDE_BY_SIDE_MINUTES)
    if (partner) {
      if (partner.group.members.length >= 2) {
        partner.group.hidden.push(entry)
        continue
      }
      partner.group.members.push(entry)
      placed.push({ entry, group: partner.group })
    } else {
      const depth = active.length > 0 ? Math.min(Math.max(...active.map((p) => p.group.depth)) + 1, MAX_DEPTH) : 0
      placed.push({ entry, group: { depth, members: [entry], hidden: [] } })
    }
  }
  return placed
}

/**
 * One day's boxes. With the viewer's own periods, a period beside a school item
 * keeps a 60px column and the item takes the rest, one at a time: the next that
 * overlaps it folds into its "+N", so nothing is drawn too narrow to read.
 */
export function layoutDay<T>(input: { items: readonly DayEntry<T>[]; own?: readonly DayEntry<T>[]; bands: readonly Band[] }): DayBox<T>[] {
  const { bands, own = [] } = input
  if (bands.length === 0) return []
  const topOf = (e: DayEntry<T>) => yOf(e.start, bands) + 1
  const span = (e: DayEntry<T>) => yOf(e.end, bands) - yOf(e.start, bands) - 2
  const heightOf = (e: DayEntry<T>) => Math.max(span(e), MIN_HEIGHT)
  const boxes: DayBox<T>[] = []

  for (const e of own) {
    const shared = input.items.some((item) => overlaps(item, e))
    const height = span(e)
    boxes.push({ kind: 'own', item: e.item, top: topOf(e), height, left: `${INSET}px`, width: shared ? `${OWN_WIDTH}px` : `calc(100% - ${INSET * 2}px)`, z: 1, room: height, across: 1 })
  }

  const placed = cascade(input.items)
  const hosts: { entry: DayEntry<T>; more: DayEntry<T>[] }[] = []
  const folded = new Set<DayEntry<T>>()
  for (const { entry } of placed) {
    if (!own.some((o) => overlaps(o, entry))) continue
    const host = hosts.find((h) => overlaps(h.entry, entry))
    if (host) {
      host.more.push(entry)
      folded.add(entry)
    } else hosts.push({ entry, more: [] })
  }

  const more: DayBox<T>[] = []
  const addMore = (on: DayEntry<T>, hidden: readonly DayEntry<T>[], up: number) =>
    more.push({ kind: 'more', item: on.item, more: hidden.map((h) => h.item), top: yOf(on.start, bands) + heightOf(on) - up, height: MORE_HEIGHT, left: 'auto', width: 'auto', z: MAX_DEPTH + 2, room: MORE_HEIGHT, across: 1 })

  for (const { entry, group } of placed) {
    if (folded.has(entry)) continue
    const height = heightOf(entry)
    const host = hosts.find((h) => h.entry === entry)
    let room = height
    for (const other of placed) {
      if (folded.has(other.entry) || other.group.depth <= group.depth) continue
      if (other.entry.start > entry.start && other.entry.start < entry.end) room = Math.min(room, yOf(other.entry.start, bands) - yOf(entry.start, bands) - 1)
    }
    const slot = group.members.indexOf(entry)
    const last = slot === group.members.length - 1
    if ((last && group.hidden.length > 0) || (host && host.more.length > 0)) room = Math.min(room, height - MORE_ROOM)
    if (last && group.hidden.length > 0) addMore(entry, group.hidden, 25)
    if (host && host.more.length > 0) addMore(entry, host.more, 27)
    const across = group.members.length
    const step = group.depth * STEP
    boxes.push({
      kind: 'item',
      item: entry.item,
      top: topOf(entry),
      height,
      left: host ? `${OWN_WIDTH + INSET * 2}px` : `calc(${(slot * 100) / across}% + ${step - (slot * step) / across + INSET}px)`,
      width: host ? `calc(100% - ${OWN_WIDTH + INSET * 3}px)` : `calc(${100 / across}% - ${step / across + INSET * 2}px)`,
      z: 1 + group.depth,
      room,
      across: host ? 1 : across,
      ...(host ? { beside: true } : group.depth > 0 && { stacked: true }),
    })
  }
  return [...boxes, ...more]
}

export interface DayRun<T> {
  item: T
  /** Column of the first day, 0 to days - 1. */
  from: number
  to: number
  lane: number
}

/** All-day items as one bar per run across the days it covers, stacked in as few lanes as they need (longest first). */
export function layoutRuns<T>(runs: readonly { item: T; from: number; to: number }[]): DayRun<T>[] {
  const ends: number[] = []
  return [...runs]
    .sort((a, b) => a.from - b.from || b.to - b.from - (a.to - a.from))
    .map((run) => {
      const free = ends.findIndex((end) => end < run.from)
      const lane = free >= 0 ? free : ends.length
      ends[lane] = run.to
      return { ...run, lane }
    })
}
