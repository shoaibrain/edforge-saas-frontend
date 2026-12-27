/**
 * Parent Portal — Child's Grades Page (v2)
 *
 * Rewritten securely using prototype DOM scoping (.fp-) to avoid
 * conflicting with generic layouts.
 */

import { PortalLoadFailed } from '../portal-shared/PortalLoadFailed'
import { useState, useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Link } from '@tanstack/react-router'
import { ErrorState, WidgetErrorBoundaryV2 } from '@edforge/ui'
import { useAppStore } from '../../stores/app.store'
import { useShell } from '../../lib/shell-context'
import { useParentPortal } from './ParentPortalLayout'
import { usePortalStudentGrades } from '../../hooks/usePortalStudentGrades'
import { usePortalCurrentAcademicYear, usePortalGradingPeriods } from '../../hooks/usePortalCurrentAcademicYear'
import { usePortalGradingPolicy } from '../../hooks/usePortalGradingPolicy'
import { usePublishedCards } from '../../hooks/usePortalScores'
import { NoActiveChild } from '../portal-shared/NoActiveChild'
import { TermSwitcher } from '../portal-shared/TermSwitcher'
import { GpaHeroSection } from '../portal-shared/GpaHeroSection'
import { SignalBanner, type SignalLevel } from '../portal-shared/SignalBanner'
import { GradedItemTimeline } from '../portal-shared/GradedItemTimeline'
import { PortalCourseCard, type PortalCourseCardCategory } from '../portal-shared/PortalCourseCard'

// ============================================================================
// COMPONENT
// ============================================================================

export default function ParentGradesPage() {
  const { t } = useTranslation('portal')
  const { activeChild } = useParentPortal()
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const { activeSchoolYear } = useShell()

  const [activeTerm, setActiveTerm] = useState<string | null>(null)

  const studentId = activeChild?.studentId ?? ''
  const schoolId = activeSchoolId ?? activeChild?.schoolId ?? ''

  const { data: yearData } = usePortalCurrentAcademicYear(schoolId)
  const yearId = activeSchoolYear?.id ?? yearData?.id ?? ''
  const { data: periods } = usePortalGradingPeriods(schoolId, yearId)
  const { data: gradesData, isLoading: gradesLoading, isError: gradesError, refetch: refetchGrades } = usePortalStudentGrades(
    studentId,
    schoolId,
    { academicYearId: yearId, termId: activeTerm ?? undefined }
  )
  const { data: policies } = usePortalGradingPolicy(schoolId)
  const cards = usePublishedCards(studentId, schoolId)
  const card = cards.data?.items[0]
  // "No grades yet" stays off while the report cards are unread, and beside a published one.
  // Where the school has not opened them (`null`) it still speaks for the term's grades.
  const quiet = !gradesLoading && !gradesData?.grades?.length && (cards.data === undefined || !!card)

  const signalLevel = useMemo((): SignalLevel | null => {
    if (!gradesData?.grades || gradesData.grades.length === 0) return null
    const hasF = gradesData.grades.some((g) => g.letterGrade?.startsWith('F'))
    const hasD = gradesData.grades.some((g) => g.letterGrade?.startsWith('D'))
    if (hasF) return 'concern'
    if (hasD) return 'attention'
    return 'good'
  }, [gradesData])

  const categoryMap = useMemo(() => {
    const defaultPolicy = policies?.find((p) => p.isDefault) ?? policies?.[0]
    if (!defaultPolicy?.categoryWeights) return null
    const map = new Map<string, { name: string; weight: number }>()
    for (const cw of defaultPolicy.categoryWeights) {
      map.set(cw.categoryId, { name: cw.categoryName, weight: cw.weight })
    }
    return map
  }, [policies])

  if (!activeChild) return <NoActiveChild />

  const cardTitle = (term: string | undefined) =>
    term ? t('myScores.cardTitle', { term }) : t('myScores.card')

  return (
    <div className="fp-content">
      {/* Page header */}
      <div className="fp-page-head">
        <div>
          <div className="fp-page-eyebrow">Progress report</div>
          <h1 className="fp-page-title">
            {activeChild.firstName}'s <em>progress.</em>
          </h1>
          <p className="fp-page-sub">
            A running view of how {activeChild.firstName} is doing this term. Grades show here as teachers post them, and can change until the report card.
          </p>
        </div>
        <TermSwitcher
          periods={periods}
          activePeriodId={activeTerm}
          onChange={setActiveTerm}
        />
      </div>

      {cards.isError && !cards.data ? (
        <ErrorState title={t('myScores.cardsError')} size="card" onRetry={() => void cards.refetch()} />
      ) : card ? (
        <section className="fp-section">
          <Link
            className="fp-section-link"
            to="/parent-portal/grades"
            search={{ view: 'scores', child: studentId } as never}
          >
            {cardTitle(periods?.find((p) => p.id === card.termId)?.name)} →
          </Link>
        </section>
      ) : null}

      {gradesError && !gradesData ? (
        <PortalLoadFailed onRetry={() => void refetchGrades()} />
      ) : quiet ? null : (
        <>
        <WidgetErrorBoundaryV2>
          <GpaHeroSection
            data={gradesData}
            loading={gradesLoading}
            childName={activeChild.firstName}
          />
        </WidgetErrorBoundaryV2>

        <SignalBanner level={signalLevel} />

        <WidgetErrorBoundaryV2>
          <CourseGridSection
            grades={gradesData?.grades}
            loading={gradesLoading}
            categoryMap={categoryMap}
          />
        </WidgetErrorBoundaryV2>

        <WidgetErrorBoundaryV2>
          <GradedItemTimeline
            grades={gradesData?.grades}
            loading={gradesLoading}
          />
        </WidgetErrorBoundaryV2>
        </>
      )}
    </div>
  )
}

