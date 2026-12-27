/**
 * The school's day on the bell (CL-9): what happens in each period, its lessons
 * as one line and its events as marks, and beside it what needs someone now. A
 * lesson that runs as planned is only counted.
 */
import type { CalendarItem, StatusTone } from './feed'
import type { KindRegistry } from './kinds'
import { dayRows } from './schedule'
import type { BellPeriod } from './week-layout'

/** What makes a lesson not as planned, in the order a day names them. */
export const LESSON_MARKS = ['noTeacher', 'notMarked', 'covered', 'away'] as const
export type LessonMarkType = (typeof LESSON_MARKS)[number]

export interface LessonMark {
  type: LessonMarkType
  /** "Grade 6 A", "Kindergarten". */
  className: string
  /** The bell period's id. */
  period: string
  subject?: string
  /** Why there is no teacher ("Paige Lawson isn’t in yet"), or who covers ("Walter Lawson"). */
  who?: string
  /** Where an away class is: "in the library". */
  place?: string
}

export interface MarkCount {
  type: LessonMarkType
  words: string
}

export interface BellRow {
  id: string
  kind: 'before' | 'period' | 'break' | 'after'
  /** "Period 3", "Lunch"; absent before and after school. */
  name?: string
  start: number
  state: 'past' | 'now' | 'next'
  /** "25 of 26 classes have their teacher". */
  lessons?: string
  marks: MarkCount[]
  items: CalendarItem[]
  /** A break with nothing on: how long it is. */
  quiet?: string
}

export interface DayNeed {
  id: string
  /** What to show beside the time: a lesson's mark, or an item's kind. */
  mark?: LessonMarkType
  item?: CalendarItem
  start: number
  under: string
  title: string
  detail?: string
  tone?: StatusTone
  /** The classes it is about, for the button's own words. */
  classes: string[]
}

export interface DayNote {
  id: string
  mark: LessonMarkType
  words: string
}

export interface SchoolDay {
  allDay: CalendarItem[]
  rows: BellRow[]
  needs: DayNeed[]
  /** Already looked after: said, with nothing to do. */
  notes: DayNote[]
}

