/**
 * Course details (plan §5.4, CourseDetail.dc.html):
 * a banner in the course's own hue, a facts line, and tabs About · Classes ·
 * Learning goals (`?tab` keeps overview | sections | standards so old links
 * work). Learning goals render only while `acadStandards` is on. Exams by
 * course are derived from the year's exam papers until B21.
 */
import { roomText } from '../../../lib/room-text'
import { useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import type { CourseResponseDto, ExamResponseDto, SectionResponseDto } from '@aibrains/shared-types'
import { useAcadFlag, useResourcePermissions, usePermission } from '@edforge/abac'
import { BandAction, Drawer, EmptyState, FactsLine, FilterChips, Flag, InlineAlert, MoreMenu, PulseBand, PulseSection, SectionCard, StackBar, Tabs, TodoCards, cn, type TodoCard } from '@edforge/ui'
import { courseHue } from '@edforge/ui/components/course-hue'
import { formatSchoolDate } from '@edforge/date-utils'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { ExamStatusChip } from '../../exams/ExamStatusChip'
import { useSections, flattenSectionPages } from '../../../hooks/useSections'
import { useCourseExams } from '../../../hooks/useCourseExams'
import { useLearningStandards } from '../../../hooks/useStandards'
import { useUpdateCourse, courseKeys } from '../../../hooks/useCourses'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { useCurrentAcademicYear } from '../../../hooks/useSchool'
import { getCourse } from '../../../services/academics.service'
import { getStandardsCoverage } from '../../../services/standards.service'
import { goalGroups, withStandards, withoutStandard, type GoalFilter } from '../../../lib/curriculum/learning-goals'
import { gradeListLabel } from '../../../lib/exams/grades'
import { getCourseSubjectLabel, getCourseTypeLabel, getCurriculumLabel, getDurationLabel } from '../../../schemas/course.form'
import { CourseStandardsPicker } from '../course-page/CourseStandardsPicker'
import { useAcademicsI18n } from '../../../lib/i18n'

type Tab = 'overview' | 'sections' | 'standards'

/** Course fields the backend sends that the installed shared-types does not name yet. */
type Course = CourseResponseDto & { requirement?: string; learningStandardIds?: string[]; curriculumRef?: string }

const BANNER: Record<string, string> = {
  teal: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  blue: 'bg-[rgb(var(--area-finance-soft))] text-[rgb(var(--area-finance-ink))]',
  violet: 'bg-[rgb(var(--area-academics-soft))] text-[rgb(var(--area-academics-ink))]',
  orange: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  gold: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  red: 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]',
}
const CIRCLE: Record<string, string> = {
  teal: 'bg-[rgb(var(--tint)/0.18)]',
  blue: 'bg-[rgb(var(--area-finance-mark)/0.18)]',
  violet: 'bg-[rgb(var(--area-academics-mark)/0.18)]',
  orange: 'bg-[rgb(var(--state-warning-mark)/0.18)]',
  gold: 'bg-[rgb(var(--state-warning-mark)/0.18)]',
  red: 'bg-[rgb(var(--action-danger-bg)/0.18)]',
}

export interface CourseDetailViewProps {
  course: CourseResponseDto
  schoolId: string
  tab: Tab
  onTab: (tab: Tab) => void
  onToggleActive: () => void
}