// ============================================================================
// COURSE GRID (Scrubbed of generic @edforge/ui for strict scoping)
// ============================================================================

function CourseGridSection({
  grades,
  loading,
  categoryMap,
}: {
  grades?: Array<{
    gradeId: string
    courseName?: string
    courseId: string
    letterGrade?: string
    numericGrade?: number | null
    gpaPoints?: number
    isFinal: boolean
    teacherId: string
    categoryGrades?: Array<{
      categoryId: string
      categoryName: string
      weight: number
      percentage: number
    }>
  }>
  loading?: boolean
  categoryMap?: Map<string, { name: string; weight: number }> | null
}) {
  const { t } = useTranslation('portal')

  if (loading) {
    return (
      <section className="fp-section">
        <div className="fp-section-head">
          <h2 className="fp-section-title">Course by course</h2>
        </div>
        <div className="fp-course-grid">
          {Array.from({ length: 2 }).map((_, i) => (
            <div
              key={i}
              className="fp-course"
              // allow-presentation-style: the family portal's own palette
              style={{ background: 'var(--fp-paper-2)', minHeight: '200px' }}
            />
          ))}
        </div>
      </section>
    )
  }

  if (!grades || grades.length === 0) {
    return (
      <section className="fp-section">
        <div className="fp-section-head">
          <h2 className="fp-section-title">Course by course</h2>
        </div>
        <p
          // allow-presentation-style: the family portal's own palette
          style={{ color: 'var(--fp-ink-3)' }}>
          {t('grades.noGradesYet')}
        </p>
      </section>
    )
  }

  return (
    <section className="fp-section">
      <div className="fp-section-head">
        <h2 className="fp-section-title">Course by course</h2>
        <Link className="fp-section-link" to="/parent-portal/schedule">See schedule →</Link>
      </div>
      <div className="fp-course-grid">
        {grades.map((grade, idx) => {
          const categories: PortalCourseCardCategory[] = (grade.categoryGrades ?? []).map((cg) => ({
            name: cg.categoryName,
            weight: categoryMap?.get(cg.categoryId)?.weight ?? cg.weight,
            percentage: cg.percentage,
          }))

          // Alternate teacher colors based on index just for prototype visual mock if we don't have real avatars
          const tColor = idx % 2 === 0 ? 'ind' : 'ter';

          return (
            <PortalCourseCard
              key={grade.gradeId}
              courseName={grade.courseName ?? ''}
              letterGrade={grade.letterGrade}
              numericGrade={grade.numericGrade}
              teacherName="Course Teacher" // Stub, should map from ID
              teacherColor={tColor}
              categories={categories.length > 0 ? categories : undefined}
            />
          )
        })}
      </div>
    </section>
  )
}
