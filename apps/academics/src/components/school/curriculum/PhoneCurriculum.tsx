/**
 * Curriculum on an upright phone (#756 §6.2, P5, CU-1): a plain list, not
 * the desktop dashboard. Opened from the Academics overview's Curriculum
 * tile, it is a pushed screen with "‹ Academics". The school's active courses
 * by subject, each with its grades, then the inactive ones; a search over
 * names and codes; a tap opens the course. Someone who edits courses sees
 * what a course needs checking as its pill, the same checks the tile counts.
 *
 * Reads the all-pages course list the overview tile and the course pages
 * use, and the school's grades, so opening it from the tile reads nothing new.
 */
import { useMemo, useState } from 'react'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { useResourcePermissions } from '@edforge/abac'
import { Plus } from 'lucide-react'
import { Button, GroupedList, ListFilterEmpty, ListRow, MobilePageFrame, SearchBar } from '@edforge/ui'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAllSchoolCourses } from '../../../hooks/useCourses'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { useAcademicsI18n } from '../../../lib/i18n'
import { courseFacts, groupFacts, type CourseFacts } from '../../../lib/school/curriculum'
import { gradeListLabel } from '../../../lib/exams/grades'
import { sortGradeCodes } from '../../../schemas/course.form'
import type { CourseWave1 } from '../../../types/wave1'
import { gradeName } from './labels'
import { CoursesFirstRun } from './CoursesFirstRun'
import { useCurrentAcademicYear } from '../../../hooks/useSchool'
import { useYearLabel } from '../../../hooks/useYearLabel'

const byName = (a: CourseFacts<CourseWave1>, b: CourseFacts<CourseWave1>) => a.course.courseName.localeCompare(b.course.courseName, undefined, { numeric: true })

export function PhoneCurriculum() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const router = useRouter()
  const schoolId = useActiveSchoolId() || ''
  const perms = useResourcePermissions('courses')
  const courses = useAllSchoolCourses(schoolId)
  const grades = useSchoolEnabledGradeOptions(schoolId || null)
  const year = useYearLabel()(useCurrentAcademicYear(schoolId).data)
  const [query, setQuery] = useState('')

  const schoolGrades = useMemo(() => grades.options.map((o) => o.value), [grades.options])
  const facts = useMemo(() => (grades.isLoading ? [] : courseFacts(courses.courses, schoolGrades)), [courses.courses, schoolGrades, grades.isLoading])
  const q = query.trim().toLowerCase()
  const shown = facts.filter((f) => !q || f.course.courseName.toLowerCase().includes(q) || (f.course.courseCode ?? '').toLowerCase().includes(q))
  const active = groupFacts(shown.filter((f) => f.course.isActive !== false)).map((g) => ({ key: g.group, label: t(`school.curriculum.group.${g.group}`), facts: [...g.facts].sort(byName) }))
  const inactive = shown.filter((f) => f.course.isActive === false).sort(byName)
  const sections = inactive.length > 0 ? [...active, { key: 'inactive', label: t('school.curriculum.inactive'), facts: inactive }] : active

  // "Grade 7", "Grades 6–8", "Nursery".
  const gradesOf = (codes: readonly string[]) => {
    const sorted = sortGradeCodes([...new Set(codes)])
    if (sorted.length === 0) return undefined
    if (sorted.length === 1) return gradeName(sorted[0]!, t)
    return t('phoneLists.curriculum.grades', { grades: gradeListLabel(sorted, schoolGrades, (c) => gradeName(c, t)) })
  }
  const open = (courseId: string) => {
    const to = { to: '/curriculum/$courseId', params: { courseId }, search: { tab: undefined } } as const
    return { href: router.buildLocation(to as never).publicHref, onPress: () => void navigate(to as never) }
  }
  const home = { to: '/' } as const
  const state = courses.isLoading || grades.isLoading ? 'loading' : courses.isError && facts.length === 0 ? 'error' : 'ready'
  const listName = t('phoneLists.curriculum.list')

  return (
    <MobilePageFrame
      title={t('school.curriculum.title')}
      chrome="pushed"
      back={{ label: t('curriculumModule.back'), href: router.buildLocation(home as never).publicHref, onPress: () => void navigate(home as never) }}
      state={state}
      onRetry={courses.retry}
      errorTitle={t('school.curriculum.firstRun.error')}
      trailing={
        perms.create && (state !== 'ready' || facts.length > 0) ? (
          <Button variant="ghost" size="icon" aria-label={t('curriculumModule.actions.addCourse')} onClick={() => void navigate({ to: '/curriculum/create' })}>
            <Plus className="h-5 w-5" aria-hidden="true" />
          </Button>
        ) : undefined
      }
      accessory={facts.length > 0 ? <SearchBar value={query} onChange={setQuery} placeholder={t('phoneLists.curriculum.search')} debounceMs={0} minChars={1} /> : undefined}
    >
      {facts.length === 0 ? (
        <CoursesFirstRun year={year} onAdd={perms.create ? () => void navigate({ to: '/curriculum/create' }) : undefined} />
      ) : sections.length === 0 ? (
        <ListFilterEmpty listName={listName} onClear={() => setQuery('')} />
      ) : (
        sections.map((s) => (
          <GroupedList key={s.key} header={s.label}>
            {s.facts.map((f) => {
              const check = perms.edit ? f.checks[0] : undefined
              return (
                <ListRow
                  key={f.course.courseId}
                  title={f.course.courseName}
                  subtitle={gradesOf(f.course.gradeLevels ?? [])}
                  status={check ? { tone: 'warning', label: t(`phoneLists.curriculum.check.${check}`) } : undefined}
                  {...open(f.course.courseId)}
                />
              )
            })}
          </GroupedList>
        ))
      )}
    </MobilePageFrame>
  )
}
