/**
 * The calendar's data for its page: what is on, the bell, the person's own
 * lessons, the term and the school's week. Each hook works out who is looking
 * from the signed-in person and the chosen school.
 */
import { useMemo } from 'react'
import { keepPreviousData, useQueries, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { usePersonas } from '@edforge/abac'
import { addIsoDays } from '@edforge/date-utils'
import { useSchoolTimetable, useSectionsSummary, useTimetable } from '@edforge/api-client/hooks'
import type { TimetableOccurrenceDto } from '@aibrains/shared-types'
import { createCalendarEngine, createKindRegistry, type BellPeriod, type CalendarEngine, type CalendarRange, type CalendarRead, type KindRegistry, type LayerId, type WallClass } from '@edforge/ui'
import { useCurrentUserProfile } from '../../hooks/useCurrentUserAvatar'
import { useClassPeriods } from '../../hooks/useClassPeriods'
import { useShiftProfile } from '../../hooks/useShiftProfile'
import { shiftProfileKeys } from '../../lib/scheduling/keys'
import { getShiftProfileRange, SHIFT_PROFILE_DAYS } from '../../services/shift-profile.service'
import { useSchoolGradeChips } from '../scheduling/useSchoolGradeChips'
import { useSettings, useShell } from '../../lib/shell-context'
import { getTimetableRange } from '../../services/timetable.service'
import { closuresOf, type Shut } from './data/closures'
import { examsOf, examTermsOf, examWindowsOf, type ExamDates } from './data/exams'
import { calendarFeeds } from './data/feeds'
import { bellOf, ownLessons, type OwnLesson } from './data/lessons'
import { schoolLessons, wallClasses, type SchoolLesson } from './data/school-lessons'
import { schoolYearQuery } from './data/school-year'
import { termAt, type SchoolTerm } from './data/term'
import { EXAMS, isFor } from './data/who-sees'

const kinds = createKindRegistry()

const engines = new WeakMap<QueryClient, CalendarEngine>()
function engineOf(client: QueryClient): CalendarEngine {
  const made = engines.get(client)
  if (made) return made
  const engine = createCalendarEngine(kinds)
  for (const feed of calendarFeeds(client)) engine.register(feed)
  engines.set(client, engine)
  return engine
}

interface Reading {
  isLoading: boolean
  isError: boolean
  retry: () => void
}

const FIVE_MINUTES = 5 * 60 * 1000
const NOTHING_HIDDEN: ReadonlySet<LayerId> = new Set()

interface CalendarReadOptions {
  hidden?: ReadonlySet<LayerId>
  find?: string
  /** A list that grows by the week keeps what it shows while the next one is read. */
  grows?: boolean
}

/** `kinds` draws the items, so the page and the feeds agree on every mark. `isError` is for a calendar nothing answered for; one layer that could not be read is `unavailable` in `read.layers`. */
export function useCalendarRead(range: CalendarRange, { hidden = NOTHING_HIDDEN, find = '', grows = false }: CalendarReadOptions = {}): Reading & { read: CalendarRead | undefined; kinds: KindRegistry; /** When what is on screen was read, in ms. */ readAt: number } {
  const client = useQueryClient()
  const { activeSchoolId: schoolId } = useShell()
  const personas = usePersonas()
  const staffId = useCurrentUserProfile().data?.staffId
  const query = useQuery({
    queryKey: ['calendar', 'items', schoolId, personas, range.from, range.to, [...hidden].sort(), find.trim(), staffId],
    queryFn: ({ signal }) => engineOf(client).read(range, { schoolId: schoolId!, personas, ...(staffId && { staffId }) }, { hidden, find, signal }),
    enabled: !!schoolId && personas.length > 0,
    staleTime: FIVE_MINUTES,
    refetchOnWindowFocus: false,
    // Typing in Find or hiding a layer keeps what is on screen until the answer is here; another school or another week never does.
    placeholderData: (last, before) => {
      if (!before || before.queryKey[2] !== schoolId) return undefined
      const [, , , , from, to] = before.queryKey as string[]
      const same = grows ? range.from <= from! && to! <= range.to : from === range.from && to === range.to
      return same ? keepPreviousData(last) : undefined
    },
  })
  const read = query.data
  return { read, kinds, isLoading: query.isPending, isError: query.isError || (!!read && read.failed.length > 0 && read.layers.every((layer) => layer.absent || layer.unavailable)), readAt: query.dataUpdatedAt, retry: () => void query.refetch() }
}

function useSchoolYear() {
  const { activeSchoolId } = useShell()
  return useQuery({ ...schoolYearQuery(activeSchoolId ?? ''), enabled: !!activeSchoolId })
}

const reading = (query: { isLoading: boolean; isError: boolean; refetch: () => unknown }): Reading => ({ isLoading: query.isLoading, isError: query.isError, retry: () => void query.refetch() })

/** The school's bell on a date. A day with no classes has none, so it answers with the periods the school keeps. */
export function useSchoolBell(date: string): Reading & { bell: BellPeriod[] } {
  const { activeSchoolId } = useShell()
  const schoolId = activeSchoolId ?? ''
  const day = useShiftProfile(schoolId, date)
  const rung = day.data?.bell?.periods
  const kept = useClassPeriods(schoolId, day.isSuccess && !rung)
  const bell = useMemo(() => {
    if (rung) return bellOf(rung.map((period) => ({ ...period, id: period.classPeriodId ?? `block:${period.order}` })))
    const periods = kept.data?.items ?? []
    const set = periods[0]?.periodSet
    return bellOf(periods.filter((period) => period.periodSet === set).map((period) => ({ ...period, id: period.periodId, name: period.classPeriodName })))
  }, [rung, kept.data])
  return { bell, ...reading(day.isSuccess && !rung ? kept : day) }
}

/**
 * Each day's own periods between two dates, for the names in a list: a half or
 * exam day rings differently. One read per 42 days, the most the server answers.
 * A day that could not be read names none. A family is not told a period that
 * some grade rings differently.
 */
export function useSchoolBells(range: CalendarRange | undefined, anchor: string): Reading & { bells: Record<string, BellPeriod[]> } {
  const { activeSchoolId } = useShell()
  const schoolId = activeSchoolId ?? ''
  const personas = usePersonas()
  const family = personas.includes('parent') || personas.includes('student')
  const parts = schoolId && range ? spans(range, anchor) : []
  const reads = useQueries({
    queries: parts.map(({ from, to }) => ({
      queryKey: shiftProfileKeys.range(schoolId, from, to),
      queryFn: () => getShiftProfileRange(schoolId, from, to),
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
    })),
  })
  const days = reads.flatMap((read) => read.data?.items ?? [])
  const bells: Record<string, BellPeriod[]> = {}
  for (const { date, bell, gradeBells } of days) {
    if (!bell) continue
    const periods = bellOf(bell.periods.map((period) => ({ ...period, id: period.classPeriodId ?? `block:${period.order}` })))
    const others = family ? (gradeBells ?? []).map((grade) => grade.bell.periods) : []
    const rung = new Set(periods.map((period) => `${period.name} ${period.start} ${period.end}`))
    for (const other of others) {
      const same = new Set(bellOf(other.map((period) => ({ ...period, id: '' }))).map((period) => `${period.name} ${period.start} ${period.end}`))
      for (const key of rung) if (!same.has(key)) rung.delete(key)
    }
    bells[date] = periods.filter((period) => rung.has(`${period.name} ${period.start} ${period.end}`))
  }
  return { bells, isLoading: reads[parts.findIndex((part) => part.from === anchor)]?.isLoading ?? false, isError: reads.some((read) => read.isError), retry: () => reads.forEach((read) => void read.refetch()) }
}

/** Whole 42-day reads counted from the anchor, so a list that grows keeps what it already read. */
function spans({ from, to }: CalendarRange, anchor: string): CalendarRange[] {
  let start = anchor
  while (start > from) start = addIsoDays(start, -SHIFT_PROFILE_DAYS)
  const parts: CalendarRange[] = []
  for (; start <= to; start = addIsoDays(start, SHIFT_PROFILE_DAYS)) {
    const end = addIsoDays(start, SHIFT_PROFILE_DAYS - 1)
    if (end >= from) parts.push({ from: start, to: end })
  }
  return parts
}

const minuteWords = (minute: number) => new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(minute * 60_000)

async function everyMeeting(schoolId: string, range: CalendarRange): Promise<TimetableOccurrenceDto[]> {
  const meetings: TimetableOccurrenceDto[] = []
  let cursor: string | undefined
  do {
    const page = await getTimetableRange(schoolId, { ...range, scope: 'me' }, cursor)
    meetings.push(...page.items)
    cursor = page.nextCursor
  } while (cursor)
  return meetings
}

/** The lessons a teacher gives or a student takes; empty for everyone else. A range covers a term at most. */
export function useOwnPeriods(range: CalendarRange, formatTime: (minute: number) => string = minuteWords): Reading & { periods: OwnLesson[] } {
  const { activeSchoolId } = useShell()
  const personas = usePersonas()
  const query = useQuery({
    queryKey: ['calendar', 'own-lessons', activeSchoolId, range.from, range.to],
    queryFn: () => everyMeeting(activeSchoolId!, range),
    enabled: !!activeSchoolId && (personas.includes('teacher') || personas.includes('student')),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  })
  const { data } = query
  const periods = useMemo(() => ownLessons(data ?? [], formatTime), [data, formatTime])
  return { periods, ...reading(query) }
}

const useWeekStart = () => (useSettings()?.weekStartsOn === 'monday' ? 1 : 0)

export function useSchoolTerm(date: string): Reading & { term: SchoolTerm | null } {
  const query = useSchoolYear()
  const weekStart = useWeekStart()
  return { term: query.data ? termAt(query.data, date, weekStart) : null, ...reading(query) }
}

/** The weekdays school opens, 0 for Sunday; empty until known. */
export function useSchoolWeek(): Reading & { days: number[] } {
  const query = useSchoolYear()
  return { days: query.data?.schoolWeek ?? [], ...reading(query) }
}

interface SchoolYearDates {
  start: string
  end: string
  weekStart: number
  weekend: number[]
  closures: Shut[]
  exams: ExamDates[]
}

interface SchoolTermDates {
  id: string
  name: string
  start: string
  end: string
}

/** What the Month, Term and Year draw their marks from; undefined with no current year. `isEmpty` is a school with nothing on its calendar but its terms. */
export function useSchoolDates(): Reading & { dates: SchoolYearDates | undefined; terms: SchoolTermDates[]; isEmpty: boolean } {
  const query = useSchoolYear()
  const everyExam = isFor(usePersonas(), EXAMS)
  const weekStart = useWeekStart()
  const year = query.data
  const dates = useMemo(
    () =>
      year && year.days.length > 0
        ? { start: year.startDate, end: year.endDate, weekStart, weekend: [0, 1, 2, 3, 4, 5, 6].filter((day) => !year.schoolWeek.includes(day)), closures: closuresOf(year), exams: everyExam ? [...examsOf(year), ...examWindowsOf(year)] : examTermsOf(year) }
        : undefined,
    [year, weekStart, everyExam],
  )
  const terms = useMemo(() => (year?.terms ?? []).map(({ termId, name, startDate, endDate }) => ({ id: termId, name, start: startDate.slice(0, 10), end: endDate.slice(0, 10) })).sort((a, b) => a.start.localeCompare(b.start)), [year])
  const isEmpty = year === null || (!!year && !year.blocks?.length && !year.exams?.length && closuresOf(year).length === 0)
  return { dates, terms, isEmpty, ...reading(query) }
}

const NO_LESSONS: SchoolLesson[] = []

/** Every class's lessons on a day, for whoever runs the school. `coverUnknown` when the server could not read who is away. */
export function useSchoolLessons(date: string, now: number, on: boolean): Reading & { lessons: SchoolLesson[]; coverUnknown: boolean } {
  const { activeSchoolId } = useShell()
  const read = useSchoolTimetable(activeSchoolId, date, { canRead: on })
  const lessons = useMemo(() => (read.data ? schoolLessons(read.data, now) : NO_LESSONS), [read.data, now])
  return { lessons, coverUnknown: !!read.data?.coverUnavailable, isLoading: on && read.state === 'loading', isError: read.state === 'failed', retry: read.refetch }
}

/** The wall's rows in the school's order of grades. */
export function useWallClasses(lessons: readonly SchoolLesson[], date: string, on: boolean): WallClass[] {
  const { activeSchoolId } = useShell()
  const { data } = useSectionsSummary(activeSchoolId, { date }, { canRead: on })
  // The school's record is read for its grades, so only once the wall is drawn.
  const { grades } = useSchoolGradeChips(on ? activeSchoolId : null)
  return useMemo(() => wallClasses(lessons, new Map(data?.items.flatMap(({ sectionId, gradeLevel }) => (gradeLevel ? [[sectionId, gradeLevel] as const] : []))), grades.map((grade) => grade.code)), [lessons, data, grades])
}

/** A teacher's lessons on one day, with whether each class's attendance is in. */
export function useTeacherLessons(date: string, now: number, on: boolean): Reading & { lessons: SchoolLesson[] } {
  const { activeSchoolId } = useShell()
  const read = useTimetable(activeSchoolId, { mine: true }, date, { canRead: on })
  const lessons = useMemo(() => (read.data ? schoolLessons(read.data, now) : NO_LESSONS), [read.data, now])
  return { lessons, isLoading: on && read.state === 'loading', isError: read.state === 'failed', retry: read.refetch }
}
