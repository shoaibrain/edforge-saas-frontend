/**
 * EnrollmentTab Component
 *
 * The current enrollment, then every enrollment of the student across years
 * and schools (EnrollmentHistoryPanel).
 */

import {
  GraduationCap,
  Calendar,
  Clock,
  CheckCircle2,
  Plus,
  BookOpen,
  Shuffle,
} from 'lucide-react'
import { Button } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useSchoolDate } from '@edforge/date-utils'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { EnrollmentHistoryPanel } from './EnrollmentHistoryPanel'

// ============================================================================
// TYPES
// ============================================================================

export interface EnrollmentTabProps {
  student: StudentProfileResponseDto
  onEnroll?: () => void
  onAddToSection?: () => void
  onChangeSection?: () => void
}

type CurrentEnrollment = NonNullable<StudentProfileResponseDto['currentEnrollment']>

// ============================================================================
// CURRENT ENROLLMENT
// ============================================================================

function CurrentEnrollmentSection({ enrollment }: { enrollment: CurrentEnrollment }) {
  const { t } = useTranslation('academics')
  const schoolDate = useSchoolDate()
  const yearLabel = useYearLabel()

  return (
    <div className="mb-8">
      <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2 mb-4">
        <CheckCircle2 className="w-4 h-4 text-[rgb(var(--state-success-fg))]" />
        {t('sections.currentEnrollment')}
      </h3>
      <div className="p-5 rounded-xl bg-[rgb(var(--state-success-fg)/0.05)] border border-[rgb(var(--state-success-border))]/15">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div>
            <p className="text-xs font-medium text-text-tertiary uppercase tracking-wide mb-1">{t('fields.gradeLevel')}</p>
            <p className="text-lg font-semibold text-text-primary">{t('gradeLabel', { level: enrollment.gradeLevel })}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-text-tertiary uppercase tracking-wide mb-1">{t('tableHeaders.academicYear')}</p>
            <p className="text-sm text-text-primary flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-text-tertiary" />
              {yearLabel({ name: enrollment.academicYearName }) || '—'}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-text-tertiary uppercase tracking-wide mb-1">{t('tableHeaders.entryDate')}</p>
            <p className="text-sm text-text-primary flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-text-tertiary" />
              {schoolDate.format(enrollment.enrollmentDate, 'long', { secondary: true })}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export function EnrollmentTab({ student, onEnroll, onAddToSection, onChangeSection }: EnrollmentTabProps) {
  const { t } = useTranslation('academics')
  const currentEnrollment = student.currentEnrollment
  const enrollmentHistory = (student.enrollmentHistory || [])
    .filter((e) => e.enrollmentId !== currentEnrollment?.enrollmentId)
    .sort((a, b) => new Date(b.enrollmentDate).getTime() - new Date(a.enrollmentDate).getTime())

  const hasNoData = !currentEnrollment && enrollmentHistory.length === 0

  if (hasNoData) {
    return (
      <div className="text-center py-16">
        <GraduationCap className="w-12 h-12 text-text-tertiary mx-auto mb-3" />
        <p className="text-text-secondary font-medium">{t('empty.noEnrollment')}</p>
        <p className="text-sm text-text-tertiary mt-1">
          {t('empty.enrollmentWillAppear')}
        </p>
        {onEnroll && (
          <Button variant="outline" size="sm" onClick={onEnroll} className="mt-4">
            <Plus className="w-4 h-4 mr-1.5" />
            {t('actions.schoolEnrollment')}
          </Button>
        )}
      </div>
    )
  }

  return (
    <div>
      {/* Action bar */}
      <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
        {onChangeSection && currentEnrollment && (student.classrooms ?? []).length > 0 && (
          <Button variant="outline" size="sm" onClick={onChangeSection}>
            <Shuffle className="w-3.5 h-3.5 mr-1.5" />
            {t('studentProfile.section.change.action')}
          </Button>
        )}
        {onEnroll && (
          <Button variant="outline" size="sm" onClick={onEnroll}>
            <Plus className="w-3.5 h-3.5 mr-1.5" />
            {t('actions.newSchoolEnrollment')}
          </Button>
        )}
      </div>

      {currentEnrollment && (
        <>
          <CurrentEnrollmentSection enrollment={currentEnrollment} />
          {onAddToSection && (student.classrooms ?? []).length === 0 && (
            <div className="mb-6 p-4 rounded-lg bg-[rgb(var(--state-info-fg)/0.05)] border border-[rgb(var(--border-focus))]/15 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-[rgb(var(--action-secondary-fg))]">
                  {t('enrollment.studentIsEnrolled')}
                </p>
                <p className="text-xs text-text-tertiary mt-0.5">
                  {t('enrollment.nextStepAddSection')}
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={onAddToSection}>
                <BookOpen className="w-3.5 h-3.5 mr-1.5" />
                {t('actions.addToSection')}
              </Button>
            </div>
          )}
        </>
      )}
      {!currentEnrollment && (
        <div className="mb-6 p-4 rounded-lg bg-[rgb(var(--state-warning-bg))] border border-[rgb(var(--state-warning-border))] flex items-center justify-between">
          <p className="text-sm text-[rgb(var(--state-warning-fg))]">
            {t('enrollment.noActiveEnrollment')}
          </p>
          {onEnroll && (
            <Button variant="outline" size="sm" onClick={onEnroll}>
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              {t('actions.enrollAtSchool')}
            </Button>
          )}
        </div>
      )}
      <EnrollmentHistoryPanel student={student} />
    </div>
  )
}

// ============================================================================
// SKELETON
// ============================================================================

export function EnrollmentTabSkeleton() {
  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <div className="w-4 h-4 rounded bg-surface-tertiary animate-pulse" />
        <div className="h-4 w-32 bg-surface-tertiary rounded animate-pulse" />
      </div>
      <div className="h-28 w-full bg-surface-tertiary rounded-xl animate-pulse mb-8" />
      <div className="space-y-3">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="h-12 w-full bg-surface-tertiary rounded animate-pulse" />
        ))}
      </div>
    </div>
  )
}
