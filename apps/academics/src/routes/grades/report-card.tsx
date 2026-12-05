/**
 * Student Report Card Page
 *
 * Displays a printable report card for a single student:
 * - Student info header
 * - Grading period selector
 * - Course grades table with letter grades, percentages, GPA points
 * - GPA summary (term, cumulative, weighted)
 * - Print-friendly layout with CSS @media print
 */

import { useCarriedName } from '@edforge/config/carried-name'
import { useState, useRef, useMemo } from 'react'
import {
  GraduationCap,
  Printer,
  ArrowLeft,
  BookOpen,
  Lock,
} from 'lucide-react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { UuidBadge } from '@edforge/archetype'
import { useActiveSchoolId } from '../../stores/app.store'
import { useCurrentAcademicYear, useGradingPeriods } from '../../hooks'
import { useStudentGrades } from '../../hooks/useGrades'
import { useYearLabel } from '../../hooks/useYearLabel'
import { NoCurrentAcademicYearEmptyState } from '../../components/common'
import { useAcademicsI18n } from '../../lib/i18n'

// ============================================================================
// HELPERS
// ============================================================================

/** A finite number, or null: the grades endpoint can omit an average, a GPA or a percentage (a course with no scores yet). */
function finiteOrNull(n: unknown): number | null {
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}

function getLetterGradeColor(grade: string | undefined): string {
  if (!grade) return 'text-[rgb(var(--text-tertiary))]'
  if (grade.startsWith('A')) return 'text-[rgb(var(--state-success-fg))]'
  if (grade.startsWith('B')) return 'text-[rgb(var(--state-info-fg))]'
  if (grade.startsWith('C')) return 'text-[rgb(var(--state-warning-fg))]'
  if (grade.startsWith('D')) return 'text-[rgb(var(--state-warning-fg))]'
  return 'text-[rgb(var(--state-danger-fg))]'
}

function getGpaBadge(gpa: number): { bg: string; text: string } {
  if (gpa >= 3.5) return { bg: 'bg-[rgb(var(--state-success-bg)/0.18)] dark:bg-[rgb(var(--state-success-fg)/0.2)]', text: 'text-[rgb(var(--state-success-fg))] ' }
  if (gpa >= 3.0) return { bg: 'bg-[rgb(var(--state-info-bg)/0.18)] dark:bg-[rgb(var(--state-info-fg))]/20', text: 'text-[rgb(var(--state-info-fg))] ' }
  if (gpa >= 2.0) return { bg: 'bg-[rgb(var(--state-warning-bg)/0.18)] dark:bg-[rgb(var(--state-warning-fg))]/20', text: 'text-[rgb(var(--state-warning-fg))]' }
  return { bg: 'bg-[rgb(var(--state-danger-bg)/0.18)] dark:bg-[rgb(var(--state-danger-fg)/0.2)]', text: 'text-[rgb(var(--state-danger-fg))] ' }
}

// ============================================================================
// COMPONENT
// ============================================================================

