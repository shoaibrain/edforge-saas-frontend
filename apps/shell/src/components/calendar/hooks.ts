/**
 * The calendar's data for its page: what is on, the bell, the person's own
 * lessons, the term and the school's week. Each hook works out who is looking
 * from the signed-in person and the chosen school.
 */
import { useMemo } from 'react'
import { keepPreviousData, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useAcadFlag, usePersonas } from '@edforge/abac'
import type { TimetableOccurrenceDto } from '@aibrains/shared-types'
import { createCalendarEngine, createKindRegistry, type BellPeriod, type CalendarEngine, type CalendarRange, type CalendarRead, type KindRegistry, type LayerId } from '@edforge/ui'
import { useClassPeriods } from '../../hooks/useClassPeriods'
import { useShiftProfile } from '../../hooks/useShiftProfile'
import { useSettings, useShell } from '../../lib/shell-context'
import { getTimetableRange } from '../../services/timetable.service'
import { closuresOf, type Shut } from './data/closures'
import { examsOf, examTermsOf, examWindowsOf, type ExamDates } from './data/exams'
import { calendarFeeds } from './data/feeds'
import { bellOf, ownLessons, type OwnLesson } from './data/lessons'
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
}

/** `kinds` draws the items, so the page and the feeds agree on every mark. `isError` is for a calendar nothing answered for; one layer that could not be read is `unavailable` in `read.layers`. */
export function useCalendarRead(range: CalendarRange, { hidden = NOTHING_HIDDEN, find = '' }: CalendarReadOptions = {}): Reading & { read: CalendarRead | undefined; kinds: KindRegistry } {
  const client = useQueryClient()
  const { activeSchoolId: schoolId } = useShell()
  const personas = usePersonas()
  const query = useQuery({
    queryKey: ['calendar', 'items', schoolId, personas, range.from, range.to, [...hidden].sort(), find.trim()],
    queryFn: ({ signal }) => engineOf(client).read(range, { schoolId: schoolId!, personas }, { hidden, find, signal }),
    enabled: !!schoolId && personas.length > 0,
    staleTime: FIVE_MINUTES,
    refetchOnWindowFocus: false,
    // Typing in Find or hiding a layer keeps what is on screen until the answer is here; another school or another week never does.
    placeholderData: (last, before) => (before && before.queryKey[2] === schoolId && before.queryKey[4] === range.from && before.queryKey[5] === range.to ? keepPreviousData(last) : undefined),
  })
  const read = query.data
  return { read, kinds, isLoading: query.isPending, isError: query.isError || (!!read && read.failed.length > 0 && read.layers.every((layer) => layer.absent || layer.unavailable)), retry: () => void query.refetch() }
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
  const on = useAcadFlag('acadSectionsSetup')
  const query = useQuery({
    queryKey: ['calendar', 'own-lessons', activeSchoolId, range.from, range.to],
    queryFn: () => everyMeeting(activeSchoolId!, range),
    enabled: on && !!activeSchoolId && (personas.includes('teacher') || personas.includes('student')),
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

/** What the Month, Term and Year draw their marks from; undefined with no current year. */
export function useSchoolDates(): Reading & { dates: SchoolYearDates | undefined } {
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
  return { dates, ...reading(query) }
}
