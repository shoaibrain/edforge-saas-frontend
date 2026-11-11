/**
 * GradeLevelDrawer Component
 *
 * Slide-over drawer showing grade level details:
 * - Assigned courses list (clickable)
 * - Student enrollment placeholder
 * - Three-dot dropdown: Edit, Export
 *
 * Follows the same pattern as CourseDrawer.tsx.
 */

import { useState } from 'react'
import { Drawer, useRetainedValue } from '@edforge/ui'
import {
  Layers,
  BookOpen,
  Users,
  MoreVertical,
  Pencil,
  Download,
  GraduationCap,
  ExternalLink,
} from 'lucide-react'
import { toast } from 'sonner'
import type { CourseResponseDto } from '@aibrains/shared-types'
import { getSubjectAreaLabel, SUBJECT_AREA_COLORS } from '../../schemas/course.form'
import { useAcademicsI18n } from '../../lib/i18n'

// ============================================================================
// TYPES
// ============================================================================

export interface GradeLevelData {
  value: string
  label: string
  courseCount: number
  courses: CourseResponseDto[]
  /** Enrolled student count for this grade in the current academic year, or 0 if unknown. */
  studentCount: number
}

interface GradeLevelDrawerProps {
  open: boolean
  onClose: () => void
  gradeLevel: GradeLevelData | null
  onViewCourse?: (course: CourseResponseDto) => void
  /** When false (no active AY or enrollment query not yet resolved), render the count tile as a placeholder. */
  showStudentCount?: boolean
}

// ============================================================================
// ACTIONS DROPDOWN
// ============================================================================

