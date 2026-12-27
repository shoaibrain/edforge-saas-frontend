/**
 * A person's own day: their hours as rows, one under the other. A timetable
 * fills itself in from the school's bell, so free periods and breaks are there
 * without anyone writing them.
 */
import type { BellPeriod } from './week-layout'

export interface OwnDayRow {
  id: string
  /** Minutes from midnight. */
  start: number
  /** The small line under the time: "Period 3", "Bus 3", a child's name. */
  under: string
  title: string
  detail?: string
  /** What is already known about it, at the row's end: "Marked at 9:41 AM". */
  note?: string
  /** Tinted: what the person is in, or what comes first when they are in nothing. */
  now?: boolean
  /** Nothing to open: a free period reads quieter, a break is also thinner. */
  type?: 'free' | 'break'
  /** Leads to a page of its own, so the row ends in a chevron. */
  leads?: boolean
}

export interface Lesson extends Pick<OwnDayRow, 'id' | 'title' | 'detail' | 'note'> {
  /** The bell period it is in. */
  period: string
  /** Work in a free period ("Scoring, Grade 11 tests"): there is no class to open. */
  free?: boolean
}

export interface OwnDayWords {
  free: string
  noClass: string
  minutes: (count: number) => string
  done: string
  now: string
  next: (minutes: number) => string
}

const minutes = (count: number) => (count === 1 ? '1 minute' : `${count} minutes`)

export const OWN_DAY_WORDS: OwnDayWords = {
  free: 'Free',
  noClass: 'No class',
  minutes,
  done: 'Done',
  now: 'Now',
  next: (count) => `Next, in ${minutes(count)}`,
}

export interface TimetableOptions {
  /** Minutes from midnight; absent on any day but today. */
  now?: number
  /** Says where the day has got to ("Done", "Now", "Next, in 12 minutes") on a lesson with no note of its own. */
  progress?: boolean
  /** Leaves out the periods that are over. */
  fromNow?: boolean
  words?: OwnDayWords
}

export function timetableRows(bell: readonly BellPeriod[], lessons: readonly Lesson[], { now, progress, fromNow, words = OWN_DAY_WORDS }: TimetableOptions = {}): OwnDayRow[] {
  const next = now === undefined ? undefined : bell.find((period) => !period.isBreak && period.start > now && lessons.some((lesson) => lesson.period === period.id && !lesson.free))
  const reached = (period: BellPeriod) => {
    if (now === undefined || !progress) return undefined
    if (period.end <= now) return words.done
    if (period.start <= now) return words.now
    return period === next ? words.next(period.start - now) : undefined
  }
  return bell
    .filter((period) => !fromNow || now === undefined || period.end > now)
    .flatMap((period): OwnDayRow[] => {
      const row = { start: period.start, under: period.name }
      if (period.isBreak) return [{ ...row, id: period.id, title: period.name, detail: words.minutes(period.end - period.start), type: 'break' }]
      const here = lessons.filter((lesson) => lesson.period === period.id)
      if (here.length === 0) return [{ ...row, id: period.id, title: words.free, detail: words.noClass, type: 'free' }]
      return here.map(({ id, title, detail, note = reached(period), free }) => ({
        ...row,
        id,
        title,
        ...(detail && { detail }),
        ...(free ? { type: 'free' as const } : { leads: true, ...(note && { note }), ...(now !== undefined && period.start <= now && now < period.end && { now: true }) }),
      }))
    })
}
