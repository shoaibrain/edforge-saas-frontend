/**
 * The Standards tab "By course" view: each active course that lists standards
 * from the catalogue, with those standards and, per grade, how many outcomes
 * it plans to cover and how many this year's classwork and exams checked.
 */
import { useMemo } from 'react'
import { StackBar } from '@edforge/ui'
import { normalise } from '../../../lib/school/standards'
import type { CourseResponseDto } from '@aibrains/shared-types'
import type { CourseStandardIds, LearningStandard, StandardsCoverageRow } from '../../../types/wave1'
import { gradeName, type Translate } from './labels'
import type { Coverage } from './StandardsTree'

export interface CourseStandardsListProps {
  /** Active courses whose `learningStandardIds` are not empty. */
  courses: ReadonlyArray<CourseResponseDto & CourseStandardIds>
  /** Active courses that list no catalogue standard. */
  withoutStandards: number
  catalogue: readonly LearningStandard[]
  coverage: Coverage
  query: string
  grade: string | null
  writes: boolean
  t: Translate
}

export function CourseStandardsList({ courses, withoutStandards, catalogue, coverage, query, grade, writes, t }: CourseStandardsListProps) {
  const byId = useMemo(() => new Map(catalogue.map((s) => [s.learningStandardId, s])), [catalogue])
  const rowsByCourse = useMemo(() => {
    const map = new Map<string, StandardsCoverageRow[]>()
    if (coverage.status === 'ready') for (const r of coverage.rows) map.set(r.courseId, [...(map.get(r.courseId) ?? []), r])
    return map
  }, [coverage])

  const q = normalise(query)
  const shown = courses
    .map((course) => ({ course, standards: (course.learningStandardIds ?? []).map((id) => byId.get(id)).filter((s): s is LearningStandard => !!s) }))
    .filter(({ course, standards }) =>
      (!grade || (course.gradeLevels ?? []).some((g) => normalise(g) === normalise(grade)))
      && (!q || [course.courseName, course.courseCode, ...standards.map((s) => s.learningStandardItemCode)].some((v) => normalise(v ?? '').includes(q))))
    .sort((a, b) => a.course.courseCode.localeCompare(b.course.courseCode))

  if (courses.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.5)] px-6 py-12 text-center">
        <p className="font-semibold text-[rgb(var(--text-primary))]">{t('school.curriculum.standards.courses.emptyTitle')}</p>
        <p className="max-w-md text-sm text-[rgb(var(--text-secondary))]">
          {writes ? t('school.curriculum.standards.courses.emptyBodyOn') : t('school.curriculum.standards.courses.emptyBodyOff')}
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {shown.length === 0 ? (
        <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('school.curriculum.standards.courses.noMatch')}</p>
      ) : (
        <ul aria-label={t('school.curriculum.standards.courses.label')} className="flex flex-col gap-3">
          {shown.map(({ course, standards }) => {
            const missing = (course.learningStandardIds?.length ?? 0) - standards.length
            const rows = (rowsByCourse.get(course.courseId) ?? []).filter((r) => !grade || normalise(r.gradeLevel) === normalise(grade))
            return (
              <li key={course.courseId} aria-label={course.courseName} className="flex flex-col gap-3 rounded-2xl bg-[rgb(var(--background-secondary))] p-4">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <b className="font-semibold text-[rgb(var(--text-primary))]">{course.courseName}</b>
                  <span className="font-mono text-xs text-[rgb(var(--text-tertiary))]">{course.courseCode}</span>
                  <span className="flex-1" />
                  <span className="text-sm text-[rgb(var(--text-secondary))]">{t('school.curriculum.standards.courses.standardsCount', { count: course.learningStandardIds?.length ?? 0 })}</span>
                </div>
                {rows.length > 0 && (
                  <div className="flex flex-col gap-2">
                    {rows.map((r) => (
                      <div key={r.gradeLevel} className="grid grid-cols-1 items-center gap-x-3 gap-y-1 text-sm sm:grid-cols-3">
                        <span className="font-semibold text-[rgb(var(--text-primary))]">{gradeName(r.gradeLevel, t)}</span>
                        <StackBar
                          label={t('school.curriculum.standards.courses.gradeBar', { assessed: r.assessed, aligned: r.aligned })}
                          parts={[
                            { value: r.assessed, tone: 'done' },
                            { value: r.aligned - r.assessed, tone: 'rest' },
                          ]}
                        />
                        <span className="text-[rgb(var(--text-secondary))]">{t('school.curriculum.standards.courses.gradeLine', { aligned: r.aligned, assessed: r.assessed })}</span>
                      </div>
                    ))}
                  </div>
                )}
                <ul aria-label={t('school.curriculum.standards.courses.listOf', { name: course.courseName })} className="flex flex-col gap-1.5">
                  {standards.map((s) => (
                    <li key={s.learningStandardId} className="flex items-start gap-2.5 text-sm">
                      <span className="inline-flex h-6 flex-none items-center rounded-md bg-[rgb(var(--background-tertiary))] px-2 font-mono text-xs font-semibold text-[rgb(var(--text-primary))]">
                        {s.learningStandardItemCode}
                      </span>
                      <span className="text-[rgb(var(--text-secondary))]">{s.description}</span>
                    </li>
                  ))}
                </ul>
                {missing > 0 && <p className="text-xs text-[rgb(var(--state-warning-fg))]">{t('school.curriculum.standards.courses.missing', { count: missing })}</p>}
              </li>
            )
          })}
        </ul>
      )}
      {withoutStandards > 0 && <p className="text-sm text-[rgb(var(--text-secondary))]">{t('school.curriculum.standards.courses.without', { count: withoutStandards })}</p>}
    </div>
  )
}
