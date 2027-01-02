/**
 * A student's Today (lens "student", TD-3): the next class is the whole card,
 * "Your day" lists the last class done, the one on now and the next two, and
 * "Coming up" holds the assignments due in the next week. Pure.
 */
import type { OverviewBellPeriod } from '@edforge/ui'
import { addIsoDays, formatSchoolDate, weekdayName } from '@edforge/date-utils'
import { minutesOf } from '../../../../lib/teacher-day'
import type { BellSlot } from './teacher-today'

/** The page's language: its strings (`studentToday.*`), its clock times and its digits. */
export interface Words {
  t: (key: string, values?: Record<string, unknown>) => string
  time: (hhmm: string) => string
  n: (value: number) => string
}

export interface StudentPeriod {
  classPeriodId: string
  periodName: string | null
  startTime: string | null
  endTime: string | null
  sectionId: string
  sectionName: string
  courseName: string | null
  room: string | null
}

export interface DueWork {
  id: string
  title: string
  /** YYYY-MM-DD in the school's zone. */
  due: string
}

export interface StudentTodayView {
  card: { eyebrow: string; title: string; line: string } | null
  bell: { periods: OverviewBellPeriod[]; now: number; current?: string; next?: string; end: string; label: string } | null
  day: { summary: string; rows: DayRow[]; all: DayRow[]; more: number } | null
}

const DAY_ROWS = 4

type DayRow = { key: string; time: string; per: string; now?: boolean; title: string; sub: string }

const counted = (w: Words, key: string, count: number, more: Record<string, unknown> = {}) => w.t(`studentToday.${key}`, { count, n: w.n(count), ...more })

function inWords(w: Words, mins: number): string {
  return mins < 60 ? counted(w, 'inMinutes', mins) : counted(w, 'inHours', Math.round(mins / 60))
}

export function studentToday(o: {
  periods: readonly StudentPeriod[]
  bell: readonly BellSlot[]
  teachers: ReadonlyMap<string, string>
  now: string
  /** The school's clock is unread: every class of the day by name, no time and nothing that depends on one. */
  timeless?: boolean
  words: Words
}): StudentTodayView {
  const w = o.words
  const at = minutesOf(o.now)
  const timed = o.periods
    .filter((p) => p.startTime && p.endTime)
    .map((p) => ({ ...p, start: minutesOf(p.startTime!), end: minutesOf(p.endTime!), title: p.courseName ?? p.sectionName }))
    .sort((a, b) => a.start - b.start)
  const current = timed.find((p) => p.start <= at && at < p.end)
  const upcoming = timed.filter((p) => p.start > at)
  const next = upcoming[0]
  const done = timed.filter((p) => p.end <= at).length
  const placeOf = (p: (typeof timed)[number]) => [p.room, o.teachers.get(p.sectionId)].filter(Boolean)

  const slots = [...o.bell].sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime))
  const own = new Set(timed.map((p) => p.classPeriodId))
  const bellNow = slots.find((s) => !s.pause && minutesOf(s.startTime) <= at && at < minutesOf(s.endTime))
  const last = slots[slots.length - 1]
  const after = Math.max(upcoming.length - 1, 0)

  if (o.timeless) {
    const all = timed.map((p) => ({ key: `${p.sectionId}-${p.classPeriodId}`, time: '', per: '', title: p.title, sub: [p.periodName, ...placeOf(p)].filter(Boolean).join(' · ') }))
    return {
      card: null,
      bell: null,
      day: timed.length
        ? {
            summary: `${counted(w, 'classesToday', timed.length)} ${w.t('studentToday.timesUnread')}`,
            rows: all,
            all,
            more: 0,
          }
        : null,
    }
  }

  const from = Math.max(done - 1, 0)
  const shown = timed.slice(from, from + DAY_ROWS)

  const row = (p: (typeof timed)[number]): DayRow => {
    const now = p === current
    return {
      key: `${p.sectionId}-${p.classPeriodId}`,
      time: w.time(p.startTime!),
      per: now ? w.t('studentToday.now') : p.periodName ?? '',
      now: now || undefined,
      title: p.title,
      sub: [p.end <= at ? w.t('studentToday.done') : null, ...placeOf(p)].filter(Boolean).join(' · '),
    }
  }

  return {
    card: next
      ? { eyebrow: w.t('studentToday.next', { when: inWords(w, next.start - at) }), title: next.title, line: [w.time(next.startTime!), next.periodName, ...placeOf(next)].filter(Boolean).join(' · ') }
      : null,
    bell: last && timed.length
      ? {
          periods: slots.map((s) => ({ start: minutesOf(s.startTime), end: minutesOf(s.endTime), pause: s.pause, own: own.has(s.periodId) })),
          now: at,
          current: bellNow?.name,
          next: after > 0 ? counted(w, 'moreAfter', after) : undefined,
          end: w.t('studentToday.dismissal', { time: w.time(last.endTime) }),
          label: [
            bellNow && w.t('studentToday.periodOf', { period: bellNow.name, n: w.n(slots.filter((s) => !s.pause).length) }),
            next && w.t('studentToday.nextAt', { time: w.time(next.startTime!), when: inWords(w, next.start - at) }),
            w.t('studentToday.schoolEnds', { time: w.time(last.endTime) }),
          ].filter(Boolean).join(' '),
        }
      : null,
    day: timed.length
      ? {
          summary: counted(w, 'classesDone', timed.length, { done: w.n(done) }),
          rows: shown.map(row),
          all: timed.map(row),
          more: timed.length - shown.length,
        }
      : null,
  }
}

