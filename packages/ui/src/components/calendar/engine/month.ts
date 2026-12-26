/**
 * The month as cells (CL-4): exams as one rule under the days they run, leave as
 * one bar, a closed day named, and a short line for everything else.
 */
import type { CalendarItem, StatusTone } from './feed'
import type { KindRegistry, LayerId } from './kinds'
import type { QuickLookFact, QuickLookModel } from './quick-look'
import { dayRows } from './schedule'
import { closureOn, isExam, isWeekend, type SchoolDates } from './school-dates'
import { keepTogether } from './words'

export interface MonthDate {
  date: string
  /** "10", as the school's calendar counts the day. */
  number: string
  /** Belongs to the month before or after. */
  outside?: boolean
}

export interface MonthBar {
  id: string
  type: 'exam' | 'leave'
  title: string
  status?: string
  /** The bar's ends in this week. */
  first: boolean
  last: boolean
}

export interface MonthLine {
  id: string
  kind: string
  title: string
  tone?: StatusTone
  /** The layer this viewer came for: it leads the cell. */
  lead: boolean
  fromOrganization?: boolean
}

export interface MonthDay extends MonthDate {
  weekend: boolean
  today: boolean
  exam: boolean
  /** The exam run's name on a day it runs ("Winter term exams"). */
  exams?: string
  /** Why school is shut, when it is a school weekday. */
  closed?: { title: string; common: boolean }
  /** A lane with nothing on this day keeps its place, so a bar stays level across the week. */
  bars: (MonthBar | undefined)[]
  lines: MonthLine[]
  /** How many of `lines` the cell has no room for. */
  more: number
  /** What a list of the day reads: the lines, the leave and why it is shut, without the exam rule. */
  items: CalendarItem[]
}

export interface MonthOptions {
  /** `exams` holds only the runs this viewer is shown: pass none when their layer is off or Find misses them. */
  dates: SchoolDates
  kinds: KindRegistry
  today: string
  /** The viewer's own layer (an accountant's fees): its items come first and the exam rule steps back. */
  lead?: LayerId
}

const LINES = 3

/** `days` are whole weeks, from the day the school's week starts on. */
export function monthDays(days: readonly MonthDate[], items: readonly CalendarItem[], { dates, kinds, today, lead }: MonthOptions): MonthDay[] {
  // Whole days away are a bar; an hour away is a line like any other.
  const isLeave = (item: CalendarItem) => kinds.layerOf(item.kind) === 'leave' && item.startMinute === undefined
  const cells = days.map((day): MonthDay => {
    const exam = isExam(dates, day.date)
    const closed = closureOn(dates, day.date)
    // The exam rule says these; the closed day's name says why it is shut, so its cell needs no line for it.
    const ruled = (item: CalendarItem) => kinds.layerOf(item.kind) === 'exams' && (item.opens !== undefined || (exam && item.fold !== undefined))
    const named = (item: CalendarItem) => closed !== undefined && kinds.layerOf(item.kind) === 'holidays'
    const list = dayRows(
      items.filter((item) => !ruled(item)),
      day.date,
      kinds,
    )
    const rest = list.filter((item) => !isLeave(item) && !named(item)).map((item): MonthLine => ({
      id: item.id,
      kind: item.kind,
      title: item.short ?? item.title,
      lead: lead !== undefined && kinds.layerOf(item.kind) === lead,
      ...(item.status?.tone && { tone: item.status.tone }),
      ...(item.fromOrganization && { fromOrganization: true }),
    }))
    return {
      ...day,
      weekend: isWeekend(dates, day.date),
      today: day.date === today,
      exam,
      ...(exam && { exams: dates.exams.find((run) => run.start <= day.date && day.date <= (run.end ?? run.start))!.title }),
      ...(closed && { closed: { title: closed.title, common: closed.common ?? false } }),
      bars: [],
      lines: [...rest.filter((line) => line.lead), ...rest.filter((line) => !line.lead)],
      more: 0,
      items: list,
    }
  })
  const leave = items.filter(isLeave)
  for (let week = 0; week < cells.length; week += 7) layBars(cells.slice(week, week + 7), leave)
  for (const cell of cells) {
    if (cell.weekend) continue
    const room = Math.max(0, (cell.closed ? 1 : LINES) - cell.bars.length)
    if (cell.lines.length > room) cell.more = cell.lines.length - Math.max(0, room - 1)
  }
  return cells
}

/** Puts each run in the first lane that is free where it starts; exams go before leave. */
function layBars(week: MonthDay[], leave: readonly CalendarItem[]) {
  const runs: { from: number; to: number; bar: Omit<MonthBar, 'first' | 'last'> }[] = []
  week.forEach((day, from) => {
    if (!day.exam || week[from - 1]?.exam) return
    let to = from
    while (week[to + 1]?.exam) to++
    runs.push({ from, to, bar: { id: `exam-${day.date}`, type: 'exam', title: day.exams! } })
  })
  for (const item of leave) {
    const on = week.flatMap((day, i) => (!day.weekend && item.start <= day.date && day.date <= (item.end ?? item.start) ? [i] : []))
    if (on.length === 0) continue
    // A one-day leave has no room for its status word.
    const status = on.length > 1 ? item.status?.word : undefined
    runs.push({ from: on[0]!, to: on[on.length - 1]!, bar: { id: item.id, type: 'leave', title: item.short ?? item.title, ...(status && { status }) } })
  }
  runs.sort((a, b) => a.from - b.from || Number(b.bar.type === 'exam') - Number(a.bar.type === 'exam') || b.to - a.to)
  const ends: number[] = []
  for (const { from, to, bar } of runs) {
    let lane = ends.findIndex((end) => end < from)
    if (lane < 0) lane = ends.length
    ends[lane] = to
    for (let i = from; i <= to; i++) {
      const bars = week[i]!.bars
      while (bars.length <= lane) bars.push(undefined)
      bars[lane] = { ...bar, first: i === from, last: i === to }
    }
  }
}

export interface DayLookWords {
  count: (items: number) => string
  more: (items: number) => string
}

export const DAY_LOOK_WORDS: DayLookWords = {
  count: (items) => (items === 1 ? '1 item' : `${items} items`),
  more: (items) => `And ${items} more.`,
}

const DAY_FACTS = 5

/** A day's quick look: what kind of thing each item is, and its name. */
export function dayLookOf(day: Pick<MonthDay, 'date' | 'items'>, { kinds, title, period, words = DAY_LOOK_WORDS }: { kinds: KindRegistry; /** "Tuesday, February 16". */ title: string; /** "Winter term". */ period: string; words?: DayLookWords }): QuickLookModel {
  const facts = day.items.slice(0, DAY_FACTS).map((item): QuickLookFact => ({
    id: item.id,
    kind: item.kind,
    label: kinds.get(item.kind)?.word ?? '',
    value: keepTogether(item.title),
    ...(item.status?.tone && { tone: item.status.tone }),
  }))
  const more = day.items.length - facts.length
  return { id: day.date, kind: 'day', title, when: words.count(day.items.length), time: period, facts, ...(more > 0 && { say: words.more(more) }) }
}
