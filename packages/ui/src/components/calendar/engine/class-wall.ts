/**
 * Every class in every period (CL-4): a lesson that runs as planned leaves the
 * paper bare, so only what isn't, or what is being looked for, has ink.
 */
import { LESSON_MARKS, type LessonMarkType } from './school-day'
import type { BellPeriod } from './week-layout'

export interface WallClass {
  id: string
  /** "Grade 6 A", "Kindergarten". */
  name: string
  /** The class down the wall's edge: "6 A", "Grade 1", "K". */
  label: string
  /** The grade, or the grades the school keeps together; a line parts one group from the next. */
  group: string
}

export interface ClassLesson {
  /** The class's id. */
  class: string
  /** The bell period's id. */
  period: string
  subject: string
  /** Who takes it; the one covering, when it is covered. */
  teacher: string
  /** "Susanna": the name that fits a cell. */
  teacherShort?: string
  mark?: LessonMarkType
  /** Said in place of the teacher: "Paige Lawson isn’t in yet", "Library induction · Monica Jenkins". */
  note?: string
  /** Where an away class is: "in the library", and "Library" in a cell. */
  place?: string
  placeShort?: string
  /** Whose lesson is covered: "Ryan Doyle". */
  coveringFor?: string
}

export interface WallWords {
  /** Opens the line of what isn't as planned: "1 class has no teacher". */
  tally: (type: LessonMarkType, count: number, place?: string) => string
  /** Closes it; `others` when something isn't. */
  asPlanned: (others: boolean) => string
  /** "Science: 23 lessons today". */
  found: (find: string, count: number, today: boolean) => string
  /** "4 now, in Period 2". */
  foundNow: (count: number, period: string) => string
  /** In a cell: "No teacher", "Cover · Walter", "Library". */
  cell: (lesson: ClassLesson) => string
  /** The same, spoken: "no teacher yet". */
  said: (lesson: ClassLesson) => string
  /** "Science with Susanna Reid". */
  match: (lesson: ClassLesson) => string
  /** A class with nothing to say. */
  everyLesson: string
  /** Beside a period on a phone: "2 not marked". */
  count: (type: LessonMarkType, count: number, place?: string) => string
  /** A period with nothing to say. */
  quiet: (count: number, past: boolean) => string
  minutes: (count: number) => string
  /** Who takes a lesson that isn't as planned. */
  who: (lesson: ClassLesson) => string
  /** What isn't as planned about it: "Covering for Ryan Doyle". */
  what: (lesson: ClassLesson) => string
  /** The rest of an open period. */
  rest: (count: number, options: { others: boolean; past: boolean }) => string
}

const number = (n: number) => n.toLocaleString('en-US')
const count = (n: number, one: string, many: string) => `${number(n)} ${n === 1 ? one : many}`
const classes = (n: number) => count(n, 'class', 'classes')
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export const WALL_WORDS: WallWords = {
  tally: (type, n, place) => ({ noTeacher: `${classes(n)} ${n === 1 ? 'has' : 'have'} no teacher`, notMarked: `${number(n)} not marked`, covered: `${number(n)} covered`, away: `${number(n)} ${place ?? 'elsewhere'}` })[type],
  asPlanned: (others) => `Every ${others ? 'other ' : ''}lesson is as planned.`,
  found: (find, n, today) => `${capital(find)}: ${count(n, 'lesson', 'lessons')}${today ? ' today' : ''}`,
  foundNow: (n, period) => `${number(n)} now, in ${period}`,
  cell: ({ mark, teacherShort, placeShort }) => (mark === 'noTeacher' ? 'No teacher' : mark === 'notMarked' ? 'Not marked' : mark === 'away' ? (placeShort ?? 'Elsewhere') : teacherShort ? `Cover · ${teacherShort}` : 'Covered'),
  said: ({ mark, place }) => (mark === 'noTeacher' ? 'no teacher yet' : mark === 'notMarked' ? 'attendance not marked' : mark === 'away' ? (place ?? 'elsewhere') : 'covered'),
  match: ({ subject, teacher }) => `${subject} with ${teacher}`,
  everyLesson: 'every lesson as planned',
  count: (type, n, place) => ({ noTeacher: `${number(n)} no teacher`, notMarked: `${number(n)} not marked`, covered: `${number(n)} covered`, away: `${number(n)} ${place ?? 'elsewhere'}` })[type],
  quiet: (n, past) => `All ${number(n)} ${past ? 'taught and marked' : 'have their teacher'}`,
  minutes: (n) => count(n, 'minute', 'minutes'),
  who: ({ mark, note, teacher }) => note ?? (mark === 'covered' ? `${teacher}, covering` : teacher),
  what: ({ mark, place, coveringFor }) => (mark === 'noTeacher' ? 'No teacher yet' : mark === 'notMarked' ? 'Not marked' : mark === 'away' ? capital(place ?? 'elsewhere') : coveringFor ? `Covering for ${coveringFor}` : 'Covered'),
  rest: (n, { others, past }) => (!others ? classes(n) : `The other ${classes(n)} ${past ? (n === 1 ? 'was taught and marked' : 'were taught and marked') : n === 1 ? 'has its teacher' : 'have their teacher'}.`),
}

