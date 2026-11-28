/**
 * A school's year in the shape the calendar components take (SS15–SS17):
 * terms (from grading periods, with their exam windows), holidays and events
 * (from the year's calendar dates), and the year's counts (from the calendar
 * summary). The server owns all of it; this only reshapes and counts.
 */
import { useQuery } from '@tanstack/react-query'
import { academicYearLabel, localDigits } from '@edforge/date-utils'
import { tenantService } from '@/services/tenant.service'
import { getCalendarDates } from '@/services/calendar.service'
import { calendarKeys, useCalendarStats } from '@/hooks/useCalendar'
import { termColor, type CalendarMark, type CalendarSystem, type CalendarTerm } from '@/components/calendar'

/** School closed for students. */
const CLOSED = new Set(['holiday', 'student_holiday', 'break', 'weather_day', 'non_instructional_day', 'teacher_only', 'in_service'])
/** School open, something on. Exam days come from the terms, regular days aren't marked. */
const OPEN = new Set(['school_program', 'conference_day', 'graduation', 'monthly_test', 'early_release', 'late_start', 'make_up_day', 'other'])

export interface CalendarDateLike {
  date: string
  isHoliday?: boolean
  isWeekend?: boolean
  calendarEvents?: { eventType: string; description?: string }[]
}

export interface PeriodLike {
  id: string
  name: string
  sequence?: number
  startDate: string
  endDate: string
  examStartDate?: string
  examEndDate?: string
}

const day = (iso: string) => iso.slice(0, 10)
const nextDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
}

/** Terms in order, one crayon each (teal, blue, violet, orange), with their exam windows. */
export function termsFromPeriods(periods: readonly PeriodLike[]): CalendarTerm[] {
  return [...periods]
    .sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0) || a.startDate.localeCompare(b.startDate))
    .map((p, i) => ({
      id: p.id,
      name: p.name,
      start: day(p.startDate),
      end: day(p.endDate),
      color: termColor(i),
      exams: p.examStartDate && p.examEndDate ? [{ start: day(p.examStartDate), end: day(p.examEndDate) }] : [],
    }))
}

/**
 * Holidays (school closed) and events (school open) from the year's dates.
 * Weekends aren't marked. Back-to-back days with the same name and kind
 * become one mark with an end day.
 */
export function marksFromDates(dates: readonly CalendarDateLike[], unnamed: { holiday: string; event: string }): CalendarMark[] {
  const singles: CalendarMark[] = []
  for (const d of [...dates].sort((a, b) => a.date.localeCompare(b.date))) {
    if (d.isWeekend && !d.calendarEvents?.length) continue
    const events = d.calendarEvents ?? []
    const closed = events.find((e) => CLOSED.has(e.eventType)) ?? (d.isHoliday && !d.isWeekend ? { eventType: 'holiday', description: undefined } : undefined)
    if (closed) {
      singles.push({ id: `h-${day(d.date)}`, kind: 'holiday', name: closed.description?.trim() || unnamed.holiday, start: day(d.date) })
      continue
    }
    const open = events.find((e) => OPEN.has(e.eventType))
    if (open) singles.push({ id: `e-${day(d.date)}`, kind: 'event', name: open.description?.trim() || unnamed.event, start: day(d.date) })
  }
  const merged: CalendarMark[] = []
  for (const m of singles) {
    const last = merged[merged.length - 1]
    if (last && last.kind === m.kind && last.name === m.name && nextDay(last.end ?? last.start) === m.start) last.end = m.start
    else merged.push({ ...m })
  }
  return merged
}

/** Whole weeks of exams across the terms, rounded up per window. */
export function examWeeks(terms: readonly CalendarTerm[]): number {
  let weeks = 0
  for (const t of terms) {
    for (const e of t.exams ?? []) {
      const days = Math.round((Date.parse(e.end) - Date.parse(e.start)) / 86_400_000) + 1
      if (days > 0) weeks += Math.ceil(days / 7)
    }
  }
  return weeks
}

/** The term today falls in: its 1-based number, or null outside every term. */
export function termNumberOn(terms: readonly CalendarTerm[], today: string): number | null {
  const i = terms.findIndex((t) => t.start <= today && today <= t.end)
  return i === -1 ? null : i + 1
}

export interface YearLike {
  id?: string
  yearId?: string
  name?: string
  status?: string
  isCurrent?: boolean
  startDate?: string
  endDate?: string
}

/** The year a school page shows: the open one, else the current, else the first. */
export function shownYear<T extends YearLike>(years: readonly T[]): T | null {
  return years.find((y) => y.status === 'active') ?? years.find((y) => y.isCurrent) ?? years[0] ?? null
}

/** "School year 2083" — never a generated slug. */
export function yearTitle(year: YearLike | null, calendar: CalendarSystem, t: (k: string, o?: Record<string, unknown>) => string, language = 'en'): string {
  if (!year) return ''
  const label = academicYearLabel(year, calendar) || year.name || ''
  return t('schoolYearPage.yearTitle', { year: localDigits(label, language) })
}

/** Everything a school page needs about its shown year; each part loads on its own. */
export function useSchoolYearData(schoolId: string | null, calendar: CalendarSystem, unnamed: { holiday: string; event: string }) {
  const years = useQuery({
    queryKey: ['academicYears', schoolId],
    queryFn: () => tenantService.getAcademicYears(schoolId!),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
  })
  const list = (Array.isArray(years.data) ? years.data : []) as YearLike[]
  const year = shownYear(list)
  const yearId = year?.yearId || year?.id || ''
  const periods = useQuery({
    queryKey: ['grading-periods', schoolId, yearId],
    queryFn: () => tenantService.getGradingPeriods(schoolId!, yearId),
    enabled: !!schoolId && !!yearId,
    staleTime: 5 * 60 * 1000,
  })
  const dates = useQuery({
    // Under calendarKeys.dates so a rebuild, a day edit or a block change refreshes the marks.
    queryKey: [...calendarKeys.dates(schoolId ?? ''), 'year-marks', yearId],
    queryFn: () => getCalendarDates(schoolId!, { academicYearId: yearId, limit: 400 }),
    enabled: !!schoolId && !!yearId,
    staleTime: 5 * 60 * 1000,
  })
  const stats = useCalendarStats(schoolId ?? '', yearId, !!schoolId && !!yearId)
  const terms = termsFromPeriods((Array.isArray(periods.data) ? periods.data : []) as PeriodLike[])
  const items = ((dates.data as { items?: CalendarDateLike[] } | undefined)?.items ?? []) as CalendarDateLike[]
  return {
    years: list,
    year,
    yearId,
    terms,
    marks: marksFromDates(items, unnamed),
    stats: stats.data as { instructionalDays?: number; holidays?: number; instructionalDaysRemaining?: number; totalDays?: number } | undefined,
    isLoading: years.isLoading || periods.isLoading,
    error: years.error ?? periods.error ?? null,
    calendar,
  }
}