export interface DueDay {
  date: string
  title: string
  sub: string
}

/** One row for each day of the next seven that has assignments due. */
export function dueDays(work: readonly DueWork[], today: string, w: Words): DueDay[] {
  const end = new Date(`${today}T00:00:00Z`)
  end.setUTCDate(end.getUTCDate() + 7)
  const last = end.toISOString().slice(0, 10)
  const byDay = new Map<string, string[]>()
  for (const w of [...work].sort((a, b) => a.due.localeCompare(b.due))) {
    if (w.due <= today || w.due > last) continue
    byDay.set(w.due, [...(byDay.get(w.due) ?? []), w.title])
  }
  return [...byDay].map(([date, titles]) => ({
    date,
    title: counted(w, 'due', titles.length),
    sub: titles.length > 2 ? `${titles.slice(0, -1).join(', ')}${w.t('familyToday.and')}${titles[titles.length - 1]}` : titles.join(' · '),
  }))
}

export interface CourseMark {
  courseId: string
  courseName?: string
  termId: string
  isFinal?: boolean
  letterGrade?: string
  numericGrade?: number | null
  publishedAt?: string
}

export interface ScoreRow {
  key: string
  title: string
  /** A final mark's term; a shared score says its own line in `sub`. */
  termId?: string
  sub?: string
  /** The day it was published, in the school's calendar; absent when the server doesn't say. */
  day?: string
  value: string
}

export interface TestScore {
  sectionId: string
  assignmentId: string
  sharedAt: string
  name: string
  date?: string
  earnedPoints?: number
  possiblePoints: number
  isMissing?: true
  isExcused?: true
}

const weekStart = (today: string) => addIsoDays(today, -new Date(`${today}T00:00:00Z`).getUTCDay())

/** The two scores shared last: "18 of 20". A score with no points to show is left to Your scores. */
export function testScores(scores: readonly TestScore[], teachers: ReadonlyMap<string, string>, today: string, language: string, w: Words, dayOf: (at: string) => string): { rows: ScoreRow[]; thisWeek: boolean } {
  const since = weekStart(today)
  const shown = scores
    .filter((s) => typeof s.earnedPoints === 'number' && !s.isExcused && !s.isMissing)
    .sort((a, b) => b.sharedAt.localeCompare(a.sharedAt) || (b.date ?? '').localeCompare(a.date ?? ''))
    .slice(0, 2)
  const said = (date: string) => date >= since && date <= today
    ? weekdayName(new Date(`${date}T00:00:00Z`).getUTCDay(), language)
    : formatSchoolDate(date, 'monthDay', { language })
  return {
    rows: shown.map((s) => ({
      key: `${s.sectionId}-${s.assignmentId}`,
      title: s.name,
      sub: [teachers.get(s.sectionId), said(s.date?.slice(0, 10) ?? dayOf(s.sharedAt))].filter(Boolean).join(' · '),
      value: w.t('studentToday.scoreOf', { score: w.n(s.earnedPoints!), max: w.n(s.possiblePoints) }),
    })),
    thisWeek: shown.length > 0 && shown.every((s) => dayOf(s.sharedAt) >= since),
  }
}

export interface CalendarDay {
  date: string
  events: readonly { eventType: string; description?: string; startTime?: string; gradeLevelScope?: readonly string[] }[]
}

export interface ExamStart {
  date: string
  title: string
  start?: string
}

/** The span read for Coming up: a few days back, so an exam period already on is not said to begin. */
export const calendarSpan = (today: string) => [addIsoDays(today, -3), addIsoDays(today, 6)] as const

/** From the calendar the student reads: the events of the next seven days, and the first exam day ahead for their grade. */
export function ahead(days: readonly CalendarDay[], today: string, now: string, grade: string | undefined): { count: number; exam?: ExamStart } {
  const sorted = [...days].map((d) => ({ ...d, date: d.date.slice(0, 10) })).sort((a, b) => a.date.localeCompare(b.date))
  const examsOn = (d: CalendarDay) => d.events
    .filter((e) => e.eventType === 'exam_window' && (!e.gradeLevelScope?.length || (!!grade && e.gradeLevelScope.includes(grade))))
    .sort((a, b) => (a.startTime ?? '').localeCompare(b.startTime ?? ''))
  const next = sorted.filter((d) => d.date >= today)
  const count = next.reduce((n, d) => n + d.events.length, 0)
  const first = sorted.find((d) => examsOn(d).length > 0)
  const event = first && examsOn(first)[0]
  if (!first || !event?.description || first.date < today || (first.date === today && (event.startTime ?? '') <= now)) return { count }
  return { count, exam: { date: first.date, title: event.description, start: event.startTime?.slice(0, 5) } }
}

/** The two latest final marks, newest first. A mark still being worked on is never shown. */
export function latestScores(marks: readonly CourseMark[], dayOf: (at: string) => string): ScoreRow[] {
  return marks
    .filter((m) => m.isFinal === true && !!m.courseName)
    .flatMap((m) => {
      const value = m.letterGrade || (typeof m.numericGrade === 'number' ? `${Math.round(m.numericGrade)}%` : '')
      return value ? [{ mark: m, value }] : []
    })
    .sort((a, b) => (b.mark.publishedAt ?? '').localeCompare(a.mark.publishedAt ?? '') || a.mark.courseName!.localeCompare(b.mark.courseName!))
    .slice(0, 2)
    .map(({ mark, value }) => ({ key: `${mark.courseId}-${mark.termId}`, title: mark.courseName!, termId: mark.termId, day: mark.publishedAt ? dayOf(mark.publishedAt) : undefined, value }))
}
