/**
 * The Courses tab (/curriculum, ?tab=courses): one hero band (the catalog,
 * grade coverage, what to check), then every course in the school grouped by
 * subject, as tiles or a grouped list with a quick look. The view, list group,
 * band chip, check flag and open quick look live in the URL; search, subject,
 * grade, requirement, status, sort and the selection are page state.
 *
 * The active and inactive counts are the server's (`total`), and "offered this
 * year" is the server's use per course. Make inactive / Make active work from
 * the quick look and from a selection in the list. Behind acadCourseArchive,
 * the status filter offers Archived (the server's `archived=true` list) and
 * the quick look offers Archive and Unarchive.
 */
import { useCallback, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useAcadFlag, useResourcePermissions } from '@edforge/abac'
import { BookOpen, Download, LayoutGrid, List, Plus, Search } from 'lucide-react'
import { Button, InlineAlert, Input, Select, cn } from '@edforge/ui'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useAllSchoolCourses, useCourseTotal } from '../../../hooks/useCourses'
import { useYearFileLabel, useYearLabel } from '../../../hooks/useYearLabel'
import {
  GRADE_BANDS,
  SUBJECT_GROUPS,
  checkCounts,
  courseFacts,
  filterFacts,
  gradeCoverage,
  groupFacts,
  groupFactsBy,
  sortFacts,
  type CourseCheck,
  type CourseFacts,
  type CourseFilter,
  type CourseSort,
  type CourseStatus,
  type GradeBand,
  type ListGroup,
  type Requirement,
  type SubjectGroup,
} from '../../../lib/school/curriculum'
import { SUBJECT_COVER } from '../../../lib/school/subject'
import { downloadCoursesCsv } from '../../curriculum/course-csv-export'
import { Flag, PulseBand, PulseSection, StackBar, type PulseTone as Tone } from '@edforge/ui'
import { CourseTile } from './CourseTile'
import { CoursesList } from './CoursesList'
import { CourseQuickLook } from './CourseQuickLook'
import { CourseStatusDialog, type CourseStatusTarget } from './CourseStatusDialog'
import { CourseArchiveDialog } from './CourseArchiveDialog'
import type { CourseWave1 } from '../../../types/wave1'
import { CHECK_ORDER, GROUP_STYLE, REQUIREMENT_BADGE, gradeChipLabel } from './labels'
import { useCurriculumData } from './useCurriculumData'

export interface CoursesSearch {
  band?: GradeBand
  check?: CourseCheck
  view?: 'list'
  group?: Exclude<ListGroup, 'subject'>
  sel?: string
}

const LIST_GROUPS: ListGroup[] = ['subject', 'band', 'requirement', 'none']
const SORTS: CourseSort[] = ['subject', 'attention', 'taught', 'name']
const STATUSES: CourseStatus[] = ['active', 'inactive', 'all']
/** Archived courses are a separate server list, not a filter over the loaded ones. */
type StatusChoice = CourseStatus | 'archived'
const REQUIREMENTS: Requirement[] = ['compulsory', 'optional', 'school_added']
const CHECK_TONE: Record<CourseCheck, Tone> = { no_subject: 'orange', outside_grades: 'gold', duplicate: 'violet', test: 'red' }

function chip(on: boolean): string {
  return cn(
    'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm',
    on
      ? 'border-[rgb(var(--area-academics-mark))] bg-[rgb(var(--area-academics-soft))] font-semibold text-[rgb(var(--area-academics-ink))]'
      : 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] font-medium text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]',
  )
}

function seg(on: boolean): string {
  return cn(
    'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm',
    on ? 'bg-[rgb(var(--background-secondary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'font-medium text-[rgb(var(--text-secondary))]',
  )
}

const NO_USAGE: ReadonlyMap<string, { students: number }> = new Map()

const GO = 'text-sm font-semibold text-[rgb(var(--area-academics-ink))] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] rounded'