export interface SchoolDayWords {
  classes: (count: number) => string
  taught: (count: number) => string
  /** The period that is on. */
  teaching: (withTeacher: number, count: number) => string
  mark: (type: LessonMarkType, count: number, place?: string) => string
  /** "Grades 7 A and 9 B": the classes a line is about. */
  names: (classNames: readonly string[]) => string
  noTeacher: (names: string, count: number) => string
  notMarked: (names: string) => string
  notTaken: (count: number) => string
  coveredBy: (lesson: string, who: string, period: string) => string
  covered: (names: string, period: string) => string
  away: (names: string, place: string, period: string) => string
  minutes: (count: number) => string
  beforeSchool: string
  afterSchool: string
}

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`
const listed = (names: readonly string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)
const GRADE = 'Grade '
const NAMED = 3

export const SCHOOL_DAY_WORDS: SchoolDayWords = {
  classes: (n) => count(n, 'class', 'classes'),
  taught: (n) => `${count(n, 'class', 'classes')} taught`,
  teaching: (withTeacher, n) => `${withTeacher.toLocaleString('en-US')} of ${count(n, 'class', 'classes')} have their teacher`,
  mark: (type, n, place) => `${n.toLocaleString('en-US')} ${{ noTeacher: 'no teacher', notMarked: 'not marked', covered: 'covered', away: place ?? 'elsewhere' }[type]}`,
  names: (names) => {
    if (names.length > NAMED) return count(names.length, 'class', 'classes')
    if (names.length > 1 && names.every((name) => name.startsWith(GRADE))) return `Grades ${listed(names.map((name) => name.slice(GRADE.length)))}`
    return listed(names)
  },
  noTeacher: (names, n) => `${names} ${n === 1 ? 'has' : 'have'} no teacher`,
  notMarked: (names) => `${names} not marked`,
  notTaken: (n) => (n === 1 ? 'Attendance wasn’t taken' : `Attendance wasn’t taken in ${count(n, 'class', 'classes')}`),
  coveredBy: (lesson, who, period) => `${lesson} is covered by ${who} in ${period}`,
  covered: (names, period) => `${names} covered, ${period}`,
  away: (names, place, period) => `${names} ${place}, ${period}`,
  minutes: (n) => count(n, 'minute'),
  beforeSchool: 'Before school',
  afterSchool: 'After school',
}

export interface SchoolDayInput {
  /** ISO day. */
  date: string
  bell: readonly BellPeriod[]
  /** How many classes have a lesson in each period, by the period's id. */
  classes: Readonly<Record<string, number>>
  marks: readonly LessonMark[]
  items: readonly CalendarItem[]
  kinds: KindRegistry
  /** Who is away couldn't be read, so no line says who has their teacher. */
  coverUnknown?: boolean
  /** Minutes from midnight at the school. A day that is over is Infinity, one still to come -Infinity. */
  now: number
  words?: SchoolDayWords
}

export function schoolDay({ date, bell, classes, marks, items, kinds, coverUnknown = false, now, words = SCHOOL_DAY_WORDS }: SchoolDayInput): SchoolDay {
  const periods = [...bell].sort((a, b) => a.start - b.start)
  const today = dayRows(items, date, kinds)
  const timed = today.filter((item) => item.startMinute !== undefined)
  return {
    allDay: allDayOf(today, kinds),
    rows: bellRows(periods, timed, { classes, marks, coverUnknown, now, words }),
    ...attention(periods, timed, marks, words),
  }
}

/** What the school does all day, then who is away, the longest first. */
function allDayOf(today: readonly CalendarItem[], kinds: KindRegistry): CalendarItem[] {
  const away = (item: CalendarItem) => kinds.layerOf(item.kind) === 'leave'
  const last = (item: CalendarItem) => item.end ?? item.start
  const all = today.filter((item) => item.startMinute === undefined)
  return [...all.filter((item) => !away(item)), ...all.filter(away).sort((a, b) => last(b).localeCompare(last(a)))]
}

function bellRows(periods: readonly BellPeriod[], timed: readonly CalendarItem[], { classes, marks, coverUnknown, now, words }: Pick<SchoolDayInput, 'classes' | 'marks' | 'coverUnknown' | 'now'> & { words: SchoolDayWords }): BellRow[] {
  const first = periods[0]
  const last = periods[periods.length - 1]
  if (!first || !last) return []
  const between = (from: number, to: number) => timed.filter((item) => item.startMinute! >= from && item.startMinute! < to)
  const stateOf = (start: number, end: number): BellRow['state'] => (end <= now ? 'past' : start <= now ? 'now' : 'next')
  const rows = periods.map((period, i): BellRow => {
    // A gap between two periods belongs to the one before it.
    const here = between(period.start, periods[i + 1]?.start ?? period.end)
    const row = { id: period.id, name: period.name, start: period.start, state: stateOf(period.start, period.end), items: here } as const
    if (period.isBreak) return { ...row, kind: 'break', marks: [], ...(here.length === 0 && { quiet: words.minutes(period.end - period.start) }) }
    const n = classes[period.id] ?? 0
    const found = marks.filter((mark) => mark.period === period.id)
    const without = found.filter((mark) => mark.type === 'noTeacher').length
    const lessons = row.state === 'past' ? words.taught(n) : row.state === 'now' && !coverUnknown ? words.teaching(n - without, n) : words.classes(n)
    return { ...row, kind: 'period', lessons, marks: groupsOf(found).map((group) => ({ type: group.type, words: words.mark(group.type, group.marks.length, group.place) })) }
  })
  const before = between(-Infinity, first.start)
  const after = between(last.end, Infinity)
  return [
    ...(before.length > 0 ? [{ id: 'before', kind: 'before' as const, start: before[0]!.startMinute!, state: stateOf(-Infinity, first.start), marks: [], items: before }] : []),
    ...rows,
    ...(after.length > 0 ? [{ id: 'after', kind: 'after' as const, start: last.end, state: stateOf(last.end, Infinity), marks: [], items: after }] : []),
  ]
}

interface MarkGroup {
  type: LessonMarkType
  period: string
  place?: string
  marks: LessonMark[]
}

/** Lessons marked for the same reason in the same period, the most pressing first. */
function groupsOf(marks: readonly LessonMark[]): MarkGroup[] {
  const groups = new Map<string, MarkGroup>()
  for (const mark of marks) {
    const key = [mark.type, mark.period, mark.place].join('|')
    const group = groups.get(key) ?? { type: mark.type, period: mark.period, ...(mark.place && { place: mark.place }), marks: [] }
    group.marks.push(mark)
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => LESSON_MARKS.indexOf(a.type) - LESSON_MARKS.indexOf(b.type))
}

function attention(periods: readonly BellPeriod[], timed: readonly CalendarItem[], marks: readonly LessonMark[], words: SchoolDayWords): Pick<SchoolDay, 'needs' | 'notes'> {
  const place = new Map(periods.map((period, i) => [period.id, i]))
  const groups = groupsOf(marks.filter((mark) => place.has(mark.period))).sort((a, b) => LESSON_MARKS.indexOf(a.type) - LESSON_MARKS.indexOf(b.type) || place.get(a.period)! - place.get(b.period)!)
  const needs: DayNeed[] = []
  const notes: DayNote[] = []
  for (const group of groups) {
    const period = periods[place.get(group.period)!]!
    const id = `${group.type}-${period.id}`
    const classes = group.marks.map((mark) => mark.className)
    const names = words.names(classes)
    const only = group.marks.length === 1 ? group.marks[0] : undefined
    const need = { id, mark: group.type, start: period.start, under: period.name, classes }
    if (group.type === 'noTeacher') {
      const detail = only && [only.subject, only.who].filter(Boolean).join(' · ')
      needs.push({ ...need, title: words.noTeacher(names, classes.length), ...(detail && { detail }) })
    } else if (group.type === 'notMarked') {
      needs.push({ ...need, title: words.notMarked(names), detail: words.notTaken(classes.length) })
    } else if (group.type === 'covered') {
      notes.push({ id, mark: group.type, words: only?.who ? words.coveredBy([only.className, only.subject].filter(Boolean).join(' '), only.who, period.name) : words.covered(names, period.name) })
    } else {
      notes.push({ id: `${id}-${group.place ?? ''}`, mark: group.type, words: words.away(names, group.place ?? 'elsewhere', period.name) })
    }
  }
  for (const item of timed) {
    if (!item.status?.tone) continue
    const start = item.startMinute!
    const on = periods.filter((period) => period.start <= start).pop()
    const under = !on ? words.beforeSchool : on === periods[periods.length - 1] && start >= on.end ? words.afterSchool : on.name
    needs.push({ id: item.id, item, start, under, title: item.title, detail: [item.status.note, item.status.word].filter(Boolean).join(' '), tone: item.status.tone, classes: [] })
  }
  return { needs, notes }
}
