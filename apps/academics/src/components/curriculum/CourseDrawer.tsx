/**
 * CourseDrawer Component
 *
 * Read-only quick view of a course, opened from a list row. Adding and editing
 * a course happen on full pages (/curriculum/create, /curriculum/:id/edit).
 *
 * Uses framer-motion for slide animation + manual backdrop/escape handling.
 * NOTE: We intentionally avoid @headlessui/react Dialog here because its
 * aggressive "outside click" detection conflicts with form inputs inside
 * slide-over drawers, causing the drawer to close when users click form fields.
 */

import { useEffect, useRef } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import {
  X,
  BookOpen,
  Clock,
  Award,
  GraduationCap,
  Layers,
  FileText,
  AlertCircle,
} from 'lucide-react'
import type { CourseResponseDto } from '@aibrains/shared-types'
import { useAcademicsI18n } from '../../lib/i18n'
import { DrawerFooterCTA } from '../common/DrawerFooterCTA'
import {
  getSubjectAreaLabel,
  getAcademicSubjectLabel,
  getCourseTypeLabel,
  getCreditTypeLabel,
  getDurationLabel,
  getGradeLevelLabel,
  sortGradeCodes,
  SUBJECT_AREA_COLORS,
  COURSE_TYPE_COLORS,
} from '../../schemas/course.form'

// ============================================================================
// TYPES
// ============================================================================

interface CourseDrawerProps {
  /** Whether the drawer is open */
  open: boolean
  /** Callback to close the drawer */
  onClose: () => void
  /** The course to show */
  course?: CourseResponseDto | null
}

// ============================================================================
// DETAIL VIEW HELPERS
// ============================================================================

function SectionHeader({ icon: Icon, title }: { icon: typeof BookOpen; title: string }) {
  return (
    <div className="flex items-center gap-2 mb-3 pb-2 border-b border-border-secondary">
      <Icon className="w-4 h-4 text-text-tertiary" />
      <h4 className="text-sm font-semibold text-text-secondary uppercase tracking-wide">
        {title}
      </h4>
    </div>
  )
}

function DetailField({
  label,
  value,
  mono,
}: {
  label: string
  value: React.ReactNode
  mono?: boolean
}) {
  return (
    <div>
      <dt className="text-xs font-medium text-text-tertiary mb-0.5">{label}</dt>
      <dd className={`text-sm text-text-primary ${mono ? 'font-mono' : ''}`}>
        {value || <span className="text-text-tertiary">—</span>}
      </dd>
    </div>
  )
}