export interface WallCell {
  /** Its class and period, for the quick look. */
  id: string
  period: string
  /** Its place among the bell's columns, from 0. */
  column: number
  mark?: LessonMarkType
  /** It is what is being looked for. */
  found: boolean
  text: string
  label: string
}

export interface WallRow {
  id: string
  label: string
  /** Opens a new group of grades. */
  first: boolean
  /** "Grade 6 A: Period 2 no teacher yet". */
  said: string
  /** Only the lessons with ink. */
  cells: WallCell[]
}

export interface WallLine {
  id: string
  mark?: LessonMarkType
  className: string
  subject: string
  who: string
  what: string
}

export interface WallPeriod {
  id: string
  name: string
  start: number
  end: number
  isBreak: boolean
  state: 'past' | 'now' | 'next'
  /** How far through it the time is, 0 to 1. */
  through: number
  counts: { type: LessonMarkType; words: string }[]
  /** What it says with no counts. */
  quiet: string
}

export interface ClassWall {
  periods: WallPeriod[]
  rows: WallRow[]
  /** The one sentence over the wall. */
  tally: { type?: LessonMarkType; words: string }[]
  /** What Find found, in place of the tally. */
  found?: { words: string; now?: string }
}

export interface OpenPeriod {
  period: WallPeriod
  /** Classes the period speaks of: all of them, or those Find left. */
  count: number
  exceptions: WallLine[]
  rest: WallLine[]
  /** One sentence for the rest. */
  sentence: string
}

export interface ClassWallInput {
  bell: readonly BellPeriod[]
  /** In the school's own order, each group together. */
  classes: readonly WallClass[]
  lessons: readonly ClassLesson[]
  /** What is being looked for: a class, a subject or a teacher. */
  find?: string
  /** Minutes from midnight at the school. A day that is over is Infinity, one still to come -Infinity. */
  now: number
  words?: WallWords
}

export const lessonId = (lesson: Pick<ClassLesson, 'class' | 'period'>) => `${lesson.class}|${lesson.period}`

/** Marks for the same reason, the most pressing first, each place an away class is at on its own. */
function groupMarks(lessons: readonly ClassLesson[]) {
  const groups = new Map<string, { type: LessonMarkType; place?: string; count: number }>()
  for (const { mark, place } of lessons) {
    if (!mark) continue
    const key = mark === 'away' ? `${mark}|${place}` : mark
    const group = groups.get(key) ?? { type: mark, ...(mark === 'away' && { place }), count: 0 }
    group.count++
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => LESSON_MARKS.indexOf(a.type) - LESSON_MARKS.indexOf(b.type))
}

const matcher = (names: ReadonlyMap<string, string>, find: string | undefined) => {
  const wanted = find?.trim().toLowerCase()
  if (!wanted) return undefined
  return (lesson: ClassLesson) => `${names.get(lesson.class) ?? ''} ${lesson.subject} ${lesson.teacher}`.toLowerCase().includes(wanted)
}

function periodsOf({ bell, lessons, now, words = WALL_WORDS }: ClassWallInput): WallPeriod[] {
  return [...bell]
    .sort((a, b) => a.start - b.start)
    .map((period) => {
      const here = lessons.filter((lesson) => lesson.period === period.id)
      const state = period.end <= now ? 'past' : period.start <= now ? 'now' : 'next'
      return {
        id: period.id,
        name: period.name,
        start: period.start,
        end: period.end,
        isBreak: period.isBreak ?? false,
        state,
        through: state === 'past' ? 1 : state === 'now' ? (now - period.start) / (period.end - period.start) : 0,
        counts: groupMarks(here).map(({ type, place, count: n }) => ({ type, words: words.count(type, n, place) })),
        quiet: period.isBreak ? words.minutes(period.end - period.start) : words.quiet(here.length, state === 'past'),
      }
    })
}