export function CourseDetailView({ course: dto, schoolId, tab, onTab, onToggleActive }: CourseDetailViewProps) {
  const course = dto as Course
  const { t, formatNumber } = useAcademicsI18n()
  const language = useTranslation().i18n?.language
  const k = (key: string, o?: Record<string, unknown>) => t(`curriculumModule.detailW4.${key}`, o)
  const navigate = useNavigate()
  const standardsOn = useAcadFlag('acadStandards')
  const perms = useResourcePermissions('courses')
  const canCreateClass = usePermission('create', 'classrooms', schoolId)
  const year = useCurrentAcademicYear(schoolId, !!schoolId).data
  const yearLabel = useYearLabel()(year)
  const sectionsQuery = useSections({ schoolId, filters: { courseId: course.courseId } })
  const sections = flattenSectionPages(sectionsQuery.data)
  const students = sections.reduce((n, s) => n + (s.currentEnrollment ?? 0), 0)
  const exams = useCourseExams(course.courseId, schoolId, year?.yearId)
  const hue = /crayon-(\w+)\)/.exec(courseHue(course.courseName).mark)?.[1] ?? 'violet'
  const grades = gradeListLabel(course.gradeLevels ?? [])
  const plannedCount = standardsOn ? (course.learningStandardIds ?? []).length : 0

  const tabs = [
    { id: 'overview', label: k('tabs.about'), panelId: 'course-panel-overview' },
    { id: 'sections', label: k('tabs.classes'), count: sections.length, panelId: 'course-panel-sections' },
    ...(standardsOn ? [{ id: 'standards', label: k('tabs.goals'), count: plannedCount, panelId: 'course-panel-standards' }] : []),
  ]
  const active: Tab = tab === 'standards' && !standardsOn ? 'overview' : tab

  return (
    <div className="flex min-h-full flex-col gap-5 p-6">
      <section aria-label={k('banner')} className={cn('relative overflow-hidden rounded-3xl px-6 py-6', BANNER[hue])}>
        <span aria-hidden="true" className={cn('absolute -right-10 -top-12 h-48 w-48 rounded-full', CIRCLE[hue])} />
        <span aria-hidden="true" className={cn('absolute -bottom-16 right-24 h-36 w-36 rounded-full', CIRCLE[hue])} />
        <div className="relative flex flex-wrap items-start gap-4">
          <div className="min-w-0 grow basis-64">
            <button type="button" className="mb-2 text-sm font-medium opacity-80 hover:underline" onClick={() => navigate({ to: '/curriculum', search: { tab: 'courses' } as never })}>
              ← {k('back')}
            </button>
            <span className="mb-2 inline-flex rounded-md bg-[rgb(var(--background-secondary)/0.7)] px-2 py-0.5 font-mono text-xs font-semibold">{course.courseCode}</span>
            <h1 className="text-3xl font-bold tracking-tight text-[rgb(var(--text-primary))]">{course.courseName}</h1>
            <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">
              {k('line', { requirement: course.requirement ? k(`requirement.${course.requirement}`) : getCourseTypeLabel(course.courseType), subject: getCourseSubjectLabel(course), grades: grades || '—', year: yearLabel })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn('inline-flex h-7 items-center rounded-md px-2.5 text-xs font-semibold', course.isActive ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]')}>
              {course.isActive ? k('active') : k('inactive')}
            </span>
            {perms.edit && (
              <BandAction tone="primary" icon={<Pencil className="h-4 w-4" />} onClick={() => navigate({ to: '/curriculum/$courseId/edit', params: { courseId: course.courseId } })}>
                {k('edit')}
              </BandAction>
            )}
            {perms.edit && <MoreMenu label={k('more')} items={[{ label: course.isActive ? k('makeInactive') : k('makeActive'), onSelect: onToggleActive }, { label: k('print'), onSelect: () => window.print() }]} />}
          </div>
        </div>
      </section>

      <FactsLine
        label={k('facts')}
        items={[
          { value: formatNumber(course.credits ?? 0), label: k('creditHours', { count: course.credits ?? 0 }) },
          ...(course.periodsPerWeek ? [{ value: formatNumber(course.periodsPerWeek), label: k('periods') }] : []),
          { value: formatNumber(sections.length), label: k('classes', { count: sections.length }) },
          { value: formatNumber(students), label: k('students', { count: students }) },
          { value: exams.isLoading ? '—' : formatNumber(exams.exams.length), label: k('exams', { count: exams.exams.length }) },
          { label: k('area', { area: getCourseSubjectLabel(course) }) },
        ]}
      />

      <Tabs aria-label={k('tabs.label')} value={active} onChange={(v) => onTab(v as Tab)} tabs={tabs} />
      <div id={`course-panel-${active}`} role="tabpanel" aria-labelledby={`course-panel-${active}-tab`}>
        {active === 'overview' && <CourseAbout course={course} exams={exams.exams} examPapers={exams.papersByExam} canEdit={perms.edit} language={language} />}
        {active === 'sections' && <CourseClasses course={course} sections={sections} loading={sectionsQuery.isLoading} students={students} yearLabel={yearLabel} canCreate={canCreateClass} />}
        {active === 'standards' && standardsOn && <LearningGoals course={course} schoolId={schoolId} yearId={year?.yearId} yearLabel={yearLabel} canEdit={perms.edit} />}
      </div>
    </div>
  )
}

