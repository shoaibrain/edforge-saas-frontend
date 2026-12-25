/**
 * A student's Today (lens "student", TD-3): the next class is the whole card,
 * "Your day" lists the last class done, the one on now and the next two, and
 * "Coming up" holds the assignments due in the next week. Pure.
 */
import type { OverviewBellPeriod } from '@edforge/ui'
import { minutesOf } from '../../../../lib/teacher-day'
import type { BellSlot } from './teacher-today'
import { andList, clock, plural, TIMES_UNREAD } from './words'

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

function inWords(mins: number): string {
  return mins < 60 ? `in ${plural(mins, 'minute')}` : `in ${plural(Math.round(mins / 60), 'hour')}`
}

export function studentToday(o: {
  periods: readonly StudentPeriod[]
  bell: readonly BellSlot[]
  teachers: ReadonlyMap<string, string>
  now: string
  /** The school's clock is unread: every class of the day by name, no time and nothing that depends on one. */
  timeless?: boolean
}): StudentTodayView {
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
            summary: `${plural(timed.length, 'class', 'classes')} today. ${TIMES_UNREAD}`,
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
      time: clock(p.startTime!),
      per: now ? 'Now' : p.periodName ?? '',
      now: now || undefined,
      title: p.title,
      sub: [p.end <= at ? 'Done' : null, ...placeOf(p)].filter(Boolean).join(' · '),
    }
  }

  return {
    card: next
      ? { eyebrow: `Next · ${inWords(next.start - at)}`, title: next.title, line: [clock(next.startTime!), next.periodName, ...placeOf(next)].filter(Boolean).join(' · ') }
      : null,
    bell: last && timed.length
      ? {
          periods: slots.map((s) => ({ start: minutesOf(s.startTime), end: minutesOf(s.endTime), pause: s.pause, own: own.has(s.periodId) })),
          now: at,
          current: bellNow?.name,
          next: after > 0 ? `${plural(after, 'more', 'more')} after this one` : undefined,
          end: `Dismissal ${clock(last.endTime)}`,
          label: [
            bellNow && `${bellNow.name} of ${slots.filter((s) => !s.pause).length}.`,
            next && `Your next class is at ${clock(next.startTime!)}, ${inWords(next.start - at)}.`,
            `School ends at ${clock(last.endTime)}.`,
          ].filter(Boolean).join(' '),
        }
      : null,
    day: timed.length
      ? {
          summary: `${plural(timed.length, 'class', 'classes')} today, ${done} done.`,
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
export function dueDays(work: readonly DueWork[], today: string): DueDay[] {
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
    title: titles.length === 1 ? '1 assignment is due' : `${titles.length} assignments are due`,
    sub: titles.length > 2 ? andList(titles) : titles.join(' · '),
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
  termId: string
  /** The day it was published, in the school's calendar; absent when the server doesn't say. */
  day?: string
  value: string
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