function ActionsDropdown() {
  const [isOpen, setIsOpen] = useState(false)
  const { t } = useAcademicsI18n()

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-secondary transition-colors"
        aria-label={t('common.actions')}
      >
        <MoreVertical className="w-5 h-5" />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setIsOpen(false)} />
          <div className="absolute right-0 z-20 mt-1 w-48 rounded-xl bg-surface-primary border border-border-primary shadow-xl py-1.5">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false)
                toast.info(t('curriculumModule.gradeDrawer.editComingSoon'))
              }}
              className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-text-primary hover:bg-surface-secondary transition-colors"
            >
              <Pencil className="w-4 h-4" />
              {t('actions.edit')}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false)
                toast.info(t('curriculumModule.gradeDrawer.exportComingSoon'))
              }}
              className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-text-secondary hover:text-text-primary hover:bg-surface-secondary transition-colors"
            >
              <Download className="w-4 h-4" />
              {t('actions.export')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

// ============================================================================
// SECTION CARD — visual container for each content section
// ============================================================================

function SectionCard({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof BookOpen
  title: string
  children: React.ReactNode
}) {
  return (
    <div className="rounded-xl border border-border-secondary bg-surface-secondary/50 overflow-hidden">
      <div className="flex items-center gap-2.5 px-5 py-3 border-b border-border-secondary bg-surface-secondary/80">
        <Icon className="w-4 h-4 text-text-tertiary" />
        <h4 className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
          {title}
        </h4>
      </div>
      <div className="px-5 py-4">{children}</div>
    </div>
  )
}

// ============================================================================
// COURSE ROW
// ============================================================================

function CourseRow({
  course,
  onView,
}: {
  course: CourseResponseDto
  onView?: () => void
}) {
  const { t, formatCount } = useAcademicsI18n()
  const subjectColors =
    SUBJECT_AREA_COLORS[course.subjectArea] ?? SUBJECT_AREA_COLORS.other

  return (
    <button
      type="button"
      onClick={onView}
      className="w-full flex items-center gap-4 p-4 bg-surface-primary rounded-xl border border-border-secondary hover:border-[rgb(var(--border-focus))] transition-all text-left group"
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <span className="font-mono text-xs font-semibold text-text-secondary bg-surface-tertiary px-2 py-0.5 rounded-md">
            {course.courseCode}
          </span>
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium ${subjectColors.bg} ${subjectColors.text}`}
          >
            {getSubjectAreaLabel(course.subjectArea)}
          </span>
        </div>
        <p className="text-sm font-medium text-text-primary truncate">
          {course.courseName}
        </p>
        <p className="text-xs text-text-tertiary mt-1">
          {formatCount('curriculumModule.courseDetail.credits', course.credits)} &middot;{' '}
          {course.isActive ? t('common.active') : t('common.inactive')}
        </p>
      </div>
      {onView && (
        <ExternalLink className="w-4 h-4 text-text-tertiary opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" />
      )}
    </button>
  )
}

// ============================================================================
// GRADE LEVEL DRAWER
// ============================================================================

export function GradeLevelDrawer({
  open,
  onClose,
  gradeLevel: gradeLevelProp,
  onViewCourse,
  showStudentCount = false,
}: GradeLevelDrawerProps) {
  const { t, formatNumber, formatCount } = useAcademicsI18n()
  // The shared Drawer provides Esc, backdrop close, focus trap and scroll
  // lock; the last grade level stays rendered through the close transition.
  const gradeLevel = useRetainedValue(gradeLevelProp)

  const activeCourses = gradeLevel?.courses.filter((c) => c.isActive) ?? []
  const inactiveCourses = gradeLevel?.courses.filter((c) => !c.isActive) ?? []

  return (
    <Drawer
      open={open && !!gradeLevelProp}
      onClose={onClose}
      size="2xl"
      padded={false}
      title={gradeLevel ? t('curriculumModule.gradeDrawer.title', { grade: gradeLevel.label }) : ''}
      icon={
        <div className="p-2.5 rounded-xl bg-gradient-to-br from-[rgb(var(--state-info-bg)/0.18)] to-violet-500/20">
          <Layers className="w-5 h-5 text-[rgb(var(--state-info-fg))]" />
        </div>
      }
      headerActions={<ActionsDropdown />}
    >
      {gradeLevel && (
        <>
          {/* Hero section */}
          <div className="px-6 py-7 bg-surface-secondary/40 border-b border-border-secondary">
            <div className="flex items-center gap-6">
              <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-[rgb(var(--state-info-bg)/0.18)] to-violet-500/20 flex items-center justify-center shadow-lg ring-2 ring-[rgb(var(--border-secondary))]">
                <span className="text-3xl font-bold text-[rgb(var(--state-info-fg))]">
                  {gradeLevel.value}
                </span>
              </div>
              <div>
                <h3 className="text-xl font-bold text-text-primary">
                  {gradeLevel.label}
                </h3>
                <p className="text-sm text-text-secondary mt-1">
                  {formatCount('curriculumModule.gradeDrawer.assignedToLevel', gradeLevel.courseCount)}
                </p>
              </div>
            </div>

            {/* Quick Stats - inside hero */}
            <div className="grid grid-cols-3 gap-4 mt-6">
              <div className="p-4 rounded-xl bg-surface-primary border border-border-secondary text-center">
                <BookOpen className="w-5 h-5 text-[rgb(var(--state-danger-fg))] mx-auto mb-1.5" />
                <p className="text-xl font-bold text-text-primary">
                  {formatNumber(gradeLevel.courseCount)}
                </p>
                <p className="text-xs text-text-tertiary mt-0.5">
                  {t('curriculumModule.gradeDrawer.courses')}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-surface-primary border border-border-secondary text-center">
                <GraduationCap className="w-5 h-5 text-[rgb(var(--state-success-fg))] mx-auto mb-1.5" />
                <p className="text-xl font-bold text-text-primary">
                  {formatNumber(activeCourses.length)}
                </p>
                <p className="text-xs text-text-tertiary mt-0.5">
                  {t('common.active')}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-surface-primary border border-border-secondary text-center">
                <Users className="w-5 h-5 text-[rgb(var(--state-info-fg))] mx-auto mb-1.5" />
                <p className="text-xl font-bold text-text-primary">
                  {showStudentCount ? formatNumber(gradeLevel.studentCount) : <>&mdash;</>}
                </p>
                <p className="text-xs text-text-tertiary mt-0.5">
                  {t('common.students', { count: gradeLevel.studentCount })}
                </p>
              </div>
            </div>
          </div>

          {/* Section cards */}
          <div className="px-6 py-6 space-y-5">
            {/* Assigned Courses */}
            <SectionCard icon={BookOpen} title={t('curriculumModule.gradeDrawer.assignedCourses')}>
              {gradeLevel.courses.length === 0 ? (
                <div className="py-8 text-center">
                  <BookOpen className="w-8 h-8 mx-auto text-text-tertiary mb-2" />
                  <p className="text-sm text-text-secondary">
                    {t('curriculumModule.gradeDrawer.noCoursesAssigned')}
                  </p>
                  <p className="text-xs text-text-tertiary mt-1">
                    {t('curriculumModule.gradeDrawer.noCoursesDescription')}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {activeCourses.length > 0 && (
                    <>
                      <p className="text-xs font-semibold text-text-tertiary uppercase tracking-wider mb-2">
                        {t('curriculumModule.gradeDrawer.activeGroup', { count: formatNumber(activeCourses.length) })}
                      </p>
                      {activeCourses.map((course) => (
                        <CourseRow
                          key={course.courseId}
                          course={course}
                          onView={
                            onViewCourse
                              ? () => onViewCourse(course)
                              : undefined
                          }
                        />
                      ))}
                    </>
                  )}
                  {inactiveCourses.length > 0 && (
                    <>
                      <p className="text-xs font-semibold text-text-tertiary uppercase tracking-wider mt-5 mb-2">
                        {t('curriculumModule.gradeDrawer.inactiveGroup', { count: formatNumber(inactiveCourses.length) })}
                      </p>
                      {inactiveCourses.map((course) => (
                        <CourseRow
                          key={course.courseId}
                          course={course}
                          onView={
                            onViewCourse
                              ? () => onViewCourse(course)
                              : undefined
                          }
                        />
                      ))}
                    </>
                  )}
                </div>
              )}
            </SectionCard>

            {/* Student Enrollment (placeholder) */}
            <SectionCard icon={Users} title={t('curriculumModule.gradeDrawer.studentEnrollment')}>
              <div className="py-6 text-center">
                <Users className="w-8 h-8 mx-auto text-text-tertiary mb-2" />
                <p className="text-sm text-text-secondary">
                  {t('curriculumModule.gradeDrawer.studentEnrollmentDescription')}
                </p>
                <p className="text-xs text-text-tertiary mt-1">
                  {t('curriculumModule.gradeDrawer.futureRelease')}
                </p>
              </div>
            </SectionCard>
          </div>

        </>
      )}
    </Drawer>
  )
}
