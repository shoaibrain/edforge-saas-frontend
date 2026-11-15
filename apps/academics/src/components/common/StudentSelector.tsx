/**
 * StudentSelector Component
 *
 * "Add Students to Section" modal. Candidates are the students with an active
 * annual enrollment in the section's school + academic year, defaulted to the
 * course's grade levels, minus this section's roster. Students already in a
 * sibling section of the same course are shown but cannot be selected.
 */

import { useEffect, useMemo, useState } from 'react'
import { Search, UserPlus, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Checkbox, Input, Modal } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useCourse } from '../../hooks/useCourses'
import {
  useBulkEnrollStudents,
  useSectionEnrollmentCandidates,
  useSiblingSectionStudents,
} from '../../hooks/useSections'
import { useActiveSchoolId } from '../../stores/app.store'
import { sortGradeCodes } from '../../schemas/course.form'
import {
  buildSectionCandidates,
  filterSectionCandidates,
  getSpotsRemaining,
  type SectionCandidate,
} from '../../lib/section-candidates'
import { useAcademicsI18n } from '../../lib/i18n'

// ============================================================================
// TYPES
// ============================================================================

interface StudentSelectorProps {
  open: boolean
  onClose: () => void
  section: SectionResponseDto
  rosterStudentIds: string[]
  rosterCount?: number
  rosterLoaded: boolean
}

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

/** Backend messages name students and schools by id; make them readable. */
function humanizeEnrollError(message: string, studentName: string): string {
  return message
    .replace(new RegExp(`Student ${UUID_RE.source}('s)?`, 'gi'), (_m, poss) =>
      poss ? `${studentName}'s` : studentName
    )
    .replace(new RegExp(` at school ${UUID_RE.source} in academic year ${UUID_RE.source}`, 'gi'), ' in this academic year')
    .replace(new RegExp(`section ${UUID_RE.source}`, 'gi'), 'this section')
}

// ============================================================================
// COMPONENT
// ============================================================================

