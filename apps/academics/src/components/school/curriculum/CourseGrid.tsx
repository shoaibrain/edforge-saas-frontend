/**
 * Curriculum (/curriculum): the school's courses by grade and who teaches
 * them. Wide screens read it as a grid, a phone one grade at a time. Only what
 * differs gets ink: no teacher yet, or a grade whose sections have different
 * teachers. A course's name opens the course.
 */

import { useState } from 'react'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { useResourcePermissions } from '@edforge/abac'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { localDigits } from '@edforge/date-utils'
import { Button, ErrorState, GroupedList, ListFilterEmpty, ListRow, PageHero, SearchBar, Skeleton, useIsPhone } from '@edforge/ui'
import { NativeSelect } from '@edforge/ui/forms'
import { Plus } from 'lucide-react'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAllSchoolCourses } from '../../../hooks/useCourses'
import { useAllSchoolSections } from '../../../hooks/useSections'
import { useCurrentAcademicYear } from '../../../hooks/useSchool'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { useAcademicsI18n } from '../../../lib/i18n'
import { gradeRuns, gridCell, vacancies, type GridCell } from '../../../lib/school/course-grid'
import { CopyOfferings } from './CopyOfferings'
import { CoursesFirstRun } from './CoursesFirstRun'
import { gradeName } from './labels'

