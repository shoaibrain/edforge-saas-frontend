/**
 * The Standards tab (/curriculum?tab=standards): the school's learning
 * standards, read-only. One hero band (the outcomes, how many a course plans
 * to cover, how many this year's classwork and exams checked), then the
 * catalogue by subject as competencies with their outcomes, or each course
 * with the standards it lists and its coverage per grade.
 *
 * Reads and dry runs are always served: "Preview import" checks a CSV file
 * against a framework, and "Preview the move" matches courses' copied
 * standards to the catalogue. Applying either, and adding a framework, wait
 * for `acadStandards`.
 */
import { useMemo, useState, type ReactNode } from 'react'
import { useAcadFlag, useResourcePermissions } from '@edforge/abac'
import { readApiError } from '@edforge/api-client/errors'
import { schoolDateParts } from '@edforge/date-utils'
import { BookOpen, ListTree, Plus, Search, ShieldCheck, Upload } from 'lucide-react'
import { Button, InlineAlert, Input, PulseBand, PulseSection, Select, StackBar, cn } from '@edforge/ui'
import type { CourseResponseDto } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useAllSchoolCourses } from '../../../hooks/useCourses'
import { useAcademicYears } from '../../../hooks/useSchool'
import { useContentStandards, useLearningStandards, useStandardsCoverage } from '../../../hooks/useStandards'
import {
  coverageSets,
  filterStandards,
  gradesOf,
  groupBySubject,
  inFramework,
  isFiltering,
  outcomeIds,
  standardsForest,
  subjectsOf,
  type StandardsFilter,
} from '../../../lib/school/standards'
import type { CourseStandardIds } from '../../../types/wave1'
import { frameworkLabel, gradeName } from './labels'
import { StandardsTree, type Coverage } from './StandardsTree'
import { CourseStandardsList } from './CourseStandardsList'
import { StandardsImportDialog } from './StandardsImportDialog'
import { MoveCourseStandardsDialog } from './MoveCourseStandardsDialog'
import { AddFrameworkDialog } from './AddFrameworkDialog'

type View = 'standards' | 'courses'
type Dialog = 'import' | 'move' | 'framework' | null
type StandardsCourse = CourseResponseDto & CourseStandardIds

const GO = 'text-sm font-semibold text-[rgb(var(--area-academics-ink))] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] rounded'

function seg(on: boolean): string {
  return cn(
    'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm',
    on ? 'bg-[rgb(var(--background-secondary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'font-medium text-[rgb(var(--text-secondary))]',
  )
}