export function StudentSelector({
  open,
  onClose,
  section,
  rosterStudentIds,
  rosterCount,
  rosterLoaded,
}: StudentSelectorProps) {
  const { t } = useAcademicsI18n()
  const schoolId = useActiveSchoolId() || ''

  const [search, setSearch] = useState('')
  /** undefined = untouched (use the course default); null = all grades. */
  const [gradeFilter, setGradeFilter] = useState<Set<string> | null | undefined>(undefined)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [rowErrors, setRowErrors] = useState<Map<string, string>>(new Map())
  const [capNotice, setCapNotice] = useState<number | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)

  const bulkEnroll = useBulkEnrollStudents()
  const isEnrolling = progress !== null

  useEffect(() => {
    if (open) {
      setSearch('')
      setGradeFilter(undefined)
      setSelectedIds(new Set())
      setRowErrors(new Map())
      setCapNotice(null)
      setProgress(null)
    }
  }, [open])

  // ---- Data ----
  const { data: course, isLoading: courseLoading } = useCourse({
    courseId: section.courseId ?? '',
    schoolId,
    enabled: open,
  })
  const courseGrades = useMemo(
    () => sortGradeCodes((course?.gradeLevels ?? []).map(String)),
    [course?.gradeLevels]
  )

  const candidatesQuery = useSectionEnrollmentCandidates({
    schoolId,
    academicYearId: section.academicYearId,
    enabled: open,
  })
  const { siblingSectionByStudent, isLoading: siblingsLoading } = useSiblingSectionStudents({
    section,
    schoolId,
    enabled: open,
  })

  const rosterSet = useMemo(() => new Set(rosterStudentIds), [rosterStudentIds])
  const candidates = useMemo<SectionCandidate[]>(() => {
    if (!candidatesQuery.data) return []
    return buildSectionCandidates({
      enrollments: candidatesQuery.data.enrollments,
      students: candidatesQuery.data.students,
      rosterStudentIds: rosterSet,
      siblingSectionByStudent,
      today: new Date().toISOString().slice(0, 10),
    })
  }, [candidatesQuery.data, rosterSet, siblingSectionByStudent])

  const courseGradesMatch = useMemo(() => {
    const set = new Set(courseGrades)
    return candidates.some((c) => set.has(c.gradeLevel))
  }, [candidates, courseGrades])

  const effectiveGrades = useMemo<Set<string> | null>(
    () =>
      gradeFilter !== undefined
        ? gradeFilter
        : courseGrades.length > 0 && courseGradesMatch
          ? new Set(courseGrades)
          : null,
    [gradeFilter, courseGrades, courseGradesMatch]
  )
  const showGradeFallbackHint =
    gradeFilter === undefined && courseGrades.length > 0 && !courseGradesMatch && candidates.length > 0

  const visible = useMemo(
    () => filterSectionCandidates(candidates, effectiveGrades, search),
    [candidates, effectiveGrades, search]
  )
  const selectableVisible = useMemo(() => visible.filter((c) => !c.otherSection), [visible])
  const nameById = useMemo(
    () => new Map(candidates.map((c) => [c.studentId, c.displayName])),
    [candidates]
  )

  // ---- Capacity + selection ----
  const spotsRemaining = getSpotsRemaining(
    section.maxEnrollment,
    section.currentEnrollment,
    rosterCount
  )
  const canSelectMore = selectedIds.size < spotsRemaining
  const selectedVisibleCount = selectableVisible.filter((c) => selectedIds.has(c.studentId)).length
  const allVisibleSelected =
    selectableVisible.length > 0 &&
    (selectedVisibleCount === selectableVisible.length ||
      (!canSelectMore && selectedVisibleCount > 0))

  const toggleStudent = (studentId: string) => {
    setCapNotice(null)
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(studentId)) next.delete(studentId)
      else if (next.size < spotsRemaining) next.add(studentId)
      return next
    })
  }

  const toggleAll = () => {
    if (allVisibleSelected) {
      setCapNotice(null)
      setSelectedIds((prev) => {
        const next = new Set(prev)
        for (const c of selectableVisible) next.delete(c.studentId)
        return next
      })
      return
    }
    const next = new Set(selectedIds)
    const unselected = selectableVisible.filter((c) => !next.has(c.studentId))
    const room = Math.max(0, spotsRemaining - next.size)
    for (const c of unselected.slice(0, room)) next.add(c.studentId)
    setSelectedIds(next)
    setCapNotice(unselected.length > room ? spotsRemaining : null)
  }

  const toggleGrade = (grade: string) => {
    setGradeFilter(() => {
      const next = new Set(effectiveGrades ?? [])
      if (next.has(grade)) next.delete(grade)
      else next.add(grade)
      return next.size > 0 ? next : null
    })
  }

  // ---- Enroll ----
  const handleClose = () => {
    if (!isEnrolling) onClose()
  }

  const handleEnroll = async () => {
    const studentIds = [...selectedIds]
    if (studentIds.length === 0) return
    setRowErrors(new Map())
    setCapNotice(null)
    setProgress({ done: 0, total: studentIds.length })

    let outcomes
    try {
      outcomes = await bulkEnroll.mutateAsync({
        sectionId: section.sectionId,
        schoolId,
        studentIds,
        onProgress: (done, total) => setProgress({ done, total }),
      })
    } finally {
      setProgress(null)
    }

    const enrolled = outcomes.filter((o) => o.status === 'enrolled').length
    const notEnrolled = outcomes.filter((o) => o.status !== 'enrolled')
    if (notEnrolled.length === 0) {
      toast.success(t('tables.sectionRoster.selector.result.success', { count: enrolled }))
      onClose()
      return
    }

    const errors = new Map<string, string>()
    for (const o of notEnrolled) {
      const name = nameById.get(o.studentId) ?? ''
      errors.set(
        o.studentId,
        o.status === 'failed'
          ? humanizeEnrollError(o.message, name)
          : t('tables.sectionRoster.selector.notAttempted')
      )
    }
    setRowErrors(errors)
    setSelectedIds(new Set(notEnrolled.map((o) => o.studentId)))
    if (enrolled > 0) {
      toast.warning(
        t('tables.sectionRoster.selector.result.partial', {
          enrolled,
          failed: notEnrolled.length,
        })
      )
    } else {
      toast.error(t('tables.sectionRoster.selector.result.failed'))
    }
  }

  // ---- Render helpers ----
  const gradeText = (grade: string) =>
    /^\d+$/.test(grade) ? t('tables.sectionRoster.selector.gradeChip', { grade }) : grade

  const isLoading =
    !rosterLoaded ||
    candidatesQuery.isLoading ||
    siblingsLoading ||
    (!!section.courseId && courseLoading)

  const emptyMessage = search.trim()
    ? t('tables.sectionRoster.selector.empty.noMatch')
    : candidates.length === 0
      ? candidatesQuery.data?.enrollments.length
        ? t('tables.sectionRoster.selector.empty.allEnrolled')
        : t('tables.sectionRoster.selector.empty.noEnrollments')
      : t('tables.sectionRoster.selector.empty.noneInGrade')

  const chipClass = (active: boolean) =>
    `px-3 py-1 text-xs font-medium rounded-full border transition-colors ${
      active
        ? 'bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] border-[rgb(var(--action-primary-bg))]'
        : 'bg-surface-primary text-text-secondary border-border-primary hover:bg-surface-secondary'
    }`

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={t('tables.sectionRoster.selector.title')}
      description={t('tables.sectionRoster.selector.description', { count: spotsRemaining })}
      size="lg"
    >
      <div className="flex flex-col" style={{ maxHeight: '60vh' }}>
        {/* Grade filter */}
        {courseGrades.length > 0 && (
          <div
            role="group"
            aria-label={t('tables.sectionRoster.selector.gradeFilterLabel')}
            className="flex flex-wrap items-center gap-2 px-1 pb-3"
          >
            {courseGrades.map((grade) => {
              const active = !!effectiveGrades?.has(grade)
              return (
                <button
                  key={grade}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleGrade(grade)}
                  disabled={isEnrolling}
                  className={chipClass(active)}
                >
                  {gradeText(grade)}
                </button>
              )
            })}
            <button
              type="button"
              aria-pressed={effectiveGrades === null}
              onClick={() => setGradeFilter(null)}
              disabled={isEnrolling}
              className={chipClass(effectiveGrades === null)}
            >
              {t('tables.sectionRoster.selector.allGrades')}
            </button>
          </div>
        )}
        {showGradeFallbackHint && (
          <p className="px-1 pb-3 text-xs text-text-tertiary">
            {t('tables.sectionRoster.selector.gradeFallbackHint')}
          </p>
        )}

        {/* Search */}
        <div className="px-1 pb-3">
          <Input
            type="search"
            aria-label={t('tables.sectionRoster.selector.search')}
            placeholder={t('tables.sectionRoster.selector.search')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            disabled={isEnrolling}
            prefix={<Search className="w-4 h-4" />}
            autoFocus
          />
        </div>

        {/* Select all */}
        {!isLoading && selectableVisible.length > 0 && (
          <div className="flex items-center justify-between gap-3 px-4 py-2 border-t border-border-secondary">
            <Checkbox
              size="sm"
              checked={allVisibleSelected}
              indeterminate={selectedVisibleCount > 0 && !allVisibleSelected}
              onChange={toggleAll}
              disabled={isEnrolling || (!canSelectMore && selectedVisibleCount === 0)}
              aria-label={t('tables.sectionRoster.selector.selectAllAria')}
              label={t('tables.sectionRoster.selector.selectAll', { count: selectableVisible.length })}
            />
            <span className="text-xs text-text-tertiary">
              {t('tables.sectionRoster.selector.showing', { count: visible.length })}
            </span>
          </div>
        )}
        {capNotice !== null && (
          <p role="status" className="px-4 pb-2 text-xs text-[rgb(var(--state-warning-fg))]">
            {t('tables.sectionRoster.selector.capacityCapped', { count: capNotice })}
          </p>
        )}

        {/* Student list */}
        <div className="flex-1 overflow-y-auto min-h-0 border-t border-b border-border-secondary">
          {isLoading ? (
            <div className="py-8 text-center">
              <Loader2 className="w-6 h-6 mx-auto text-text-tertiary animate-spin" />
              <p className="text-xs text-text-tertiary mt-2">
                {t('tables.sectionRoster.selector.loading')}
              </p>
            </div>
          ) : candidatesQuery.isError ? (
            <p role="alert" className="py-8 text-center text-sm text-[rgb(var(--state-danger-fg))]">
              {t('tables.sectionRoster.selector.loadError')}
            </p>
          ) : visible.length === 0 ? (
            <p className="py-8 text-center text-sm text-text-tertiary">{emptyMessage}</p>
          ) : (
            <ul className="divide-y divide-border-secondary">
              {visible.map((student) => {
                const isSelected = selectedIds.has(student.studentId)
                const blocked = !!student.otherSection
                const disabled = isEnrolling || blocked || (!isSelected && !canSelectMore)
                const error = rowErrors.get(student.studentId)
                return (
                  <li
                    key={student.studentId}
                    className={`flex items-center gap-3 px-4 py-3 ${
                      isSelected ? 'bg-[rgb(var(--state-info-bg)/0.18)]' : ''
                    } ${disabled && !isSelected ? 'opacity-60' : ''}`}
                  >
                    <Checkbox
                      className="flex-1 min-w-0"
                      checked={isSelected}
                      onChange={() => toggleStudent(student.studentId)}
                      disabled={disabled}
                      label={student.displayName}
                      description={
                        <>
                          {student.studentNumber && `#${student.studentNumber} · `}
                          {gradeText(student.gradeLevel)}
                          {error && (
                            <span
                              role="alert"
                              className="block mt-1 text-xs text-[rgb(var(--state-danger-fg))]"
                            >
                              {error}
                            </span>
                          )}
                        </>
                      }
                    />
                    {blocked && (
                      <span className="flex-shrink-0 px-2 py-0.5 text-xs rounded-full bg-surface-secondary text-text-secondary">
                        {t('tables.sectionRoster.selector.inOtherSection', {
                          section: student.otherSection,
                        })}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        {candidatesQuery.data?.truncated && (
          <p className="px-1 pt-2 text-xs text-text-tertiary">
            {t('tables.sectionRoster.selector.truncated')}
          </p>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between pt-3 px-1">
          <span className="text-xs text-text-tertiary" aria-live="polite">
            {progress
              ? t('tables.sectionRoster.selector.enrolling', progress)
              : t('tables.sectionRoster.selector.selected', { count: selectedIds.size })}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={isEnrolling}
              className="px-4 py-2 text-sm font-medium text-[rgb(var(--text-secondary))] bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary))] rounded-lg hover:bg-[rgb(var(--background-secondary))] transition-colors disabled:opacity-50"
            >
              {t('tables.sectionRoster.selector.cancel')}
            </button>
            <button
              type="button"
              onClick={handleEnroll}
              disabled={selectedIds.size === 0 || isEnrolling}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-[rgb(var(--action-primary-fg))] bg-[rgb(var(--action-primary-bg))] rounded-lg hover:bg-[rgb(var(--action-primary-bg-hover))] transition-colors disabled:opacity-50"
            >
              {isEnrolling ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              {selectedIds.size > 0
                ? t('tables.sectionRoster.selector.enrollCount', { count: selectedIds.size })
                : t('tables.sectionRoster.selector.enroll')}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
