/**
 * The morning's reads for the notes page: who is absent, which classes haven't
 * finished attendance, and the classes' names. A read that fails says so; it
 * never turns into "everyone is in school".
 */
import { useMemo } from 'react'
import { useSchoolAbsences, useSchoolDay, useSectionsSummary } from '@edforge/api-client/hooks'
import { useHomeAcademicYear } from '../../../hooks/useHomeData'

export function useAbsenceDay(schoolId: string, date: string, { mine }: { mine: boolean }) {
  const year = useHomeAcademicYear(schoolId)
  const yearId = year.data?.yearId
  const absences = useSchoolAbsences(schoolId, date)
  const classes = useSectionsSummary(schoolId, { date, mine })
  const day = useSchoolDay(schoolId, yearId, date, { canRead: !mine && !!yearId })
  const completion = day.data?.sectionCompletion
  const waiting = useMemo(
    () => (completion && !completion.unavailable ? completion.sections.filter((s) => (s.expected ?? s.keepsDailyRegister) !== false && !s.isComplete).map((s) => s.sectionId) : null),
    [completion],
  )
  const failed = absences.state === 'failed' || absences.state === 'missing'
  return {
    loading: absences.state === 'loading' || classes.state === 'loading' || (!mine && (year.isLoading || (!!yearId && day.state === 'loading'))),
    failed,
    refused: absences.state === 'refused',
    stale: absences.stale,
    records: absences.data?.items,
    readAt: absences.data?.readAt,
    classes: classes.data?.items,
    /** Null when the classes' attendance couldn't be read: the page then can't say all are in. */
    waiting,
    retry: () => {
      absences.refetch()
      classes.refetch()
      day.refetch()
    },
  }
}
