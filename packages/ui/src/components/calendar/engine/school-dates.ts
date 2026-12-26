/**
 * When school is shut and when the exams run: the one answer the Term and the
 * Year draw, so both count the same school days. Dates are ISO days; the caller
 * names them, so a school on another calendar only changes the words.
 */
import { keepTogether } from './words'

export interface Closure {
  title: string
  start: string
  /** The last day; absent for one day. */
  end?: string
  /** A plain description ("Winter break"), not a name ("Labor Day"): it takes a small letter inside a sentence. */
  common?: boolean
}

export interface ExamRun {
  title: string
  start: string
  end?: string
  /** What is sat on which day, in order. */
  subjects?: readonly { date: string; name: string }[]
}

export interface SchoolDates {
  /** The first and last date the school's calendar knows. */
  start: string
  end: string
  /** The day the week starts on, 0 for Sunday to 6 for Saturday. */
  weekStart: number
  /** The weekdays school never opens. */
  weekend: readonly number[]
  closures: readonly Closure[]
  exams: readonly ExamRun[]
}

const DAY_MS = 86_400_000
const toUtc = (iso: string) => Date.parse(`${iso}T00:00:00Z`)
const addDays = (iso: string, days: number) => new Date(toUtc(iso) + days * DAY_MS).toISOString().slice(0, 10)
const weekdayOf = (iso: string) => new Date(toUtc(iso)).getUTCDay()

const lastOf = (span: { start: string; end?: string }) => span.end ?? span.start
const covers = (span: { start: string; end?: string }, iso: string) => span.start <= iso && iso <= lastOf(span)
const small = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** The ISO day `iso`'s week starts on. */
const weekStartOf = (iso: string, weekStart: number) => addDays(iso, -((weekdayOf(iso) - weekStart + 7) % 7))

/** The weekdays a school week has, in the school's own order. */
export const schoolWeekdays = ({ weekStart, weekend }: Pick<SchoolDates, 'weekStart' | 'weekend'>) =>
  Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7).filter((day) => !weekend.includes(day))

export const isWeekend = (dates: SchoolDates, iso: string) => dates.weekend.includes(weekdayOf(iso))
export const closureOn = (dates: SchoolDates, iso: string) => (isWeekend(dates, iso) ? undefined : dates.closures.find((each) => covers(each, iso)))
const isOpen = (dates: SchoolDates, iso: string) => dates.start <= iso && iso <= dates.end && !isWeekend(dates, iso) && !closureOn(dates, iso)
export const isExam = (dates: SchoolDates, iso: string) => isOpen(dates, iso) && dates.exams.some((run) => covers(run, iso))

/** The nearest day from `iso` on, stepping by `step`, that `test` accepts; none past the calendar. */
function seek(dates: SchoolDates, iso: string, step: 1 | -1, test: (iso: string) => boolean) {
  for (let day = iso; dates.start <= day && day <= dates.end; day = addDays(day, step)) if (test(day)) return day
  return undefined
}

/** Before the school year's first day or after its last: the break between years. */
const outsideYear = (dates: SchoolDates, iso: string) => iso < dates.start || iso > dates.end

/** A weekend inside a break belongs to it; one at its edge doesn't. */
function inBand(dates: SchoolDates, iso: string) {
  const shut = (day: string) => outsideYear(dates, day) || closureOn(dates, day) !== undefined
  if (!isWeekend(dates, iso)) return shut(iso)
  // A school week has at least one day, so the nearest weekday is never seven away.
  const near = ([-1, 1] as const).map((step) => Array.from({ length: 6 }, (_, i) => addDays(iso, step * (i + 1))).find((day) => !isWeekend(dates, day)))
  return near.every((day) => day !== undefined && shut(day))
}

/* ---------- the year ---------- */

export interface YearDay {
  date: string
  number: string
  weekend: boolean
  /** Part of a run of closed days; `first` and `last` end the band in this week. */
  closed?: { first: boolean; last: boolean }
  /** Under the exam rule, which runs from a week's first exam day to its last and passes under a day off. */
  exam?: { first: boolean; last: boolean }
  today: boolean
}

export interface YearMonth {
  /** Blank places before the first day. */
  lead: number
  days: YearDay[]
  /** The words that name what the marks show. */
  note: string
}

export interface YearWords {
  firstDay: (day: string) => string
  lastDay: (day: string) => string
  backOn: (day: string) => string
  /** "Winter break from 21": it runs past the month. */
  from: (title: string, day: string) => string
  /** "Winter term exams to 4": it began in an earlier month. */
  until: (title: string, day: string) => string
  /** Three or more short closures in one month. */
  noSchool: (days: string) => string
  span: (from: string, to: string) => string
  and: string
  /** A summer month the school year doesn't reach. */
  summer: string
}

export const YEAR_WORDS: YearWords = {
  firstDay: (day) => `first day of school, ${day}`,
  lastDay: (day) => `last day ${day}`,
  backOn: (day) => `back on ${day}`,
  from: (title, day) => `${title} from ${day}`,
  until: (title, day) => `${title} to ${day}`,
  noSchool: (days) => `no school ${days}`,
  span: (from, to) => `${from} to ${to}`,
  and: 'and',
  summer: 'Summer break',
}