export function classWall(input: ClassWallInput): ClassWall {
  const { classes: all, lessons, find, now, words = WALL_WORDS } = input
  const periods = periodsOf(input)
  const columns = new Map(periods.map((period, i) => [period.id, i]))
  const matches = matcher(new Map(all.map((each) => [each.id, each.name])), find)
  const byClass = new Map<string, ClassLesson[]>()
  for (const lesson of lessons) {
    if (!columns.has(lesson.period)) continue
    byClass.set(lesson.class, [...(byClass.get(lesson.class) ?? []), lesson])
  }
  const found = matches && lessons.filter((lesson) => columns.has(lesson.period) && matches(lesson))
  const on = periods.find((period) => period.state === 'now' && !period.isBreak)

  const marks = groupMarks(lessons.filter((lesson) => columns.has(lesson.period)))

  const rows = all.map((each, i): WallRow => {
    const cells = (byClass.get(each.id) ?? [])
      .sort((a, b) => columns.get(a.period)! - columns.get(b.period)!)
      .flatMap((lesson): WallCell[] => {
        const hit = matches?.(lesson) ?? false
        if (!hit && !lesson.mark) return []
        const column = columns.get(lesson.period)!
        const { name } = periods[column]!
        return [
          {
            id: lessonId(lesson),
            period: lesson.period,
            column,
            mark: lesson.mark,
            found: hit,
            text: hit ? (lesson.teacherShort ?? lesson.teacher) : words.cell(lesson),
            label: hit ? `${name}, ${words.match(lesson)}` : `${name}: ${words.said(lesson)}`,
          },
        ]
      })
    const marked = (byClass.get(each.id) ?? []).filter((lesson) => lesson.mark && !matches?.(lesson))
    const notes = marked.map((lesson) => `${periods[columns.get(lesson.period)!]!.name} ${words.said(lesson)}`)
    return { id: each.id, label: each.label, first: i > 0 && all[i - 1]!.group !== each.group, said: `${each.name}: ${notes.join(', ') || words.everyLesson}`, cells }
  })

  return {
    periods,
    rows,
    tally: [...marks.map(({ type, place, count: n }) => ({ type, words: words.tally(type, n, place) })), { words: words.asPlanned(marks.length > 0) }],
    ...(found && {
      found: {
        words: words.found(find!.trim(), found.length, Number.isFinite(now)),
        ...(on && { now: words.foundNow(found.filter((lesson) => lesson.period === on.id).length, on.name) }),
      },
    }),
  }
}

/** One period opened: who isn't as planned and why, one sentence for the rest, then the rest by class. */
export function openPeriod(input: ClassWallInput, id: string): OpenPeriod | undefined {
  const { classes: all, lessons, find, words = WALL_WORDS } = input
  const period = periodsOf(input).find((each) => each.id === id && !each.isBreak)
  if (!period) return undefined
  const names = new Map(all.map((each) => [each.id, each.name]))
  const order = new Map(all.map((each, i) => [each.id, i]))
  const matches = matcher(names, find)
  const here = lessons.filter((lesson) => lesson.period === id && order.has(lesson.class) && (!matches || matches(lesson))).sort((a, b) => order.get(a.class)! - order.get(b.class)!)
  const line = (lesson: ClassLesson, short: boolean): WallLine => {
    const each = all[order.get(lesson.class)!]!
    return {
      id: lessonId(lesson),
      ...(lesson.mark && { mark: lesson.mark }),
      className: short ? each.label : each.name,
      subject: lesson.subject,
      who: short ? (lesson.teacherShort ?? lesson.teacher) : words.who(lesson),
      what: lesson.mark ? words.what(lesson) : '',
    }
  }
  const marked = here.filter((lesson) => lesson.mark)
  const exceptions = [...marked.filter((lesson) => lesson.mark === 'noTeacher'), ...marked.filter((lesson) => lesson.mark !== 'noTeacher')].map((lesson) => line(lesson, false))
  const rest = here.filter((lesson) => !lesson.mark).map((lesson) => line(lesson, true))
  return { period, count: here.length, exceptions, rest, sentence: rest.length > 0 ? words.rest(rest.length, { others: exceptions.length > 0, past: period.state === 'past' }) : '' }
}