export function StandardsTab() {
  const { t, locale } = useAcademicsI18n()
  const schoolId = useActiveSchoolId() || ''
  const perms = useResourcePermissions('courses')
  const writes = useAcadFlag('acadStandards')
  const frameworks = useContentStandards(schoolId)
  const catalogue = useLearningStandards(schoolId)
  const { courses } = useAllSchoolCourses(schoolId)
  const years = useAcademicYears(schoolId)
  const year = useMemo(() => {
    const list = [...(years.data ?? [])].sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''))
    return list.find((y) => y.isCurrent) ?? list[0] ?? null
  }, [years.data])
  const coverageQuery = useStandardsCoverage(schoolId, year?.yearId)

  const [frameworkId, setFrameworkId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState<string | null>(null)
  const [grade, setGrade] = useState<string | null>(null)
  const [view, setView] = useState<View>('standards')
  const [dialog, setDialog] = useState<Dialog>(null)

  const frameworkList = useMemo(() => frameworks.data?.items ?? [], [frameworks.data])
  const standards = useMemo(() => catalogue.data?.items ?? [], [catalogue.data])
  const selected = frameworkList.find((f) => f.contentStandardId === frameworkId) ?? (frameworkList.length === 1 ? frameworkList[0] : null)
  const selectedId = selected?.contentStandardId ?? null
  const filter = useMemo<StandardsFilter>(() => ({ frameworkId: selectedId, subject, grade, query }), [selectedId, subject, grade, query])
  const scope = useMemo(() => inFramework(standards, selectedId), [standards, selectedId])
  const outcomes = useMemo(() => outcomeIds(scope), [scope])
  const { shown, matched } = useMemo(() => filterStandards(standards, filter), [standards, filter])
  const groups = useMemo(() => groupBySubject(standardsForest(shown)), [shown])
  const subjects = useMemo(() => subjectsOf(scope), [scope])
  const grades = useMemo(() => gradesOf(scope), [scope])

  const allCourses = courses as StandardsCourse[]
  const copied = allCourses.filter((c) => (c.standards?.length ?? 0) > 0)
  const active = allCourses.filter((c) => c.isActive !== false)
  const withIds = active.filter((c) => (c.learningStandardIds?.length ?? 0) > 0)

  const coverage = useMemo<Coverage>(() => {
    if (!year && !years.isLoading) return { status: 'noYear' }
    if (coverageQuery.isError) return { status: readApiError(coverageQuery.error).code === 'ACADEMIC_AGGREGATES_STAFF_ONLY' ? 'staffOnly' : 'failed' }
    if (!coverageQuery.data) return { status: 'loading' }
    return { status: 'ready', ...coverageSets(coverageQuery.data.courses), rows: coverageQuery.data.courses }
  }, [year, years.isLoading, coverageQuery.isError, coverageQuery.error, coverageQuery.data])

  const filtering = isFiltering(filter)
  const showAll = () => {
    setQuery('')
    setSubject(null)
    setGrade(null)
  }

  if (frameworks.isLoading || catalogue.isLoading) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <span className="sr-only">{t('school.curriculum.standards.loading')}</span>
        <div className="h-36 animate-pulse rounded-2xl bg-[rgb(var(--background-tertiary))]" />
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-14 animate-pulse rounded-xl bg-[rgb(var(--background-tertiary))]" />
        ))}
      </div>
    )
  }

  if (frameworks.isError || catalogue.isError) {
    return (
      <InlineAlert variant="danger" title={t('school.curriculum.standards.failedTitle')}>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {t('school.curriculum.standards.failedBody')}
          <button
            type="button"
            className={GO}
            onClick={() => {
              void frameworks.refetch()
              void catalogue.refetch()
            }}
          >
            {t('school.curriculum.standards.tryAgain')}
          </button>
        </span>
      </InlineAlert>
    )
  }

  const canAddFramework = writes && perms.create
  const importButton = perms.create && frameworkList.length > 0 && (
    <Button variant="outline" onClick={() => setDialog('import')}>
      <Upload className="h-4 w-4" aria-hidden="true" />
      {writes ? t('school.curriculum.standards.importStandards') : t('school.curriculum.standards.previewImport')}
    </Button>
  )
  const addFrameworkButton = canAddFramework && (
    <Button variant={frameworkList.length ? 'outline' : 'primary'} onClick={() => setDialog('framework')}>
      <Plus className="h-4 w-4" aria-hidden="true" />
      {t('school.curriculum.standards.addFramework')}
    </Button>
  )

  const lastImport = selected?.lastImport ? schoolDateParts(selected.lastImport.importedAt, 'medium', { secondary: true, language: locale }) : null
  const aligned = coverage.status === 'ready' ? [...coverage.aligned].filter((id) => outcomes.has(id)).length : 0
  const assessed = coverage.status === 'ready' ? [...coverage.assessed].filter((id) => outcomes.has(id)).length : 0
  const coverageCaption = coverage.status === 'ready' ? undefined : t(`school.curriculum.standards.hero.coverage.${coverage.status}`)
  const competencies = scope.length - outcomes.size

  return (
    <div className="flex flex-col gap-4">
      {frameworkList.length === 0 ? (
        <Empty
          icon={<ShieldCheck className="h-6 w-6" />}
          title={t('school.curriculum.standards.empty.title')}
          body={canAddFramework ? t('school.curriculum.standards.empty.bodyOn') : t('school.curriculum.standards.empty.bodyOff')}
          action={addFrameworkButton}
        />
      ) : (
        <>
          <PulseBand
            label={t('school.curriculum.standards.heroLabel')}
            head={
              <>
                <span className="font-semibold text-[rgb(var(--text-primary))]">
                  {selected ? frameworkLabel(selected, t) : t('school.curriculum.standards.frameworkCount', { count: frameworkList.length })}
                </span>
                {selected?.publisher && <span>{selected.publisher}</span>}
                <span className="flex-1" />
                {selected &&
                  (lastImport ? (
                    <span className="flex flex-col items-end">
                      <span>{t('school.curriculum.standards.lastImport', { date: lastImport.primary })}</span>
                      {lastImport.secondary && <span className="text-xs text-[rgb(var(--text-tertiary))]">{lastImport.secondary}</span>}
                    </span>
                  ) : (
                    <span>{t('school.curriculum.standards.neverImported')}</span>
                  ))}
              </>
            }
          >
            <PulseSection
              tone="violet"
              label={t('school.curriculum.standards.hero.outcomes')}
              value={String(outcomes.size)}
              unit={t('school.curriculum.standards.hero.outcomesUnit', { count: subjects.length })}
              caption={competencies > 0 ? t('school.curriculum.standards.hero.competencies', { count: competencies }) : undefined}
            />
            <PulseSection
              tone="teal"
              label={t('school.curriculum.standards.hero.aligned')}
              value={coverage.status === 'ready' ? t('school.curriculum.standards.hero.ofTotal', { n: aligned, total: outcomes.size }) : '…'}
              unit={t('school.curriculum.standards.hero.alignedUnit')}
              caption={coverageCaption ?? t('school.curriculum.standards.hero.coursesAligned', { count: withIds.length })}
              action={
                coverage.status === 'failed' ? (
                  <button type="button" className={GO} onClick={() => void coverageQuery.refetch()}>
                    {t('school.curriculum.standards.tryAgain')}
                  </button>
                ) : view === 'standards' ? (
                  <button type="button" className={GO} onClick={() => setView('courses')}>
                    {t('school.curriculum.standards.hero.byCourse')}
                  </button>
                ) : undefined
              }
            >
              {coverage.status === 'ready' && (
                <StackBar
                  label={t('school.curriculum.standards.hero.alignedBar', { aligned, rest: outcomes.size - aligned })}
                  parts={[
                    { value: aligned, tone: 'done' },
                    { value: outcomes.size - aligned, tone: 'rest' },
                  ]}
                />
              )}
            </PulseSection>
            <PulseSection
              tone="blue"
              label={t('school.curriculum.standards.hero.assessed')}
              value={coverage.status === 'ready' ? t('school.curriculum.standards.hero.ofTotal', { n: assessed, total: aligned }) : '…'}
              unit={year ? t('school.curriculum.standards.hero.assessedUnit', { year: year.name }) : t('school.curriculum.standards.hero.assessedUnitNoYear')}
              caption={coverageCaption ?? t('school.curriculum.standards.hero.assessedCaption')}
            >
              {coverage.status === 'ready' && (
                <StackBar
                  label={t('school.curriculum.standards.hero.assessedBar', { assessed, rest: aligned - assessed })}
                  parts={[
                    { value: assessed, tone: 'done' },
                    { value: aligned - assessed, tone: 'rest' },
                  ]}
                />
              )}
            </PulseSection>
          </PulseBand>

          <div className="flex flex-wrap items-center gap-2.5">
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={view === 'standards' ? t('school.curriculum.standards.searchPlaceholder') : t('school.curriculum.standards.courses.searchPlaceholder')}
              aria-label={t('school.curriculum.standards.searchLabel')}
              prefix={<Search className="h-4 w-4" aria-hidden="true" />}
              className="w-72"
            />
            {frameworkList.length > 1 && (
              <Select
                value={frameworkId ?? ''}
                onChange={(v) => setFrameworkId(v || null)}
                clearable
                placeholder={t('school.curriculum.standards.allFrameworks')}
                aria-label={t('school.curriculum.standards.framework')}
                options={frameworkList.map((f) => ({ value: f.contentStandardId, label: frameworkLabel(f, t) }))}
                className="w-60"
              />
            )}
            {view === 'standards' && subjects.length > 0 && (
              <Select
                value={subject ?? ''}
                onChange={(v) => setSubject(v || null)}
                clearable
                placeholder={t('school.curriculum.standards.allSubjects')}
                aria-label={t('school.curriculum.standards.subject')}
                options={subjects.map((s) => ({ value: s, label: s }))}
                className="w-52"
              />
            )}
            {grades.length > 0 && (
              <Select
                value={grade ?? ''}
                onChange={(v) => setGrade(v || null)}
                clearable
                placeholder={t('school.curriculum.standards.allGrades')}
                aria-label={t('school.curriculum.standards.grade')}
                options={grades.map((g) => ({ value: g, label: gradeName(g, t) }))}
                className="w-40"
              />
            )}
            <span className="flex-1" />
            {importButton}
            {addFrameworkButton}
            <div role="group" aria-label={t('school.curriculum.standards.viewLabel')} className="inline-flex gap-0.5 rounded-xl bg-[rgb(var(--background-tertiary))] p-1">
              <button type="button" aria-pressed={view === 'standards'} onClick={() => setView('standards')} className={seg(view === 'standards')}>
                <ListTree className="h-3.5 w-3.5" aria-hidden="true" />
                {t('school.curriculum.standards.view.standards')}
              </button>
              <button type="button" aria-pressed={view === 'courses'} onClick={() => setView('courses')} className={seg(view === 'courses')}>
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                {t('school.curriculum.standards.view.courses')}
              </button>
            </div>
          </div>

          {copied.length > 0 && perms.edit && (
            <InlineAlert variant="info" title={t('school.curriculum.standards.copied.title', { count: copied.length })}>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {t('school.curriculum.standards.copied.body')}
                <button type="button" className={GO} onClick={() => setDialog('move')}>
                  {t('school.curriculum.standards.copied.preview')}
                </button>
              </span>
            </InlineAlert>
          )}

          {view === 'courses' ? (
            <CourseStandardsList
              courses={withIds}
              withoutStandards={active.length - withIds.length}
              catalogue={standards}
              coverage={coverage}
              query={query}
              grade={grade}
              writes={writes}
              t={t}
            />
          ) : scope.length === 0 ? (
            <Empty
              icon={<ListTree className="h-6 w-6" />}
              title={t('school.curriculum.standards.noStandards.title')}
              body={t('school.curriculum.standards.noStandards.body')}
              action={importButton}
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex-1" />
                <span className="text-sm text-[rgb(var(--text-secondary))]" aria-live="polite">
                  {filtering
                    ? t('school.curriculum.standards.showingSome', { shown: matched.size, total: scope.length })
                    : t('school.curriculum.standards.showingAll', { count: scope.length })}
                </span>
                {filtering && (
                  <Button variant="ghost" size="sm" onClick={showAll}>
                    {t('school.curriculum.standards.showAll')}
                  </Button>
                )}
              </div>
              {groups.length === 0 ? (
                <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('school.curriculum.standards.noMatch')}</p>
              ) : (
                <StandardsTree groups={groups} outcomes={outcomes} matched={filtering ? matched : null} coverage={coverage} t={t} />
              )}
            </>
          )}
        </>
      )}

      {dialog === 'import' && (
        <StandardsImportDialog schoolId={schoolId} frameworks={frameworkList} initialFrameworkId={selectedId} writes={writes} t={t} onClose={() => setDialog(null)} />
      )}
      {dialog === 'move' && <MoveCourseStandardsDialog schoolId={schoolId} writes={writes} t={t} onClose={() => setDialog(null)} />}
      {dialog === 'framework' && (
        <AddFrameworkDialog
          schoolId={schoolId}
          t={t}
          onClose={() => setDialog(null)}
          onAdded={(f) => {
            setFrameworkId(f.contentStandardId)
            setDialog(null)
          }}
        />
      )}
    </div>
  )
}

function Empty({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.5)] px-6 py-12 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-xl bg-[rgb(var(--area-academics-soft))] text-[rgb(var(--area-academics-ink))]" aria-hidden="true">
        {icon}
      </span>
      <p className="font-semibold text-[rgb(var(--text-primary))]">{title}</p>
      <p className="max-w-md text-sm text-[rgb(var(--text-secondary))]">{body}</p>
      {action}
    </div>
  )
}