interface Piece {
  date: string
  text: string
}

const join = (pieces: Piece[]) =>
  capital(
    [...pieces]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((piece) => piece.text)
      .join(' · '),
  )

const list = (parts: string[], and: string) => (parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} ${and} ${parts[parts.length - 1]}`)

/** `days` are one month as the school's calendar counts it. */
export function yearMonth(days: readonly { date: string; number: string }[], dates: SchoolDates, today: string, words: YearWords = YEAR_WORDS): YearMonth {
  const lead = days[0] ? (weekdayOf(days[0].date) - dates.weekStart + 7) % 7 : 0
  const band = days.map((day) => inBand(dates, day.date))
  const exams = days.map((day) => isExam(dates, day.date))
  return {
    lead,
    days: days.map((day, i) => {
      const column = (lead + i) % 7
      const from = Math.max(0, i - column)
      const row = exams.slice(from, Math.min(days.length, i - column + 7))
      const first = from + row.indexOf(true)
      const last = from + row.lastIndexOf(true)
      return {
        ...day,
        weekend: isWeekend(dates, day.date),
        today: day.date === today,
        ...(band[i] && { closed: { first: column === 0 || !band[i - 1], last: column === 6 || !band[i + 1] } }),
        ...(row.includes(true) && i >= first && i <= last && { exam: { first: i === first, last: i === last } }),
      }
    }),
    note: monthNote(days, dates, words),
  }
}

function monthNote(days: readonly { date: string; number: string }[], dates: SchoolDates, words: YearWords): string {
  const start = days[0]?.date
  const end = days[days.length - 1]?.date
  if (!start || !end) return ''
  const open = (iso: string) => isOpen(dates, iso)
  const number = (iso: string) => days.find((day) => day.date === iso)?.number ?? ''
  const inside = (iso: string | undefined): iso is string => iso !== undefined && start <= iso && iso <= end
  const span = (from: string, to: string) => (from === to ? number(from) : words.span(number(from), number(to)))

  if (!days.some((day) => open(day.date))) {
    const summer = days.every((day) => outsideYear(dates, day.date)) && ['06', '07', '08'].includes(start.slice(5, 7))
    return days.map((day) => closureOn(dates, day.date)?.title).find(Boolean) ?? (summer ? words.summer : '')
  }

  const firstDay = seek(dates, dates.start, 1, open)
  const lastDay = seek(dates, dates.end, -1, open)
  const pieces: Piece[] = []
  if (inside(firstDay)) pieces.push({ date: firstDay, text: words.firstDay(number(firstDay)) })
  if (inside(lastDay)) pieces.push({ date: lastDay, text: words.lastDay(number(lastDay)) })

  // A break before the first day or after the last is what those two already say.
  const closures = dates.closures.filter((each) => lastOf(each) >= start && each.start <= end && firstDay && lastOf(each) > firstDay && lastDay && each.start < lastDay)
  const whole = closures.filter((each) => each.start >= start && lastOf(each) <= end)
  if (whole.length > 2) {
    pieces.push({ date: whole.map((each) => each.start).sort()[0]!, text: words.noSchool(list([...whole].sort((a, b) => a.start.localeCompare(b.start)).map((each) => span(each.start, lastOf(each))), words.and)) })
  } else {
    for (const each of whole) pieces.push({ date: each.start, text: `${each.title} ${span(each.start, lastOf(each))}` })
  }
  for (const each of closures) {
    if (whole.includes(each)) continue
    if (each.start >= start) pieces.push({ date: each.start, text: words.from(each.title, number(each.start)) })
    else {
      const back = seek(dates, lastOf(each), 1, open)
      if (inside(back)) pieces.push({ date: back, text: words.backOn(number(back)) })
    }
  }
  for (const run of dates.exams) {
    if (lastOf(run) < start || run.start > end) continue
    const [from, to] = [run.start >= start, lastOf(run) <= end]
    pieces.push({
      date: from ? run.start : start,
      text: from && to ? `${run.title} ${span(run.start, lastOf(run))}` : from ? words.from(run.title, number(run.start)) : to ? words.until(run.title, number(lastOf(run))) : run.title,
    })
  }
  return keepTogether(join(pieces))
}

/* ---------- the term ---------- */

export interface TermDay {
  date: string
  closed: boolean
  exam: boolean
  /** Before the term's first day or after its last. */
  outside: boolean
}

export interface TermWeek {
  /** The week's first school weekday. */
  start: string
  /** As the school counts them, from 1; a break carries none. */
  number?: number
  days: TermDay[]
  /** One line of what shapes the week. */
  note: string
}

export interface TermModel {
  weeks: TermWeek[]
  /** Numbered weeks. */
  count: number
  schoolDays: number
  /** School days before today. */
  done: number
  /** School days after today; today is in neither. */
  left: number
  /** Today's week, by its place in `weeks`. */
  current?: number
}

export interface TermWords {
  firstDay: (term: string) => string
  /** A teacher's says "scores due". */
  lastDay: string
  backOn: (weekday: string) => string
  lastWeekBefore: (title: string) => string
  examsBegin: (title: string, weekday: string, first?: string) => string
  /** "Labor Day, Monday" on its own line; "Labor Day Monday" among others. */
  on: (what: string, weekday: string, alone: boolean) => string
  span: (from: string, to: string) => string
}

export const TERM_WORDS: TermWords = {
  firstDay: (term) => `first day of ${term}`,
  lastDay: 'last day',
  backOn: (weekday) => `back on ${weekday}`,
  lastWeekBefore: (title) => `last week before ${title}`,
  examsBegin: (title, weekday, first) => `${title} begin ${weekday}${first ? `, ${first} first` : ''}`,
  on: (what, weekday, alone) => `${what}${alone ? ',' : ''} ${weekday}`,
  span: (from, to) => `${from} to ${to}`,
}

export interface TermOptions {
  /** "Winter term". */
  name: string
  start: string
  end: string
  today: string
  /** "Monday". */
  formatWeekday: (iso: string) => string
  words?: TermWords
}

export function termWeeks(dates: SchoolDates, { name, start, end, today, formatWeekday, words = TERM_WORDS }: TermOptions): TermModel {
  const weekdays = schoolWeekdays(dates)
  const open = (iso: string) => start <= iso && iso <= end && isOpen(dates, iso)
  const model: TermModel = { weeks: [], count: 0, schoolDays: 0, done: 0, left: 0 }
  for (let week = weekStartOf(start, dates.weekStart); week <= end; week = addDays(week, 7)) {
    const days = weekdays.map((weekday): TermDay => {
      const date = addDays(week, (weekday - dates.weekStart + 7) % 7)
      return { date, closed: closureOn(dates, date) !== undefined, exam: isExam(dates, date), outside: date < start || date > end }
    })
    const school = days.filter((day) => open(day.date))
    // A term that ends or starts on a weekend leaves a row with none of its days.
    if (days.every((day) => day.outside)) continue
    model.schoolDays += school.length
    model.done += school.filter((day) => day.date < today).length
    model.left += school.filter((day) => day.date > today).length
    if (week <= today && today < addDays(week, 7)) model.current = model.weeks.length
    model.weeks.push({ start: days[0]!.date, days, note: '', ...(school.length > 0 && { number: ++model.count }) })
  }

  const first = seek(dates, start, 1, open)
  const last = seek(dates, end, -1, open)
  model.weeks.forEach((week, i) => {
    const inWeek = (iso?: string) => iso !== undefined && week.days.some((day) => day.date === iso)
    const closures = [...new Set(week.days.filter((day) => !day.outside).flatMap((day) => closureOn(dates, day.date) ?? []))]
    if (week.number === undefined) {
      week.note = closures.map((each) => each.title).join(' · ')
      return
    }
    const pieces: (Piece & { weekday?: string })[] = []
    if (inWeek(first)) pieces.push({ date: first!, text: words.firstDay(small(name)), weekday: formatWeekday(first!) })
    else if (i > 0 && model.weeks[i - 1]!.number === undefined) {
      const back = week.days.find((day) => open(day.date))!.date
      pieces.push({ date: back, text: words.backOn(formatWeekday(back)) })
    }
    for (const each of closures) {
      const off = week.days.filter((day) => covers(each, day.date)).map((day) => day.date)
      // What is left of a break is what "Back on" says.
      if (each.start < week.start && i > 0 && model.weeks[i - 1]!.number === undefined) continue
      pieces.push({
        date: off[0]!,
        text: each.common ? small(each.title) : each.title,
        weekday: off.length > 1 ? words.span(formatWeekday(off[0]!), formatWeekday(off[off.length - 1]!)) : formatWeekday(off[0]!),
      })
    }
    for (const run of dates.exams) {
      const days = week.days.filter((day) => day.exam && covers(run, day.date)).map((day) => day.date)
      if (!days[0]) continue
      const subjects = [...new Set((run.subjects ?? []).filter((each) => days.includes(each.date)).map((each) => each.name))]
      if (inWeek(run.start)) pieces.push({ date: days[0], text: words.examsBegin(run.title, formatWeekday(days[0]), subjects[0]) })
      else pieces.push({ date: days[0], text: subjects.join(', ') || run.title, ...(days.length === 1 && { weekday: formatWeekday(days[0]) }) })
    }
    if (inWeek(last) && !inWeek(first)) pieces.push({ date: last!, text: words.lastDay, weekday: formatWeekday(last!) })
    const next = model.weeks[i + 1]
    if (!pieces.length && next && next.number === undefined) {
      const rest = closureOn(dates, next.days[0]!.date)
      if (rest) pieces.push({ date: next.start, text: words.lastWeekBefore(rest.common ? small(rest.title) : rest.title) })
    }
    week.note = keepTogether(join(pieces.map(({ date, text, weekday }) => ({ date, text: weekday ? words.on(text, weekday, pieces.length === 1) : text }))))
  })
  return model
}
