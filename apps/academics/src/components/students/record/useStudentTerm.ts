import { useMemo } from 'react'
import { usePermission } from '@edforge/abac'
import { useSchoolDate } from '@edforge/date-utils'
import { useCurrentAcademicYear, useGradingPeriods } from '../../../hooks'
import { useStudentAttendance } from '../../../hooks/useAttendance'
import { useSchoolCalendarRange } from '../../../hooks/useDayStatus'
import { monthsOfYear, type SchoolMonth } from '../../../lib/school/calendar'
import { absences, markedDays, stripMonths, termCounts, type MarkedDay, type StripMonth, type TermCounts, type TermLedgerDay } from '../../../lib/school/student-term'

export interface StudentTerm {
  canView: boolean
  loading: boolean
  error: boolean
  /** The term's first and last day, and today clipped to it. */
  from: string
  to: string
  upTo: string
  termName: string | null
  months: SchoolMonth[]
  strip: StripMonth[]
  days: ReadonlyMap<string, MarkedDay>
  counts: TermCounts
  absences: MarkedDay[]
  /** The school-calendar ledger for the term; null when it can't be read. */
  ledger: ReadonlyMap<string, TermLedgerDay> | null
}

interface Period {
  name?: string
  startDate?: string
  endDate?: string
}

/** The term holding today; else the last one begun; else the year so far. */
function pickTerm(periods: readonly Period[] | undefined, today: string, yearStart?: string, yearEnd?: string): { from: string; to: string; name: string | null } | null {
  const dated = (periods ?? []).filter((p): p is Required<Pick<Period, 'startDate' | 'endDate'>> & Period => !!p.startDate && !!p.endDate)
  const now = dated.find((p) => p.startDate.slice(0, 10) <= today && today <= p.endDate.slice(0, 10))
  const begun = now ?? [...dated].filter((p) => p.startDate.slice(0, 10) <= today).sort((a, b) => b.startDate.localeCompare(a.startDate))[0]
  if (begun) return { from: begun.startDate.slice(0, 10), to: begun.endDate.slice(0, 10), name: begun.name ?? null }
  if (yearStart && yearStart.slice(0, 10) <= today) return { from: yearStart.slice(0, 10), to: (yearEnd ?? today).slice(0, 10), name: null }
  return null
}

export function useStudentTerm(studentId: string, schoolId: string, yearId: string | undefined): StudentTerm {
  const { today, calendar } = useSchoolDate()
  const canView = !!usePermission('view', 'attendance', schoolId)
  const current = useCurrentAcademicYear(schoolId, !!schoolId)
  const year = yearId || current.data?.yearId || ''
  const periods = useGradingPeriods(schoolId, year, !!schoolId && !!year)
  const term = useMemo(
    () => (current.isLoading || periods.isLoading ? null : pickTerm(periods.data as Period[] | undefined, today, current.data?.startDate, current.data?.endDate)),
    [current.isLoading, current.data, periods.isLoading, periods.data, today],
  )
  const from = term?.from ?? ''
  const to = term?.to ?? ''
  const upTo = to && to < today ? to : today
  const records = useStudentAttendance({ studentId, schoolId, startDate: from, endDate: upTo, enabled: canView && !!term })
  const ledger = useSchoolCalendarRange(schoolId, from, to, canView && !!term)

  return useMemo(() => {
    const months = term ? monthsOfYear(from, to, calendar) : []
    const days = markedDays(Array.isArray(records.data) ? records.data : undefined, from, upTo)
    const known = !!ledger.data && ledger.data.size > 0
    return {
      canView,
      loading: canView && (current.isLoading || periods.isLoading || (!!term && (records.isLoading || ledger.isLoading))),
      error: records.isError,
      from,
      to,
      upTo,
      termName: term?.name ?? null,
      months,
      strip: stripMonths(months, { from, to, today, days, ledger: known ? ledger.data! : null }),
      ledger: known ? ledger.data! : null,
      days,
      counts: termCounts(days),
      absences: absences(days),
    }
  }, [term, from, to, upTo, calendar, records.data, records.isLoading, records.isError, ledger.data, ledger.isLoading, canView, current.isLoading, periods.isLoading, today])
}