export function CourseGrid() {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const navigate = useNavigate()
  const router = useRouter()
  const phone = useIsPhone()
  const schoolId = useActiveSchoolId() || ''
  const perms = useResourcePermissions('courses')
  const courses = useAllSchoolCourses(schoolId)
  const grades = useSchoolEnabledGradeOptions(schoolId || null)
  const year = useCurrentAcademicYear(schoolId)
  const yearName = useYearLabel()(year.data)
  const { sections, isLoading: sectionsLoading } = useAllSchoolSections(schoolId, year.data?.yearId)
  const [query, setQuery] = useState('')
  const [run, setRun] = useState<number>()
  const [grade, setGrade] = useState<string>()

  const n = (value: number) => localDigits(formatNumber(value), i18n.language)
  const active = courses.courses.filter((c) => c.isActive !== false)
  const order = grades.options.map((o) => o.value)
  const runs = gradeRuns(order, active)
  const columns = runs[run ?? runs.length - 1] ?? []
  const used = runs.flat()
  const phoneGrade = grade && used.includes(grade) ? grade : columns[0]
  const q = query.trim().toLowerCase()
  const shown = active
    .filter((c) => !q || c.courseName.toLowerCase().includes(q) || (c.courseCode ?? '').toLowerCase().includes(q))
    .sort((a, b) => a.courseName.localeCompare(b.courseName, undefined, { numeric: true }))

  const periods = (c: (typeof active)[number]) => {
    const count = (c as { periodsPerWeek?: number }).periodsPerWeek
    return count ? t('curriculumModule.grid.periods', { count, n: n(count) }) : undefined
  }
  const cellText = (cell: GridCell) =>
    cell.kind === 'none' ? [] : cell.kind === 'vacant' ? [t('curriculumModule.grid.vacant')] : cell.kind === 'one' ? [cell.teacher] : cell.lines.map((l) => `${l.sections.join(', ')} ${l.teacher ?? t('curriculumModule.grid.vacant')}`)
  const open = (courseId: string) => {
    const to = { to: '/curriculum/$courseId', params: { courseId }, search: { tab: undefined } } as never
    return { href: router.buildLocation(to).publicHref, onPress: () => void navigate(to) }
  }

  const loading = courses.isLoading || grades.isLoading || year.isLoading || sectionsLoading
  const add = () => void navigate({ to: '/curriculum/create' })
  const link = (tab: 'courses' | 'standards', label: string) => (
    <Button variant="ghost" size="sm" onClick={() => void navigate({ search: { tab } as never })}>
      {label}
    </Button>
  )

  const facts = [
    t('curriculumModule.count', { count: active.length, n: n(active.length) }),
    t('curriculumModule.grid.grades', { count: used.length, n: n(used.length) }),
    t('curriculumModule.grid.without', { count: vacancies(active, used, sections), n: n(vacancies(active, used, sections)) }),
  ].join(' · ')

  return (
    <div className="flex flex-col gap-4 p-4 lg:p-6">
      <PageHero
        variant="page"
        className="pb-0 md:pb-0"
        back={{ label: t('curriculumModule.back'), href: '/academics', onClick: () => void navigate({ to: '/', search: {} as never }), everyWidth: true }}
        title={t('school.curriculum.title')}
        description={yearName}
        primary={perms.create && active.length > 0 ? { label: t('curriculumModule.actions.addCourse'), icon: <Plus className="h-4 w-4" aria-hidden="true" />, onClick: add } : undefined}
      />
      {loading ? (
        <div className="space-y-3" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14 rounded-lg" />
          ))}
        </div>
      ) : courses.isError && active.length === 0 ? (
        <ErrorState title={t('school.curriculum.firstRun.error')} onRetry={courses.retry} />
      ) : courses.courses.length === 0 ? (
        <CoursesFirstRun year={yearName} onAdd={perms.create ? add : undefined} />
      ) : (
        <>
          <p className="m-0 text-phone-footnote text-[rgb(var(--text-secondary))]">{facts}</p>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-full sm:w-60">
              <SearchBar value={query} onChange={setQuery} placeholder={t('phoneLists.curriculum.search')} debounceMs={0} minChars={1} />
            </div>
            {phone ? (
              <NativeSelect aria-label={t('curriculumModule.grid.grade')} value={phoneGrade ?? ''} onChange={(v) => setGrade(v ?? undefined)} options={used.map((g) => ({ value: g, label: gradeName(g, t) }))} className="w-40" />
            ) : runs.length > 1 ? (
              <NativeSelect
                aria-label={t('curriculumModule.grid.grade')}
                value={String(run ?? runs.length - 1)}
                onChange={(v) => setRun(Number(v))}
                options={runs.map((r, i) => ({ value: String(i), label: r.length === 1 ? gradeName(r[0]!, t) : t('curriculumModule.grid.range', { from: gradeName(r[0]!, t), to: gradeName(r[r.length - 1]!, t) }) }))}
                className="w-56"
              />
            ) : null}
            <span className="flex-1" />
            <CopyOfferings schoolId={schoolId} grades={used} />
            {link('courses', t('curriculumModule.grid.allCourses'))}
            {link('standards', t('curriculumModule.tabs.standards'))}
          </div>
          {shown.length === 0 ? (
            <ListFilterEmpty listName={t('phoneLists.curriculum.list')} onClear={() => setQuery('')} />
          ) : phone ? (
            <GroupedList header={phoneGrade ? gradeName(phoneGrade, t) : ''}>
              {shown
                .map((c) => ({ c, cell: gridCell(c, phoneGrade ?? '', sections) }))
                .filter(({ cell }) => cell.kind !== 'none')
                .map(({ c, cell }) => (
                  <ListRow key={c.courseId} title={c.courseName} subtitle={[periods(c), cellText(cell).join(', ')].filter(Boolean).join(' · ')} {...open(c.courseId)} />
                ))}
            </GroupedList>
          ) : (
            <div
              role="table"
              aria-label={t('curriculumModule.grid.label')}
              className="grid overflow-hidden rounded-xl bg-[rgb(var(--background-secondary))]"
              style={{ gridTemplateColumns: `minmax(10rem,1.1fr) repeat(${columns.length}, minmax(0,1fr))` }}
            >
              <div role="row" className="contents">
                <span role="columnheader" className="px-3.5 pt-3.5 pb-2.5 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{t('curriculumModule.grid.course')}</span>
                {columns.map((g) => (
                  <span key={g} role="columnheader" className="px-3.5 pt-3.5 pb-2.5 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{gradeName(g, t)}</span>
                ))}
              </div>
              {shown.map((c) => {
                const to = open(c.courseId)
                return (
                  <div key={c.courseId} role="row" className="contents">
                    <span role="rowheader" className="min-w-0 border-t-[0.5px] border-[rgb(var(--separator))] px-3.5 py-3">
                      <a href={to.href} onClick={(e) => { e.preventDefault(); to.onPress() }} className="block text-phone-subhead font-semibold text-[rgb(var(--text-primary))] no-underline">{c.courseName}</a>
                      <span className="block text-phone-footnote text-[rgb(var(--text-secondary))]">{[c.courseCode, periods(c)].filter(Boolean).join(' · ')}</span>
                    </span>
                    {columns.map((g) => {
                      const cell = gridCell(c, g, sections)
                      return (
                        <span
                          key={g}
                          role="cell"
                          className={`min-w-0 border-t-[0.5px] border-[rgb(var(--separator))] px-3.5 py-3 text-phone-footnote ${cell.kind === 'vacant' ? 'font-semibold text-[rgb(var(--state-warning-fg))]' : cell.kind === 'split' ? 'text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-secondary))]'}`}
                        >
                          {cellText(cell).map((line) => (
                            <span key={line} className="block">{line}</span>
                          ))}
                        </span>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}
