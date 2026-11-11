/**
 * CourseDrawer Component
 *
 * Slide-over drawer that handles:
 * - View mode: Read-only display of all course fields, with course name as title
 * - Edit mode: CourseForm pre-populated with course data, with "Editing" badge
 * - Create mode: Empty CourseForm for new course creation
 *
 * Built on the shared @edforge/ui Drawer (bottom sheet on phones; focus
 * trap, Esc, scroll lock; close blocked while saving), with
 * bodyLayout="fill" so each mode owns its scroll area and footer.
 *
 * History: this drawer used to avoid Headless UI because its outside-click
 * detection closed the drawer when form fields were clicked. The form's
 * controls are now all dialog-safe — native <select>s (SelectField), a
 * pointer-events-none Tooltip, and Headless-portaled Select/Combobox/BS
 * date popups — and e2e/tests/academics/curriculum-drawers.spec.ts guards it.
 */

import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Drawer } from '@edforge/ui'
import {
  Loader2,
  BookOpen,
  Clock,
  Award,
  GraduationCap,
  Layers,
  FileText,
  AlertCircle,
} from 'lucide-react'
import { FormProvider, useForm, zodResolver } from '@edforge/forms'
import type { CourseResponseDto, CreateCourseDto, UpdateCourseDto } from '@aibrains/shared-types'
import { CourseForm } from './CourseForm'
import { useCreateCourse, useUpdateCourse } from '../../hooks/useCourses'
import { parseApiError } from '../../services/academics.service'
import { useActiveSchoolId } from '../../stores/app.store'
import { useAcademicsI18n } from '../../lib/i18n'
import { DrawerFooterCTA } from '../common/DrawerFooterCTA'
import {
  courseFormSchema,
  type CourseFormData,
  deriveSubjectAreaFromAcademicSubject,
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

export type DrawerMode = 'view' | 'edit' | 'create'

interface CourseDrawerProps {
  /** Whether the drawer is open */
  open: boolean
  /** Callback to close the drawer */
  onClose: () => void
  /** Current mode */
  mode: DrawerMode
  /** Course data (required for view/edit modes) */
  course?: CourseResponseDto | null
  /** Callback when mode changes */
  onModeChange?: (mode: DrawerMode) => void
  /** Existing course codes (loaded catalog) for auto-generated-code de-dup */
  existingCourseCodes?: string[]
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
// FORM VIEW (Create/Edit)
// ============================================================================

function CourseFormView({
  course,
  mode,
  onClose,
  onSuccess,
  existingCourseCodes,
  onPendingChange,
}: {
  course?: CourseResponseDto | null
  mode: 'create' | 'edit'
  onClose: () => void
  onSuccess: () => void
  existingCourseCodes?: string[]
  /** Lets the drawer block every close path while a save is in flight. */
  onPendingChange?: (pending: boolean) => void
}) {
  const { t } = useAcademicsI18n()
  const schoolId = useActiveSchoolId()
  const createMutation = useCreateCourse()
  const updateMutation = useUpdateCourse()
  const isPending = createMutation.isPending || updateMutation.isPending

  useEffect(() => {
    onPendingChange?.(isPending)
  }, [isPending, onPendingChange])

  const form = useForm<CourseFormData>({
    resolver: zodResolver(courseFormSchema),
    defaultValues: mode === 'edit' && course
      ? {
          courseCode: course.courseCode,
          courseName: course.courseName,
          academicSubject: course.academicSubject ?? undefined,
          courseType: course.courseType,
          creditType: course.creditType ?? undefined,
          credits: course.credits,
          typicalDuration: course.typicalDuration,
          gradeLevels: course.gradeLevels,
          description: course.description ?? '',
          objectives: course.objectives ?? [],
          prerequisites: course.prerequisites ?? [],
          periodsPerWeek: course.periodsPerWeek ?? undefined,
        }
      : {
          courseCode: '',
          courseName: '',
          gradeLevels: [],
          credits: 1,
          description: '',
          objectives: [],
          prerequisites: [],
        },
    mode: 'onBlur',
  })

  const onSubmit = useCallback(
    async (data: CourseFormData) => {
      if (mode === 'create') {
        const payload: CreateCourseDto = {
          ...data,
          schoolId: schoolId || '',
          // Operator picks the granular academicSubject; the required Ed-Fi
          // subjectArea rollup is derived from it (backend stores it verbatim).
          subjectArea: deriveSubjectAreaFromAcademicSubject(data.academicSubject),
          description: data.description || undefined,
          creditType: data.creditType ?? undefined,
          periodsPerWeek: data.periodsPerWeek ?? undefined,
          objectives: data.objectives && data.objectives.length > 0 ? data.objectives : undefined,
        }
        try {
          await createMutation.mutateAsync(payload)
          onSuccess()
        } catch (err) {
          // Authoritative uniqueness backstop: a duplicate code 409s server-side
          // (the client de-dup only sees loaded pages). Surface it on the field
          // so the operator can Regenerate or edit it without leaving the drawer.
          if (parseApiError(err).statusCode === 409) {
            form.setError('courseCode', {
              type: 'manual',
              message: t('curriculumModule.form.duplicateCourseCode'),
            })
            form.setFocus('courseCode')
            return
          }
          throw err
        }
      } else if (course) {
        const payload: UpdateCourseDto = {
          courseName: data.courseName,
          academicSubject: data.academicSubject,
          // Keep the derived rollup in lockstep with the granular pick.
          subjectArea: deriveSubjectAreaFromAcademicSubject(data.academicSubject),
          courseType: data.courseType,
          creditType: data.creditType ?? undefined,
          credits: data.credits,
          typicalDuration: data.typicalDuration,
          gradeLevels: data.gradeLevels,
          description: data.description || undefined,
          objectives: data.objectives && data.objectives.length > 0 ? data.objectives : undefined,
          periodsPerWeek: data.periodsPerWeek ?? undefined,
        }
        await updateMutation.mutateAsync({
          courseId: course.courseId,
          schoolId: schoolId || course.schoolId,
          data: payload,
        })
        onSuccess()
      }
    },
    [mode, course, schoolId, createMutation, updateMutation, onSuccess, form, t]
  )

  // Prevent Enter key in text inputs from submitting the form
  const handleFormKeyDown = (e: React.KeyboardEvent) => {
    if (
      e.key === 'Enter' &&
      e.target instanceof HTMLElement &&
      e.target.tagName !== 'TEXTAREA' &&
      e.target.getAttribute('type') !== 'submit'
    ) {
      e.preventDefault()
    }
  }

  return (
    <FormProvider {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        onKeyDown={handleFormKeyDown}
        className="flex flex-col flex-1 min-h-0 overflow-hidden"
      >
        {/* Scrollable form content */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          <CourseForm
            isEdit={mode === 'edit'}
            schoolId={schoolId}
            existingCourseCodes={existingCourseCodes}
          />
        </div>

        {/* Footer — always visible at bottom */}
        <div className="shrink-0 flex items-center justify-end gap-3 px-6 py-4 border-t border-border-secondary bg-surface-secondary/50">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="px-4 py-2 text-sm font-medium text-[rgb(var(--text-secondary))] bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary))] rounded-lg hover:bg-[rgb(var(--background-secondary))] transition-colors disabled:opacity-50"
          >
            {t('actions.cancel')}
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-[rgb(var(--action-primary-fg))] bg-[rgb(var(--action-primary-bg))] rounded-lg hover:bg-[rgb(var(--action-primary-bg-hover))] transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)]"
          >
            {isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {t('actions.saving')}
              </>
            ) : mode === 'create' ? (
              t('curriculumModule.drawer.createCourse')
            ) : (
              t('actions.saveChanges')
            )}
          </button>
        </div>
      </form>
    </FormProvider>
  )
}

// ============================================================================
// COURSE DRAWER
// ============================================================================

export function CourseDrawer({
  open,
  onClose,
  mode: initialMode,
  course,
  onModeChange: _onModeChange,
  existingCourseCodes,
}: CourseDrawerProps) {
  const { t } = useAcademicsI18n()
  const [internalMode, setInternalMode] = useState<DrawerMode>(initialMode)
  const [isSaving, setIsSaving] = useState(false)
  const navigate = useNavigate()

  // Sync internal mode with prop
  useEffect(() => {
    setInternalMode(initialMode)
  }, [initialMode])

  const handleClose = () => {
    setInternalMode(initialMode)
    onClose()
  }

  const handleSuccess = () => {
    handleClose()
  }

  // Navigate to Course Detail Page with race-condition-safe timing
  const handleViewDetails = () => {
    if (!course) return
    const target = `/curriculum/${course.courseId}`
    handleClose()
    queueMicrotask(() => navigate({ to: target }))
  }

  // Dynamic title: entity name in view/edit, generic in create
  const title =
    internalMode === 'create'
      ? t('curriculumModule.drawer.addNewCourse')
      : course?.courseName || t('curriculumModule.drawer.courseDetails')

  return (
    <Drawer
      open={open}
      onClose={handleClose}
      closeDisabled={isSaving}
      size="xl"
      bodyLayout="fill"
      title={
        <span className="flex items-center gap-2">
          <span className="truncate">{title}</span>
          {internalMode === 'edit' && (
            <span className="flex-shrink-0 text-xs bg-[rgb(var(--state-warning-bg)/0.18)] text-amber-700 dark:bg-[rgb(var(--state-warning-fg))]/20 dark:text-amber-400 px-2 py-0.5 rounded-full font-medium">
              {t('curriculumModule.drawer.editing')}
            </span>
          )}
        </span>
      }
      description={
        internalMode !== 'create' && course ? (
          <span className="flex items-center gap-2">
            <span className="font-mono text-xs text-text-tertiary bg-surface-tertiary px-1.5 py-0.5 rounded">
              {course.courseCode}
            </span>
            <span className={`text-xs font-medium ${course.isActive ? 'text-[rgb(var(--state-success-fg))]' : 'text-[rgb(var(--text-tertiary))]'}`}>
              {course.isActive ? t('common.active') : t('common.inactive')}
            </span>
          </span>
        ) : undefined
      }
      icon={
        <div className="p-2 rounded-lg bg-gradient-to-br from-[rgb(var(--state-danger-bg)/0.18)] to-[rgb(var(--state-danger-bg)/0.10)]">
          <BookOpen className="w-5 h-5 text-[rgb(var(--state-danger-fg))]" />
        </div>
      }
    >
      {internalMode === 'view' && course ? (
        <>
          <div className="flex-1 overflow-y-auto px-6 py-4">
            <CourseDetailView course={course} />
          </div>
          {/* Footer CTA — view mode only (pinned: shrink-0 under bodyLayout="fill") */}
          <DrawerFooterCTA
            label={t('curriculumModule.drawer.viewDetails')}
            onClick={handleViewDetails}
            entityName={course.courseName}
          />
        </>
      ) : internalMode === 'create' || internalMode === 'edit' ? (
        <CourseFormView
          course={course}
          mode={internalMode === 'edit' ? 'edit' : 'create'}
          onClose={handleClose}
          onSuccess={handleSuccess}
          existingCourseCodes={existingCourseCodes}
          onPendingChange={setIsSaving}
        />
      ) : (
        <div className="flex-1 flex items-center justify-center text-text-tertiary">
          <div className="text-center">
            <AlertCircle className="w-8 h-8 mx-auto mb-2" />
            <p className="text-sm">{t('curriculumModule.drawer.noCourseData')}</p>
          </div>
        </div>
      )}
    </Drawer>
  )
}