export function ReportCardPage() {
  const navigate = useNavigate()
  const { t, formatDate, formatDateTime, formatNumber } = useAcademicsI18n()
  const search = useSearch({ strict: false }) as { studentId?: string }
  const studentId = search.studentId || ''
  const studentName = useCarriedName() || t('tableHeaders.student')

  const schoolId = useActiveSchoolId() || ''
  const { data: currentYear } = useCurrentAcademicYear(schoolId)
  const yearName = useYearLabel()(currentYear)
  const { data: gradingPeriods } = useGradingPeriods(
    schoolId,
    currentYear?.yearId || '',
    !!currentYear?.yearId
  )

  const [selectedTermId, setSelectedTermId] = useState('')
  const printRef = useRef<HTMLDivElement>(null)

  const { data, isLoading } = useStudentGrades(
    studentId,
    {
      academicYearId: currentYear?.yearId,
      termId: selectedTermId || undefined,
    },
    !!studentId
  )

  const grades = useMemo(() => data?.grades ?? [], [data])

  // Compute GPA from grades if the endpoint doesn't return it
  // Each figure may be missing (no scores yet, an empty term): it shows "—"
  // rather than calling toFixed on undefined.
  const gpa = useMemo(() => {
    const points = grades.map((g) => finiteOrNull(g.gpaPoints)).filter((n): n is number => n !== null)
    const avg = points.length ? points.reduce((sum, n) => sum + n, 0) / points.length : null
    const pick = (n: unknown) => finiteOrNull(n) ?? avg
    const out = { termGpa: pick(data?.gpa?.termGpa), cumulativeGpa: pick(data?.gpa?.cumulativeGpa), weightedGpa: pick(data?.gpa?.weightedGpa) }
    return out.termGpa === null && out.cumulativeGpa === null && out.weightedGpa === null ? null : out
  }, [data, grades])
  const fixed = (n: unknown, digits: number) => {
    const v = finiteOrNull(n)
    return v === null ? '—' : formatNumber(Number(v.toFixed(digits)))
  }

  const handlePrint = () => {
    window.print()
  }

  if (!studentId) {
    return (
      <div className="py-16 text-center">
        <GraduationCap className="w-12 h-12 mx-auto text-text-tertiary mb-4" />
        <h4 className="text-lg font-medium text-text-primary mb-2">
          {t('gradesModule.reportCard.noStudentTitle')}
        </h4>
        <p className="text-text-secondary max-w-md mx-auto mb-4">
          {t('gradesModule.reportCard.noStudentDescription')}
        </p>
        <button
          type="button"
          onClick={() => navigate({ to: '/students' })}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[rgb(var(--action-secondary-fg))] hover:text-[rgb(var(--text-primary))] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          {t('gradesModule.reportCard.goToStudents')}
        </button>
      </div>
    )
  }

  // Sprint 1 / Ticket 1.5: report cards require a current AY (grades are
  // queried by `academicYearId`). Without one, the rendered card would show
  // an empty term-selector and no grades — confusing for the operator
  // versus a clear "configure AY" prompt.
  if (!currentYear?.yearId) {
    return (
      <div className="p-6">
        <NoCurrentAcademicYearEmptyState
          variant="subtle"
          secondaryMessage={t('gradesModule.reportCard.setAcademicYear')}
        />
      </div>
    )
  }

  return (
    <div className="min-h-full">
      {/* Screen-only Header */}
      <div className="print:hidden border-b border-border-secondary bg-surface-secondary/50 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => navigate({ to: '/classrooms', search: { tab: 'gradebook' } })}
              className="p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-hover transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-xl font-bold text-text-primary">
                {t('gradesModule.reportCard.title')}
              </h1>
              <p className="text-sm text-text-secondary">{studentName}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {gradingPeriods && gradingPeriods.length > 0 && (
              <select
                value={selectedTermId}
                onChange={(e) => setSelectedTermId(e.target.value)}
                className="px-3 py-2 bg-surface-secondary border border-border-secondary rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)]"
              >
                <option value="">{t('gradesModule.reportCard.allTerms')}</option>
                {gradingPeriods.map((gp) => {
                  const id = gp.termId ?? gp.periodId ?? ''
                  return (
                    <option key={id} value={id}>
                      {gp.name}
                    </option>
                  )
                })}
              </select>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-[rgb(var(--action-primary-fg))] bg-[rgb(var(--action-primary-bg))] hover:bg-[rgb(var(--action-primary-bg-hover))] rounded-lg transition-colors"
            >
              <Printer className="w-4 h-4" />
              {t('gradesModule.reportCard.print')}
            </button>
          </div>
        </div>
      </div>

      {/* Printable Content */}
      <div ref={printRef} className="px-6 py-6 max-w-4xl mx-auto print:px-0 print:py-0 print:max-w-none">
        {/* Print Header (only visible when printing) */}
        <div className="hidden print:block mb-8 border-b-2 border-[rgb(var(--text-primary))] pb-4">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-[rgb(var(--text-primary))]">{t('gradesModule.reportCard.printTitle')}</h1>
            <p className="text-[rgb(var(--text-tertiary))] mt-1">
              {yearName || t('gradesModule.reportCard.academicYearFallback')}{selectedTermId ? ` - ${gradingPeriods?.find((gp) => (gp.termId ?? gp.periodId) === selectedTermId)?.name || t('gradesModule.reportCard.termFallback')}` : ''}
            </p>
          </div>
          <div className="mt-4 flex justify-between text-sm text-[rgb(var(--text-secondary))]">
            <div>
              <strong>{t('gradesModule.reportCard.student')}</strong> {studentName}
            </div>
            <div>
              <strong>{t('gradesModule.reportCard.date')}</strong> {formatDate(new Date())}
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-4 print:hidden">
            <div className="grid grid-cols-3 gap-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-24 bg-surface-secondary rounded-xl animate-pulse" />
              ))}
            </div>
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-16 bg-surface-secondary rounded-lg animate-pulse" />
            ))}
          </div>
        ) : grades.length === 0 ? (
          <div className="py-12 text-center">
            <GraduationCap className="w-10 h-10 mx-auto text-text-tertiary mb-3 print:hidden" />
            <h4 className="text-sm font-medium text-text-primary mb-1">
              {t('gradesModule.reportCard.noGradesTitle')}
            </h4>
            <p className="text-xs text-text-tertiary max-w-xs mx-auto">
              {t('gradesModule.reportCard.noGradesDescription')}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* GPA Summary */}
            {gpa && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 print:grid-cols-3">
                <div className="bg-surface-secondary rounded-xl border border-border-secondary p-4 text-center print:border print:border-[rgb(var(--border-primary))] print:rounded print:bg-[rgb(var(--background-tertiary))]">
                  <p className="text-xs text-text-tertiary mb-1 print:text-[rgb(var(--text-tertiary))]">{t('gradesModule.reportCard.termGpa')}</p>
                  <p className={`text-2xl font-bold ${(gpa.termGpa === null ? 'text-text-tertiary' : getGpaBadge(gpa.termGpa).text)} print:text-[rgb(var(--text-primary))]`}>
                    {fixed(gpa.termGpa, 2)}
                  </p>
                </div>
                <div className="bg-surface-secondary rounded-xl border border-border-secondary p-4 text-center print:border print:border-[rgb(var(--border-primary))] print:rounded print:bg-[rgb(var(--background-tertiary))]">
                  <p className="text-xs text-text-tertiary mb-1 print:text-[rgb(var(--text-tertiary))]">{t('gradesModule.reportCard.cumulativeGpa')}</p>
                  <p className={`text-2xl font-bold ${(gpa.cumulativeGpa === null ? 'text-text-tertiary' : getGpaBadge(gpa.cumulativeGpa).text)} print:text-[rgb(var(--text-primary))]`}>
                    {fixed(gpa.cumulativeGpa, 2)}
                  </p>
                </div>
                <div className="bg-surface-secondary rounded-xl border border-border-secondary p-4 text-center print:border print:border-[rgb(var(--border-primary))] print:rounded print:bg-[rgb(var(--background-tertiary))]">
                  <p className="text-xs text-text-tertiary mb-1 print:text-[rgb(var(--text-tertiary))]">{t('gradesModule.reportCard.weightedGpa')}</p>
                  <p className={`text-2xl font-bold ${(gpa.weightedGpa === null ? 'text-text-tertiary' : getGpaBadge(gpa.weightedGpa).text)} print:text-[rgb(var(--text-primary))]`}>
                    {fixed(gpa.weightedGpa, 2)}
                  </p>
                </div>
              </div>
            )}

            {/* Course Grades Table */}
            <div className="rounded-xl border border-border-secondary overflow-hidden print:rounded print:border-[rgb(var(--border-primary))]">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-surface-secondary print:bg-[rgb(var(--background-tertiary))]">
                    <th className="px-4 py-3 text-left font-semibold text-text-primary print:text-[rgb(var(--text-primary))]">{t('gradesModule.reportCard.course')}</th>
                    <th className="px-4 py-3 text-center font-medium text-text-secondary print:text-[rgb(var(--text-secondary))]">{t('gradesModule.reportCard.assignments')}</th>
                    <th className="px-4 py-3 text-center font-medium text-text-secondary print:text-[rgb(var(--text-secondary))]">{t('gradesModule.reportCard.numeric')}</th>
                    <th className="px-4 py-3 text-center font-medium text-text-secondary print:text-[rgb(var(--text-secondary))]">{t('gradesModule.reportCard.letter')}</th>
                    <th className="px-4 py-3 text-center font-medium text-text-secondary print:text-[rgb(var(--text-secondary))]">{t('gradesModule.reportCard.gpaPoints')}</th>
                    <th className="px-4 py-3 text-center font-medium text-text-secondary print:text-[rgb(var(--text-secondary))]">{t('gradesModule.reportCard.status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-secondary print:divide-gray-200">
                  {grades.map((grade) => (
                    <tr key={grade.gradeId} className="hover:bg-surface-secondary/50 transition-colors print:hover:bg-transparent">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <BookOpen className="w-4 h-4 text-text-tertiary print:hidden" />
                          <span className="font-medium text-text-primary print:text-[rgb(var(--text-primary))]">
                            {grade.courseName || <UuidBadge value={grade.courseId} />}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center text-text-secondary print:text-[rgb(var(--text-tertiary))]">
                        {formatNumber(grade.assignments?.length ?? 0)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="font-semibold text-text-primary print:text-[rgb(var(--text-primary))]">
                          {finiteOrNull(grade.numericGrade) === null ? '—' : `${fixed(grade.numericGrade, 1)}%`}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`font-bold text-lg ${getLetterGradeColor(grade.letterGrade)} print:text-[rgb(var(--text-primary))]`}>
                          {grade.letterGrade || '—'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center text-text-secondary print:text-[rgb(var(--text-tertiary))]">
                        {fixed(grade.gpaPoints, 1)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {grade.isFinal ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium text-[rgb(var(--state-success-fg))] bg-[rgb(var(--state-success-bg)/0.18)] dark:bg-[rgb(var(--state-success-fg)/0.2)]  rounded-full print:text-[rgb(var(--text-secondary))] print:bg-[rgb(var(--background-tertiary))]">
                            <Lock className="w-3 h-3 print:hidden" />
                            {t('gradesModule.reportCard.final')}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 text-xs font-medium text-amber-700 bg-[rgb(var(--state-warning-bg)/0.18)] dark:bg-[rgb(var(--state-warning-fg))]/20 dark:text-amber-400 rounded-full print:text-[rgb(var(--text-tertiary))] print:bg-[rgb(var(--background-tertiary))]">
                            {t('gradesModule.reportCard.inProgress')}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Print Footer */}
            <div className="hidden print:block mt-8 pt-4 border-t border-[rgb(var(--border-primary))] text-xs text-[rgb(var(--text-tertiary))] text-center">
              {t('gradesModule.reportCard.generated', { dateTime: formatDateTime(new Date()) })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default ReportCardPage