function CourseAbout({ course: dto, exams, examPapers, canEdit, language }: { course: CourseResponseDto; exams: ExamResponseDto[]; examPapers: Map<string, { examCourseId: string; maxMarks: number }>; canEdit: boolean; language?: string }) {
  const course = dto as Course
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`curriculumModule.detailW4.about.${key}`, o)
  const navigate = useNavigate()
  const edit = (anchor: string) => navigate({ to: '/curriculum/$courseId/edit', params: { courseId: course.courseId }, hash: anchor })
  const day = (d?: string) => (d ? formatSchoolDate(d.slice(0, 10), 'medium', { language }) : '—')
  const live = exams.find((e) => e.status === 'in_progress')
  const next = exams.filter((e) => e.status === 'scheduled').sort((a, b) => a.startDate.localeCompare(b.startDate))[0]
  const now: TodoCard[] = [
    ...(live ? [{ id: 'live', tone: 'orange' as const, title: k('nowLive', { name: live.examName }), body: k('nowLiveBody', { date: day(live.endDate) }), cta: k('nowLiveCta'), onClick: () => navigate({ to: '/exams/$examId', params: { examId: live.examId }, search: { tab: 'marks', paper: examPapers.get(live.examId)?.examCourseId } as never }) }] : []),
    ...(next ? [{ id: 'next', tone: 'blue' as const, title: k('nowNext', { name: next.examName }), body: k('nowNextBody', { date: day(next.startDate), marks: examPapers.get(next.examId)?.maxMarks ?? '—' }), cta: k('nowNextCta'), onClick: () => navigate({ to: '/exams/$examId', params: { examId: next.examId }, search: {} as never }) }] : []),
  ].slice(0, 3)
  const objectives = (course as { objectives?: string[] }).objectives ?? []
  const materials = ((course as { textbooks?: Array<{ title?: string } | string> }).textbooks ?? []).map((m) => (typeof m === 'string' ? m : (m.title ?? '')))
  const rows: Array<[string, string]> = [
    [k('subject'), getCourseSubjectLabel(course)],
    [k('requirement'), course.requirement ? t(`curriculumModule.detailW4.requirement.${course.requirement}`) : '—'],
    [k('type'), getCourseTypeLabel(course.courseType)],
    [k('curriculum'), course.curriculumRef ? getCurriculumLabel(course.curriculumRef) : '—'],
    [k('duration'), course.typicalDuration ? getDurationLabel(course.typicalDuration) : '—'],
    [k('code'), course.courseCode],
    [k('grades'), gradeListLabel(course.gradeLevels ?? []) || '—'],
  ]
  return (
    <div className="flex flex-col gap-5">
      {now.length > 0 && (
        <section aria-labelledby="course-now" className="flex flex-col gap-2">
          <h2 id="course-now" className="text-lg font-semibold text-[rgb(var(--text-primary))]">{k('now')}</h2>
          <TodoCards label={k('now')} items={now} />
        </section>
      )}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-5">
          <SectionCard title={k('description')} actions={canEdit ? <button type="button" className="text-sm font-semibold text-[rgb(var(--area-academics-ink))] hover:underline" onClick={() => edit('description')}>{k('editLink')}</button> : undefined}>
            <p className="whitespace-pre-line text-sm text-[rgb(var(--text-secondary))]">{course.description || k('noDescription')}</p>
          </SectionCard>
          <SectionCard title={k('objectives')} actions={canEdit ? <button type="button" className="text-sm font-semibold text-[rgb(var(--area-academics-ink))] hover:underline" onClick={() => edit('objectives')}>{k('editLink')}</button> : undefined}>
            {objectives.length ? <ul className="list-disc space-y-1 pl-5 text-sm text-[rgb(var(--text-secondary))]">{objectives.map((o) => <li key={o}>{o}</li>)}</ul> : <p className="text-sm text-[rgb(var(--text-secondary))]">{k('noObjectives')}</p>}
          </SectionCard>
          <SectionCard title={k('materials')} actions={canEdit ? <button type="button" className="text-sm font-semibold text-[rgb(var(--area-academics-ink))] hover:underline" onClick={() => edit('materials')}>{k('addLink')}</button> : undefined}>
            {materials.filter(Boolean).length ? <ul className="list-disc space-y-1 pl-5 text-sm text-[rgb(var(--text-secondary))]">{materials.filter(Boolean).map((m) => <li key={m}>{m}</li>)}</ul> : <p className="text-sm text-[rgb(var(--text-secondary))]">{k('noMaterials')}</p>}
          </SectionCard>
        </div>
        <div className="flex flex-col gap-5">
          <SectionCard title={k('classification')}>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
              {rows.map(([dt, dd]) => (
                <div key={dt} className="contents">
                  <dt className="text-[rgb(var(--text-tertiary))]">{dt}</dt>
                  <dd className="text-[rgb(var(--text-primary))]">{dd}</dd>
                </div>
              ))}
            </dl>
          </SectionCard>
          <SectionCard title={k('inExams')}>
            {exams.length === 0 ? (
              <p className="text-sm text-[rgb(var(--text-secondary))]">{k('noExams')}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {exams.map((e) => (
                  <li key={e.examId}>
                    <button type="button" className="flex w-full items-center gap-2 text-left text-sm hover:underline" onClick={() => navigate({ to: '/exams/$examId', params: { examId: e.examId }, search: {} as never })}>
                      <span className="min-w-0 flex-1 truncate font-medium text-[rgb(var(--text-primary))]">{e.examName}</span>
                      <span className="text-xs text-[rgb(var(--text-tertiary))]">{k('fullMarks', { marks: examPapers.get(e.examId)?.maxMarks ?? '—' })}</span>
                      <ExamStatusChip status={e.status} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
          <SectionCard title={k('record')}>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
              <dt className="text-[rgb(var(--text-tertiary))]">{k('created')}</dt>
              <dd>{day(course.createdAt)}</dd>
              <dt className="text-[rgb(var(--text-tertiary))]">{k('updated')}</dt>
              <dd>{day(course.updatedAt)}</dd>
            </dl>
          </SectionCard>
        </div>
      </div>
    </div>
  )
}

function CourseClasses({ course, sections, loading, students, yearLabel, canCreate }: { course: CourseResponseDto; sections: SectionResponseDto[]; loading: boolean; students: number; yearLabel: string; canCreate: boolean }) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`curriculumModule.detailW4.classes.${key}`, o)
  const navigate = useNavigate()
  if (loading) return <p role="status" className="text-sm text-[rgb(var(--text-secondary))]">{k('loading')}</p>
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3 text-sm text-[rgb(var(--text-secondary))]">
        <span>
          <b className="font-semibold text-[rgb(var(--text-primary))]">{k('count', { count: sections.length })}</b> · {k('line', { students: formatNumber(students), year: yearLabel })}
        </span>
        <span className="flex-1" />
        {canCreate && (
          <BandAction tone="primary" icon={<Plus className="h-4 w-4" />} onClick={() => navigate({ to: '/classrooms/create', search: { courseId: course.courseId } as never })}>
            {k('add')}
          </BandAction>
        )}
      </div>
      {sections.length === 0 ? (
        <EmptyState title={k('emptyTitle')} description={k('emptyBody')} />
      ) : (
        <ul className="flex flex-col gap-2">
          {sections.map((s) => {
            const max = s.maxEnrollment ?? 0
            const cur = s.currentEnrollment ?? 0
            return (
              <li key={s.sectionId}>
                <button type="button" onClick={() => navigate({ to: '/classrooms/$sectionId', params: { sectionId: s.sectionId }, search: {} as never })} className="flex w-full flex-wrap items-center gap-4 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-4 py-3 text-left hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]">
                  <span className="min-w-0 flex-1">
                    <b className="block font-semibold text-[rgb(var(--text-primary))]">{s.sectionName || k('section', { section: s.sectionNumber })}</b>
                    <span className="block text-xs text-[rgb(var(--text-secondary))]">{[s.primaryTeacherName, s.roomNumber ? roomText(s.roomNumber, (room) => k('room', { room })) : '', s.periodName].filter(Boolean).join(' · ') || '—'}</span>
                  </span>
                  <span className="flex w-40 items-center gap-2">
                    <StackBar label={k('seats', { cur, max })} parts={[{ value: cur, tone: 'done' }, { value: Math.max(0, max - cur), tone: 'rest' }]} />
                    <span className="whitespace-nowrap text-xs tabular-nums text-[rgb(var(--text-secondary))]">{max ? `${cur} / ${max}` : cur}</span>
                  </span>
                  <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', s.isActive !== false ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]')}>
                    {s.isActive !== false ? k('open') : k('closed')}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function LearningGoals({ course: dto, schoolId, yearId, yearLabel, canEdit }: { course: CourseResponseDto; schoolId: string; yearId?: string; yearLabel: string; canEdit: boolean }) {
  const { t, formatNumber } = useAcademicsI18n()
  const course = dto as Course
  const k = (key: string, o?: Record<string, unknown>) => t(`curriculumModule.detailW4.goals.${key}`, o)
  const queryClient = useQueryClient()
  const catalogue = useLearningStandards(schoolId)
  const coverage = useQuery({ queryKey: ['standards-coverage', schoolId, yearId, course.courseId], queryFn: () => getStandardsCoverage(schoolId, yearId as string, course.courseId), enabled: !!yearId, retry: false })
  const update = useUpdateCourse()
  const [filter, setFilter] = useState<GoalFilter>('all')
  const [drawer, setDrawer] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const rows = useMemo(() => (coverage.data?.courses ?? []).filter((r) => r.courseId === course.courseId), [coverage.data, course.courseId])
  const summary = goalGroups(catalogue.data?.items ?? [], course.learningStandardIds ?? [], rows, filter)
  const all = goalGroups(catalogue.data?.items ?? [], course.learningStandardIds ?? [], rows, 'all')

  const savePatch = async (build: (current: string[] | undefined) => string[]) => {
    const fresh = await getCourse(course.courseId, schoolId)
    await update.mutateAsync({ courseId: course.courseId, schoolId, data: { learningStandardIds: build((fresh as Course).learningStandardIds) } as never })
    await queryClient.invalidateQueries({ queryKey: courseKeys.detail(course.courseId) })
  }

  if (coverage.isError) return <InlineAlert variant="danger" title={k('error')}><button type="button" className="font-semibold underline" onClick={() => coverage.refetch()}>{k('retry')}</button></InlineAlert>
  return (
    <div className="flex flex-col gap-4">
      <PulseBand
        label={k('band')}
        head={
          <>
            <span><b className="font-semibold text-[rgb(var(--text-primary))]">{k('title')}</b> · {k('head', { year: yearLabel })}</span>
            <span className="flex-1" />
            {canEdit && <BandAction tone="primary" icon={<Plus className="h-4 w-4" />} onClick={() => setDrawer(true)}>{k('align')}</BandAction>}
          </>
        }
      >
        <PulseSection tone="violet" label={k('planned')} value={formatNumber(all.planned)} unit={k('under', { count: all.competencies })} />
        <PulseSection tone="teal" label={k('assessed')} value={formatNumber(all.assessed)} unit={k('of', { n: all.planned })}>
          <StackBar label={k('assessedBar', { a: all.assessed, n: all.planned })} parts={[{ value: all.assessed, tone: 'done' }, { value: all.planned - all.assessed, tone: 'part' }]} />
        </PulseSection>
        <PulseSection tone="gold" label={k('todo')}>
          {all.planned - all.assessed > 0 ? <Flag tone="gold" count={all.planned - all.assessed} label={k('notYet')} pressed={filter === 'gap'} onClick={() => setFilter(filter === 'gap' ? 'all' : 'gap')} /> : <span className="text-sm text-[rgb(var(--text-secondary))]">{k('allAssessed')}</span>}
        </PulseSection>
      </PulseBand>
      <div className="flex flex-wrap items-center gap-2">
        <FilterChips label={k('chips')} chips={(['all', 'assessed', 'gap'] as const).map((id) => ({ id, label: k(`chip.${id}`), pressed: filter === id }))} onPick={(id) => setFilter(id as GoalFilter)} />
        <span className="ml-auto text-xs text-[rgb(var(--text-tertiary))]">{k('competencyKey')}</span>
      </div>
      {summary.groups.length === 0 ? (
        <EmptyState title={k('emptyTitle')} description={k('emptyBody')} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
          <table className="w-full text-sm">
            {summary.groups.map((g) => (
              <tbody key={g.competency?.learningStandardId ?? 'loose'}>
                {g.competency && (
                  <tr className="border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary)/0.6)]">
                    <th scope="rowgroup" colSpan={3} className="px-3 py-2 text-left font-normal">
                      <b className="font-mono font-semibold text-[rgb(var(--text-primary))]">{g.competency.learningStandardItemCode}</b> · {g.competency.description}
                      <span className="ml-2 rounded bg-[rgb(var(--area-academics-soft))] px-1.5 py-0.5 text-xs font-semibold text-[rgb(var(--area-academics-ink))]">{k('competency')}</span>
                      <span className="ml-2 text-xs text-[rgb(var(--text-tertiary))]">{k('groupLine', { aligned: g.aligned ? k('alignedAll') : k('alignedSome'), n: g.total, a: g.assessedCount })}</span>
                    </th>
                    <td className="px-3 py-2 text-right">
                      {g.aligned && canEdit && (
                        <button type="button" aria-label={k('removeAria', { code: g.competency.learningStandardItemCode })} className="text-[rgb(var(--state-danger-fg))]" onClick={() => void savePatch((cur) => withoutStandard(cur, g.competency!.learningStandardId))}>
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </td>
                  </tr>
                )}
                {g.outcomes.map((o) => (
                  <tr key={o.standard.learningStandardId} className="border-t border-[rgb(var(--border-secondary))]">
                    <td className="px-3 py-2 font-mono text-xs">{o.standard.learningStandardItemCode}</td>
                    <td className="px-3 py-2">
                      <span className="block text-[rgb(var(--text-primary))]">{o.standard.description}</span>
                      <span className="block text-xs text-[rgb(var(--text-tertiary))]">{o.own ? k('own') : k('through', { code: g.competency?.learningStandardItemCode ?? '' })} · {gradeListLabel(o.standard.gradeLevels)}</span>
                    </td>
                    <td className="px-3 py-2">
                      <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', o.assessed ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]')}>
                        {o.assessed ? k('assessedChip') : k('notYetChip')}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      {o.own && canEdit && (
                        <button type="button" aria-label={k('removeAria', { code: o.standard.learningStandardItemCode })} className="text-[rgb(var(--state-danger-fg))]" onClick={() => void savePatch((cur) => withoutStandard(cur, o.standard.learningStandardId))}>
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}
      <Drawer open={drawer} onClose={() => setDrawer(false)} title={k('drawerTitle')} description={k('drawerBody')}>
        <div className="flex flex-col gap-4 p-1">
          <CourseStandardsPicker schoolId={schoolId} grades={course.gradeLevels ?? []} value={[...(course.learningStandardIds ?? []), ...picked]} onChange={(next) => setPicked(next.filter((id) => !(course.learningStandardIds ?? []).includes(id)))} t={t} />
          <div className="flex items-center gap-3">
            <span className="text-sm text-[rgb(var(--text-secondary))]">{k('selected', { count: picked.length })}</span>
            <span className="flex-1" />
            <button type="button" disabled={!picked.length || update.isPending} onClick={() => void savePatch((cur) => withStandards(cur, picked)).then(() => { setPicked([]); setDrawer(false) })} className="h-10 rounded-xl bg-[rgb(var(--tint))] px-4 text-sm font-semibold text-[rgb(var(--on-tint))] disabled:opacity-50">
              {k('alignN', { count: picked.length })}
            </button>
          </div>
        </div>
      </Drawer>
    </div>
  )
}
