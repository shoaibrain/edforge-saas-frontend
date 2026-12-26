/**
 * What every wave-4 exam page needs: the school, the current year and its
 * terms, the workspace calendar and today, the exam pattern, the school's
 * grade codes, the default grading policy and the person's exam permissions.
 */
import { useMemo } from 'react'
import { usePermissionCheck } from '@edforge/abac'
import { useSchoolDate } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import type { Read } from '@edforge/ui'
import { useActiveSchoolId } from '../stores/app.store'
import { useCurrentAcademicYear, useGradingPeriods, useSchoolProfile } from './useSchool'
import { useEnrollmentSummary } from './useEnrollments'
import { useExamPattern } from './useExams'
import { useDefaultGradingPolicy } from './useGrades'
import { useYearLabel } from './useYearLabel'
import { toTerms } from '../lib/exams/dates'
import { examGradeChoices } from '../lib/exams/grades'
import type { ExamPermissions } from '../lib/exams/abilities'
import { failedReads } from '../lib/exams/reads'

export function useExamPermissions(schoolId: string): ExamPermissions {
  const can = usePermissionCheck()
  return useMemo(
    () => ({
      view: can({ action: 'view', resource: 'exams', schoolId }),
      create: can({ action: 'create', resource: 'exams', schoolId }),
      edit: can({ action: 'edit', resource: 'exams', schoolId }),
      transition: can({ action: 'manage', resource: 'exams', schoolId }),
      delete: can({ action: 'delete', resource: 'exams', schoolId }),
      enterMarks: can({ action: 'edit', resource: 'exam-scores', schoolId }),
      viewCards: can({ action: 'view', resource: 'result-cards', schoolId }),
      editCards: can({ action: 'edit', resource: 'result-cards', schoolId }),
      publishCards: can({ action: 'approve', resource: 'result-cards', schoolId }),
    }),
    [can, schoolId],
  )
}

export interface SchoolShiftInfo {
  name?: string
  startTime?: string
  endTime?: string
  gradeLevels?: string[]
}

export function useExamsContext() {
  const schoolId = useActiveSchoolId() || ''
  const { i18n } = useTranslation()
  const lang: 'en' | 'ne' = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const { today, calendar } = useSchoolDate()
  const yearQuery = useCurrentAcademicYear(schoolId, !!schoolId)
  const year = yearQuery.data
  const academicYearId = year?.yearId ?? ''
  const yearLabel = useYearLabel()(year)
  const periods = useGradingPeriods(schoolId, academicYearId, !!academicYearId)
  const terms = useMemo(() => toTerms(periods.data), [periods.data])
  const perms = useExamPermissions(schoolId)
  const pattern = useExamPattern(schoolId, !!schoolId && perms.view)
  const profile = useSchoolProfile(schoolId || null)
  const enrollmentSummary = useEnrollmentSummary({ schoolId, yearId: academicYearId, enabled: !!schoolId && !!academicYearId && perms.view })
  const enabledGrades = profile.data?.enabledGradeLevels as string[] | undefined
  const gradeChoices = useMemo(() => examGradeChoices(enabledGrades), [enabledGrades])
  const policy = useDefaultGradingPolicy(schoolId, !!schoolId && perms.view)
  const gradeLabel = useMemo(() => {
    const map = new Map(gradeChoices.map((g) => [g.value, g.label]))
    return (code: string) => map.get(code) ?? code
  }, [gradeChoices])
  const studentsByGrade = useMemo(() => enrollmentSummary.data?.byGradeLevel ?? null, [enrollmentSummary.data?.byGradeLevel])
  const shifts = useMemo(
    () => ((profile.data as { shifts?: SchoolShiftInfo[] } | undefined)?.shifts ?? []),
    [profile.data],
  )

  return {
    schoolId,
    /** What the exam pages are built from; only the switched-on reads. */
    reads: [yearQuery, ...(academicYearId ? [periods] : []), ...(schoolId && perms.view ? [pattern] : []), profile] as Read[],
    yearFailed: failedReads([yearQuery]).length > 0,
    lang,
    today,
    calendar,
    bs: calendar === 'bikram_sambat',
    year,
    yearLoading: yearQuery.isLoading,
    academicYearId,
    yearLabel,
    terms,
    termsLoading: periods.isLoading,
    perms,
    pattern: pattern.data?.examPattern ?? [],
    archetype: pattern.data?.archetype ?? null,
    patternLoading: pattern.isLoading,
    gradeChoices,
    gradesLoading: profile.isLoading,
    gradeOrder: gradeChoices.map((g) => g.value),
    gradeLabel,
    studentsByGrade,
    shifts,
    policy: policy.policy,
    scheme: policy.scheme,
    policyMissing: policy.missing,
  }
}

export type ExamsContext = ReturnType<typeof useExamsContext>