function Badge({
  label,
  bg,
  text,
}: {
  label: string
  bg: string
  text: string
}) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium ${bg} ${text}`}>
      {label}
    </span>
  )
}

// ============================================================================
// DETAIL VIEW
// ============================================================================

function CourseDetailView({
  course,
}: {
  course: CourseResponseDto
}) {
  const { t, formatDate } = useAcademicsI18n()
  const subjectColors = SUBJECT_AREA_COLORS[course.subjectArea] ?? SUBJECT_AREA_COLORS.other
  const typeColors = COURSE_TYPE_COLORS[course.courseType] ?? COURSE_TYPE_COLORS.required

  // Avoid showing duplicate badges when creditType label matches courseType label
  const courseTypeLabel = getCourseTypeLabel(course.courseType)
  const creditTypeLabel = course.creditType ? getCreditTypeLabel(course.creditType) : null
  const showCreditBadge = creditTypeLabel && creditTypeLabel !== courseTypeLabel

  return (
    <div className="space-y-6">
      {/* Quick badges */}
      <div className="flex flex-wrap items-center gap-2">
        <Badge
          label={getSubjectAreaLabel(course.subjectArea)}
          bg={subjectColors.bg}
          text={subjectColors.text}
        />
        <Badge
          label={courseTypeLabel}
          bg={typeColors.bg}
          text={typeColors.text}
        />
        {showCreditBadge && (
          <Badge
            label={creditTypeLabel}
            bg="bg-[rgb(var(--background-tertiary))]"
            text="text-[rgb(var(--text-secondary))]"
          />
        )}
      </div>

      {/* Classification */}
      <div>
        <SectionHeader icon={GraduationCap} title={t('curriculumModule.form.classificationTitle')} />
        <div className="grid grid-cols-2 gap-4">
          <DetailField
            label={t('curriculumModule.form.academicSubject')}
            value={course.academicSubject ? getAcademicSubjectLabel(course.academicSubject) : null}
          />
          <DetailField label={t('curriculumModule.drawer.subjectAreaRollup')} value={getSubjectAreaLabel(course.subjectArea)} />
          <DetailField label={t('tables.courses.columns.type')} value={getCourseTypeLabel(course.courseType)} />
          <DetailField label={t('tables.courses.columns.credits')} value={`${course.credits}${course.creditType ? ` (${getCreditTypeLabel(course.creditType)})` : ''}`} />
          <DetailField label={t('tables.courses.columns.duration')} value={getDurationLabel(course.typicalDuration)} />
          {course.periodsPerWeek && (
            <DetailField label={t('curriculumModule.courseDetail.periodsPerWeekShort')} value={course.periodsPerWeek} />
          )}
        </div>
      </div>

      {/* Grade Levels */}
      <div>
        <SectionHeader icon={Layers} title={t('tables.courses.columns.grades')} />
        <div className="flex flex-wrap gap-2">
          {sortGradeCodes(course.gradeLevels).map((g) => (
            <span
              key={g}
              className="px-2.5 py-1 text-sm font-medium bg-surface-tertiary text-text-primary rounded-lg"
            >
              {getGradeLevelLabel(g)}
            </span>
          ))}
        </div>
      </div>

      {/* Description */}
      {course.description && (
        <div>
          <SectionHeader icon={FileText} title={t('curriculumModule.courseDetail.description')} />
          <p className="text-sm text-text-secondary leading-relaxed">
            {course.description}
          </p>
        </div>
      )}

      {/* Objectives */}
      {course.objectives && course.objectives.length > 0 && (
        <div>
          <SectionHeader icon={Award} title={t('curriculumModule.courseDetail.learningObjectives')} />
          <ul className="space-y-1.5">
            {course.objectives.map((obj, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-text-secondary">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[rgb(var(--state-info-fg))] flex-shrink-0" />
                {obj}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Materials */}
      {course.textbooks && course.textbooks.length > 0 && (
        <div>
          <SectionHeader icon={BookOpen} title={t('curriculumModule.form.materialsTitle')} />
          <div className="space-y-2">
            {course.textbooks.map((mat, i) => (
              <div
                key={mat.materialId ?? i}
                className="flex items-start gap-3 p-3 bg-surface-secondary rounded-lg"
              >
                <BookOpen className="w-4 h-4 text-text-tertiary mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-sm font-medium text-text-primary">{mat.title}</p>
                  {mat.author && (
                    <p className="text-xs text-text-secondary">{t('curriculumModule.courseDetail.byAuthor', { author: mat.author })}</p>
                  )}
                  {mat.isbn && (
                    <p className="text-xs text-text-tertiary font-mono">ISBN: {mat.isbn}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Metadata */}
      <div>
        <SectionHeader icon={Clock} title={t('curriculumModule.courseDetail.metadata')} />
        <div className="grid grid-cols-2 gap-4">
          <DetailField
            label={t('curriculumModule.courseDetail.created')}
            value={
              course.createdAt
                ? formatDate(course.createdAt)
                : undefined
            }
          />
          <DetailField
            label={t('curriculumModule.courseDetail.lastUpdated')}
            value={
              course.updatedAt
                ? formatDate(course.updatedAt)
                : undefined
            }
          />
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// COURSE DRAWER
// ============================================================================

export function CourseDrawer({ open, onClose, course }: CourseDrawerProps) {
  const { t } = useAcademicsI18n()
  const panelRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  // Handle Escape key to close
  useEffect(() => {
    if (!open) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [open])

  // Prevent body scroll when drawer is open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [open])

  const handleClose = () => {
    onClose()
  }

  // Close on backdrop click only — NOT on panel clicks
  const handleBackdropClick = (e: React.MouseEvent) => {
    // Only close if click is directly on the backdrop, not bubbled from panel
    if (e.target === e.currentTarget) {
      handleClose()
    }
  }

  // Navigate to Course Detail Page with race-condition-safe timing
  const handleViewDetails = () => {
    if (!course) return
    const target = `/curriculum/${course.courseId}`
    handleClose()
    queueMicrotask(() => navigate({ to: target }))
  }

  const title = course?.courseName || t('curriculumModule.drawer.courseDetails')

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="course-drawer-title">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-[rgb(var(--background-overlay)/0.30)] backdrop-blur-sm"
            onClick={handleBackdropClick}
            aria-hidden="true"
          />

          {/* Slide-over panel */}
          <div className="fixed inset-y-0 right-0 flex max-w-full pl-10">
            <motion.div
              ref={panelRef}
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="w-screen max-w-xl h-full"
            >
              <div className="flex h-full flex-col bg-surface-primary shadow-xl border-l border-border-secondary">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-border-secondary">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-lg bg-[rgb(var(--area-academics-soft))] flex-shrink-0">
                      <BookOpen className="w-5 h-5 text-[rgb(var(--area-academics-ink))]" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2
                          id="course-drawer-title"
                          className="text-lg font-semibold text-text-primary truncate"
                        >
                          {title}
                        </h2>
                      </div>
                      {course && (
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="font-mono text-xs text-text-tertiary bg-surface-tertiary px-1.5 py-0.5 rounded">
                            {course.courseCode}
                          </span>
                          <span className={`text-xs font-medium ${course.isActive ? 'text-[rgb(var(--state-success-fg))]' : 'text-[rgb(var(--text-tertiary))]'}`}>
                            {course.isActive ? t('common.active') : t('common.inactive')}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="p-1.5 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-secondary transition-colors flex-shrink-0"
                    aria-label={t('curriculumModule.drawer.closeDrawer')}
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Content */}
                {course ? (
                  <div className="flex-1 overflow-y-auto px-6 py-4">
                    <CourseDetailView course={course} />
                  </div>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-text-tertiary">
                    <div className="text-center">
                      <AlertCircle className="w-8 h-8 mx-auto mb-2" />
                      <p className="text-sm">{t('curriculumModule.drawer.noCourseData')}</p>
                    </div>
                  </div>
                )}

                {course && (
                  <DrawerFooterCTA
                    label={t('curriculumModule.drawer.viewDetails')}
                    onClick={handleViewDetails}
                    entityName={course.courseName}
                  />
                )}
              </div>
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  )
}