export function CoursesTab() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const search = useSearch({ strict: false }) as CoursesSearch
  const perms = useResourcePermissions('courses')
  const schedPerms = useResourcePermissions('scheduling')
  const canArchive = useAcadFlag('acadCourseArchive')
  const data = useCurriculumData(schoolId)
  const yearName = useYearLabel()(data.year)
  const yearFile = useYearFileLabel()(data.year)
  const { usage } = data
  const activeTotal = useCourseTotal(schoolId, { isActive: true })
  const inactiveTotal = useCourseTotal(schoolId, { isActive: false })
  const [statusTarget, setStatusTarget] = useState<CourseStatusTarget | null>(null)
  const [archiveTarget, setArchiveTarget] = useState<{ course: CourseWave1; archive: boolean } | null>(null)

  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<SubjectGroup | null>(null)
  const [grade, setGrade] = useState<string | null>(null)
  const [requirement, setRequirement] = useState<Requirement | null>(null)
  const [status, setStatus] = useState<StatusChoice>('active')
  const archivedView = canArchive && status === 'archived'
  const listStatus: CourseStatus = status === 'archived' ? 'all' : status
  const archivedList = useAllSchoolCourses(schoolId, { archived: 'true' }, archivedView)
  const archivedFacts = useMemo(() => courseFacts(archivedList.courses, data.schoolGrades), [archivedList.courses, data.schoolGrades])
  const facts: CourseFacts<CourseWave1>[] = archivedView ? archivedFacts : data.facts
  const loading = archivedView ? archivedList.isLoading : data.isLoading
  const [sort, setSort] = useState<CourseSort>('subject')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const view = search.view === 'list' ? 'list' : 'catalog'
  const listGroup: ListGroup = search.group ?? 'subject'

  const setSearch = useCallback(
    (patch: Partial<CoursesSearch>) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true }),
    [navigate],
  )

  const filter = useMemo<CourseFilter>(
    () => ({ query, group, grade, requirement, status: listStatus, band: search.band ?? null, check: search.check ?? null }),
    [query, group, grade, requirement, listStatus, search.band, search.check],
  )
  const shown = useMemo(() => sortFacts(filterFacts(facts, filter), sort, usage ?? NO_USAGE), [facts, filter, sort, usage])
  const groups = useMemo(() => groupFacts(shown), [shown])
  const listGroups = useMemo(() => groupFactsBy(shown, listGroup), [shown, listGroup])
  const inStatus = useMemo(() => filterFacts(facts, { status: listStatus }), [facts, listStatus])
  const anyBand = useMemo(() => filterFacts(facts, filter, 'band'), [facts, filter])
  const bandChips = GRADE_BANDS.map((b) => ({ band: b, count: anyBand.filter((x) => x.bands.includes(b)).length })).filter((b) => b.count > 0)

  // The hero band always reads the catalog, not the archived list.
  const active = data.facts.filter((x) => x.course.isActive !== false)
  // The server's counts; what the browser loaded only stands in when it could not count.
  const activeCount = activeTotal.data ?? active.length
  const inactive = inactiveTotal.data ?? data.facts.length - active.length
  const listTotal = archivedView ? archivedList.total : data.total
  const partial = !loading && listTotal !== undefined && facts.length < listTotal
  const subjects = new Set(active.map((x) => x.group).filter((g) => g !== 'unclassified' && g !== 'pre_primary')).size
  const checks = checkCounts(active)
  const coverage = gradeCoverage(data.schoolGrades, data.facts)
  const students = data.studentsByGrade ?? {}
  const gapWithStudents = coverage.uncovered.find((g) => (students[g] ?? 0) > 0)

  const filterOn = !!(query || group || grade || requirement || search.band || search.check || status !== 'active')
  const showAll = () => {
    setQuery('')
    setGroup(null)
    setGrade(null)
    setRequirement(null)
    setStatus('active')
    setSearch({ band: undefined, check: undefined })
  }

  const groupCounts = useMemo(() => {
    const counts = new Map<SubjectGroup, number>()
    for (const x of filterFacts(facts, filter, 'group')) counts.set(x.group, (counts.get(x.group) ?? 0) + 1)
    return counts
  }, [facts, filter])
  const gradeCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const x of filterFacts(facts, filter, 'grade')) for (const g of x.course.gradeLevels ?? []) counts.set(g, (counts.get(g) ?? 0) + 1)
    return counts
  }, [facts, filter])

  const exportRows = (rows: typeof shown) =>
    downloadCoursesCsv(
      rows.map((x) => x.course),
      `courses-${yearFile || 'catalog'}.csv`,
      {
        headers: {
          code: t('curriculumModule.export.headers.code'),
          courseName: t('curriculumModule.export.headers.courseName'),
          subject: t('curriculumModule.export.headers.subject'),
          grades: t('curriculumModule.export.headers.grades'),
          credits: t('curriculumModule.export.headers.credits'),
          type: t('curriculumModule.export.headers.type'),
          duration: t('curriculumModule.export.headers.duration'),
          status: t('curriculumModule.export.headers.status'),
        },
        status: { active: t('common.active'), inactive: t('common.inactive') },
      },
    )

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const selectedRows = shown.filter((x) => selected.has(x.course.courseId))
  const openFacts = search.sel ? facts.find((x) => x.course.courseId === search.sel) ?? null : null
  const closeQuickLook = () => {
    const id = search.sel
    setSearch({ sel: undefined })
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-course-open="${id}"]`)?.focus())
  }
  const selectedActive = selectedRows.filter((x) => x.course.isActive !== false).map((x) => x.course)
  const selectedInactive = selectedRows.filter((x) => x.course.isActive === false).map((x) => x.course)
  const usageOf = (courseId: string) => (usage ? usage.get(courseId) : null)
  const statusDone = (courseIds: string[]) =>
    setSelected((prev) => new Set([...prev].filter((id) => !courseIds.includes(id))))
  const courseNames = useMemo(
    () => new Map([...data.facts, ...archivedFacts].map((x) => [x.course.courseId, x.course.courseName])),
    [data.facts, archivedFacts],
  )

  const pickCheck = (k: CourseCheck) => {
    const on = search.check === k
    if (!on) setStatus('active')
    setSearch({ check: on ? undefined : k })
  }

  return (
    <div className="flex flex-col gap-4">
      <PulseBand
        label={t('school.curriculum.heroLabel')}
        head={
          <>
            <span className="font-semibold text-[rgb(var(--text-primary))]">{t('school.curriculum.catalogTitle')}</span>
            <span className="flex-1" />
            <span>{t('school.curriculum.catalogHint')}</span>
          </>
        }
      >
        <PulseSection
          tone="violet"
          label={t('school.curriculum.hero.catalog')}
          value={data.isLoading && activeTotal.data === undefined ? '…' : String(activeCount)}
          unit={t('school.curriculum.hero.catalogUnit', { count: subjects })}
          caption={inactive > 0 ? t('school.curriculum.hero.inactive', { count: inactive }) : undefined}
          action={
            inactive > 0 && status !== 'inactive' ? (
              <button type="button" className={GO} onClick={() => { setStatus('inactive'); setSearch({ check: undefined }) }}>
                {t('school.curriculum.hero.showInactive')}
              </button>
            ) : undefined
          }
        >
          <StackBar
            label={t('school.curriculum.hero.catalogBar', { active: activeCount, inactive })}
            parts={[
              { value: activeCount, tone: 'done' },
              { value: inactive, tone: 'rest' },
            ]}
          />
        </PulseSection>
        <PulseSection
          tone="teal"
          label={t('school.curriculum.hero.grades')}
          value={data.isLoading ? '…' : t('school.curriculum.hero.ofGrades', { n: coverage.covered, total: coverage.total })}
          unit={t('school.curriculum.hero.gradesUnit')}
          caption={
            gapWithStudents
              ? t('school.curriculum.hero.gradeGap', { grade: gradeChipLabel(gapWithStudents, false, t), count: students[gapWithStudents] })
              : coverage.uncovered.length === 0 && coverage.total > 0
                ? t('school.curriculum.hero.allCovered')
                : undefined
          }
          action={
            <button type="button" className={GO} onClick={() => navigate({ search: { tab: 'grade-levels' } as never })}>
              {t('school.curriculum.hero.openGradeMap')}
            </button>
          }
        >
          <StackBar
            label={t('school.curriculum.hero.gradesBar', { covered: coverage.covered, none: coverage.total - coverage.covered })}
            parts={[
              { value: coverage.covered, tone: 'done' },
              { value: coverage.total - coverage.covered, tone: 'rest' },
            ]}
          />
        </PulseSection>
        {perms.edit && (
          <PulseSection
            tone="orange"
            label={t('school.curriculum.hero.toCheck')}
            caption={CHECK_ORDER.some((k) => checks[k] > 0) ? t('school.curriculum.hero.pickFlag') : t('school.curriculum.hero.nothingToCheck')}
          >
            {CHECK_ORDER.some((k) => checks[k] > 0) && (
              <div role="group" aria-label={t('school.curriculum.hero.checkFlags')} className="flex flex-wrap gap-2">
                {CHECK_ORDER.filter((k) => checks[k] > 0).map((k) => (
                  <Flag key={k} tone={CHECK_TONE[k]} count={checks[k]} label={t(`school.curriculum.flag.${k}`)} pressed={search.check === k} onClick={() => pickCheck(k)} />
                ))}
              </div>
            )}
          </PulseSection>
        )}
      </PulseBand>

      <div className="flex flex-wrap items-center gap-2.5">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('school.curriculum.searchPlaceholder')}
          aria-label={t('school.curriculum.searchLabel')}
          prefix={<Search className="h-4 w-4" aria-hidden="true" />}
          className="w-72"
        />
        <Select
          value={group ?? ''}
          onChange={(v) => setGroup((v as SubjectGroup) || null)}
          clearable
          placeholder={t('school.curriculum.allSubjects')}
          aria-label={t('school.curriculum.subject')}
          options={SUBJECT_GROUPS.filter((g) => groupCounts.has(g)).map((g) => ({ value: g, label: `${t(`school.curriculum.group.${g}`)} · ${groupCounts.get(g)}` }))}
          className="w-52"
        />
        <Select
          value={grade ?? ''}
          onChange={(v) => setGrade(v || null)}
          clearable
          placeholder={t('school.curriculum.allGrades')}
          aria-label={t('school.curriculum.grade')}
          options={data.schoolGrades.filter((g) => gradeCounts.has(g)).map((g) => ({ value: g, label: `${gradeChipLabel(g, false, t)} · ${gradeCounts.get(g)}` }))}
          className="w-40"
        />
        <Select
          value={requirement ?? ''}
          onChange={(v) => setRequirement((v as Requirement) || null)}
          clearable
          placeholder={t('school.curriculum.allRequirements')}
          aria-label={t('school.curriculum.requirementLabel')}
          options={REQUIREMENTS.map((r) => ({ value: r, label: t(`school.curriculum.requirement.${r}`) }))}
          className="w-44"
        />
        <Select
          value={status}
          onChange={(v) => v && setStatus(v as StatusChoice)}
          aria-label={t('school.curriculum.status')}
          options={[...STATUSES, ...(canArchive ? (['archived'] as const) : [])].map((value) => ({ value, label: t(`school.curriculum.statusOption.${value}`) }))}
          className="w-32"
        />
        <span className="flex-1" />
        <Select
          value={sort}
          onChange={(v) => v && setSort(v as CourseSort)}
          aria-label={t('school.curriculum.sortLabel')}
          options={SORTS.map((value) => ({ value, label: t(`school.curriculum.sort.${value}`) }))}
          className="w-52"
        />
        {view === 'list' && (
          <Select
            value={listGroup}
            onChange={(v) => v && setSearch({ group: v === 'subject' ? undefined : (v as CoursesSearch['group']) })}
            aria-label={t('school.curriculum.groupLabel')}
            options={LIST_GROUPS.map((value) => ({ value, label: t(`school.curriculum.groupBy.${value}`) }))}
            className="w-48"
          />
        )}
        <Button variant="outline" onClick={() => exportRows(shown)} disabled={shown.length === 0}>
          <Download className="h-4 w-4" aria-hidden="true" />
          {t('school.curriculum.export')}
        </Button>
        <div role="group" aria-label={t('school.curriculum.viewLabel')} className="inline-flex gap-0.5 rounded-xl bg-[rgb(var(--background-tertiary))] p-1">
          <button type="button" aria-pressed={view === 'catalog'} onClick={() => { setSelected(new Set()); setSearch({ view: undefined, sel: undefined }) }} className={seg(view === 'catalog')}>
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            {t('school.curriculum.catalogView')}
          </button>
          <button type="button" aria-pressed={view === 'list'} onClick={() => setSearch({ view: 'list' })} className={seg(view === 'list')}>
            <List className="h-3.5 w-3.5" aria-hidden="true" />
            {t('school.curriculum.listView')}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {bandChips.length > 1 && (
          <div role="group" aria-label={t('school.curriculum.bandFilter')} className="flex flex-wrap gap-1.5">
            <button type="button" aria-pressed={!search.band} onClick={() => setSearch({ band: undefined })} className={chip(!search.band)}>
              {t('school.curriculum.allBands')} <b className="font-semibold tabular-nums">{anyBand.length}</b>
            </button>
            {bandChips.map((c) => (
              <button key={c.band} type="button" aria-pressed={search.band === c.band} onClick={() => setSearch({ band: search.band === c.band ? undefined : c.band })} className={chip(search.band === c.band)}>
                {t(`school.curriculum.bandShort.${c.band}`)} <b className="font-semibold tabular-nums">{c.count}</b>
              </button>
            ))}
          </div>
        )}
        <span className="flex-1" />
        <span className="text-sm text-[rgb(var(--text-secondary))]" aria-live="polite">
          {filterOn ? t('school.curriculum.showingSome', { shown: shown.length, total: inStatus.length }) : t('school.curriculum.showingAll', { count: shown.length })}
        </span>
        {filterOn && (
          <Button variant="ghost" size="sm" onClick={showAll}>
            {t('school.curriculum.showAll')}
          </Button>
        )}
      </div>

      {partial && (
        <InlineAlert variant="warning" title={t('school.curriculum.partialTitle', { loaded: facts.length, total: listTotal })}>
          {t('school.curriculum.partialBody')}
        </InlineAlert>
      )}
      {archivedView && archivedList.isError && (
        <InlineAlert variant="danger" title={t('school.curriculum.archive.listFailed')}>
          <button type="button" className={GO} onClick={archivedList.retry}>
            {t('school.curriculum.tryAgain')}
          </button>
        </InlineAlert>
      )}
      {data.usageFailed && (
        <InlineAlert variant="warning" title={t('school.curriculum.usageFailedTitle')}>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {t('school.curriculum.usageFailedBody')}
            <button type="button" className={GO} onClick={data.retryUsage}>
              {t('school.curriculum.tryAgain')}
            </button>
          </span>
        </InlineAlert>
      )}

      {facts.length > 0 && <ColourKey t={t} />}

      {view === 'list' && selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl bg-[rgb(var(--area-academics-soft))] px-4 py-2.5 font-semibold text-[rgb(var(--area-academics-ink))]">
          <span>{t('school.curriculum.selectedCount', { count: selected.size })}</span>
          <span className="flex-1" />
          <Button variant="outline" size="sm" onClick={() => exportRows(selectedRows)}>
            {t('school.curriculum.exportThese')}
          </Button>
          {perms.edit && !archivedView && selectedActive.length > 0 && (
            <Button variant="outline" size="sm" onClick={() => setStatusTarget({ courses: selectedActive, isActive: false })}>
              {t('school.curriculum.makeInactive')}
            </Button>
          )}
          {perms.edit && !archivedView && selectedInactive.length > 0 && (
            <Button variant="outline" size="sm" onClick={() => setStatusTarget({ courses: selectedInactive, isActive: true })}>
              {t('school.curriculum.makeActive')}
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
            {t('school.curriculum.clear')}
          </Button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" aria-busy="true">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-40 animate-pulse rounded-2xl bg-[rgb(var(--background-tertiary))]" />
          ))}
        </div>
      ) : archivedView && facts.length === 0 ? (
        archivedList.isError ? null : (
          <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('school.curriculum.archive.none')}</p>
        )
      ) : facts.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.5)] px-6 py-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-[rgb(var(--area-academics-soft))] text-[rgb(var(--area-academics-ink))]" aria-hidden="true">
            <BookOpen className="h-6 w-6" />
          </span>
          <p className="font-semibold text-[rgb(var(--text-primary))]">{t('school.curriculum.emptyTitle')}</p>
          <p className="max-w-md text-sm text-[rgb(var(--text-secondary))]">{t('school.curriculum.emptyBody')}</p>
          {perms.create && (
            <Button onClick={() => navigate({ to: '/curriculum/create' })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('curriculumModule.actions.addCourse')}
            </Button>
          )}
        </div>
      ) : shown.length === 0 ? (
        <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('school.curriculum.noMatch')}</p>
      ) : view === 'list' ? (
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
          <div className="min-w-0 flex-1">
            <CoursesList
              groups={listGroups}
              shown={shown}
              selected={selected}
              openId={openFacts?.course.courseId ?? null}
              usage={usage}
              t={t}
              onToggle={toggle}
              onToggleAll={() => setSelected(shown.every((x) => selected.has(x.course.courseId)) ? new Set() : new Set(shown.map((x) => x.course.courseId)))}
              onOpen={(id) => setSearch({ sel: search.sel === id ? undefined : id })}
              compact={!!openFacts}
            />
          </div>
          {openFacts && (
            <div className="order-first xl:sticky xl:top-4 xl:order-none xl:w-96 xl:flex-none">
              <CourseQuickLook
                key={openFacts.course.courseId}
                facts={openFacts}
                classrooms={data.classroomsByCourse.get(openFacts.course.courseId) ?? []}
                yearName={yearName || null}
                courseName={(id) => courseNames.get(id) ?? null}
                canEdit={perms.edit}
                canOpenClassroom={schedPerms.create}
                onSetActive={(isActive) => setStatusTarget({ courses: [openFacts.course], isActive })}
                onArchive={canArchive ? (archive) => setArchiveTarget({ course: openFacts.course, archive }) : undefined}
                onClose={closeQuickLook}
                t={t}
              />
            </div>
          )}
        </div>
      ) : (
        groups.map((g) => {
          const { tone, icon: Glyph } = GROUP_STYLE[g.group]
          const label = t(`school.curriculum.group.${g.group}`)
          return (
            <section key={g.group} aria-label={label} className="flex flex-col gap-2.5">
              <h2 className="flex items-center gap-2.5 text-base font-bold text-[rgb(var(--text-primary))]">
                <span className={cn('grid h-8 w-8 place-items-center rounded-lg', SUBJECT_COVER[tone])} aria-hidden="true">
                  <Glyph className="h-4 w-4" />
                </span>
                {label}
                <span className="font-medium text-[rgb(var(--text-tertiary))]">· {g.facts.length}</span>
              </h2>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {g.facts.map((x) => (
                  <CourseTile key={x.course.courseId} facts={x} usage={usageOf(x.course.courseId)} t={t} />
                ))}
              </div>
            </section>
          )
        })
      )}

      {facts.length > 0 && (
        <ul aria-label={t('school.curriculum.notes.label')} className="flex flex-col gap-2">
          <li className="rounded-xl bg-[rgb(var(--area-finance-soft))] px-4 py-2.5 text-sm text-[rgb(var(--area-finance-ink))]">{t('school.curriculum.notes.offered')}</li>
          <li className="rounded-xl bg-[rgb(var(--tint-soft))] px-4 py-2.5 text-sm text-[rgb(var(--tint-ink))]">{t('school.curriculum.notes.gradeNames')}</li>
        </ul>
      )}

      {archiveTarget && (
        <CourseArchiveDialog
          course={archiveTarget.course}
          archive={archiveTarget.archive}
          schoolId={schoolId}
          t={t}
          onClose={() => setArchiveTarget(null)}
          onDone={() => {
            setArchiveTarget(null)
            setSearch({ sel: undefined })
          }}
        />
      )}

      {statusTarget && (
        <CourseStatusDialog
          target={statusTarget}
          schoolId={schoolId}
          usageOf={usageOf}
          t={t}
          onClose={() => setStatusTarget(null)}
          onDone={statusDone}
        />
      )}
    </div>
  )
}

function ColourKey({ t }: { t: (k: string, v?: Record<string, unknown>) => string }) {
  const k = 'font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
  return (
    <div role="group" aria-label={t('school.key.label')} className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[rgb(var(--text-secondary))]">
      <span className="flex flex-wrap items-center gap-1.5">
        <span className={k}>{t('school.curriculum.key.grades')}</span>
        <span className="inline-flex h-6 items-center rounded-full bg-[rgb(var(--background-tertiary))] px-2.5 font-semibold text-[rgb(var(--text-primary))]">{t('school.curriculum.key.yours')}</span>
        <span className="inline-flex h-6 items-center rounded-full bg-[rgb(var(--state-warning-bg))] px-2.5 font-semibold text-[rgb(var(--state-warning-fg))]">{t('school.curriculum.key.notYours')}</span>
      </span>
      <span className="flex flex-wrap items-center gap-2.5">
        <span className={k}>{t('school.curriculum.key.thisYear')}</span>
        <span className="font-semibold text-[rgb(var(--text-primary))]">{t('school.curriculum.key.offered')}</span>
        <span className="font-medium text-[rgb(var(--text-tertiary))]">{t('school.curriculum.notOffered')}</span>
      </span>
      <span className="flex flex-wrap items-center gap-1.5">
        <span className={k}>{t('school.curriculum.requirementLabel')}</span>
        {REQUIREMENTS.map((r) => (
          <span key={r} className={cn('inline-flex h-6 items-center rounded-md px-2 font-semibold', REQUIREMENT_BADGE[r])}>{t(`school.curriculum.requirement.${r}`)}</span>
        ))}
      </span>
      <span>{t('school.curriculum.key.bands')}</span>
    </div>
  )
}
