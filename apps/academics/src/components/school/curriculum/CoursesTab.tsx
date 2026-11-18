/**
 * The Courses tab (/curriculum, ?tab=courses): one hero band (the catalog,
 * grade coverage, what to check), then every course in the school grouped by
 * subject. The band chip and the check flag live in the URL; search, subject,
 * grade, requirement, status and sort are page state.
 *
 * Replaces the KPI band and the course table, which loaded only the first 50
 * courses and filtered grades on that page alone.
 */
import { useCallback, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useResourcePermissions } from '@edforge/abac'
import { BookOpen, Download, Plus, Search } from 'lucide-react'
import { Button, Input, Select, cn } from '@edforge/ui'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import {
  GRADE_BANDS,
  SUBJECT_GROUPS,
  checkCounts,
  filterFacts,
  gradeCoverage,
  groupFacts,
  sortFacts,
  type CourseCheck,
  type CourseFilter,
  type CourseSort,
  type CourseStatus,
  type GradeBand,
  type Requirement,
  type SubjectGroup,
} from '../../../lib/school/curriculum'
import { SUBJECT_COVER } from '../../../lib/school/subject'
import { downloadCoursesCsv } from '../../curriculum/course-csv-export'
import { Flag, PulseBand, PulseSection, StackBar, type Tone } from '../Pulse'
import { CourseTile } from './CourseTile'
import { CHECK_ORDER, GROUP_STYLE, REQUIREMENT_BADGE, gradeChipLabel } from './labels'
import { useCurriculumData } from './useCurriculumData'

export interface CoursesSearch {
  band?: GradeBand
  check?: CourseCheck
}

const SORTS: CourseSort[] = ['subject', 'attention', 'taught', 'name']
const STATUSES: CourseStatus[] = ['active', 'inactive', 'all']
const REQUIREMENTS: Requirement[] = ['compulsory', 'optional', 'school_added']
const CHECK_TONE: Record<CourseCheck, Tone> = { no_subject: 'orange', outside_grades: 'gold', duplicate: 'violet', test: 'red' }

function chip(on: boolean): string {
  return cn(
    'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm',
    on
      ? 'border-[rgb(var(--crayon-violet))] bg-[rgb(var(--crayon-violet-soft))] font-semibold text-[rgb(var(--crayon-violet-ink))]'
      : 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] font-medium text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]',
  )
}

const GO = 'text-sm font-semibold text-[rgb(var(--crayon-violet-ink))] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] rounded'

export function CoursesTab() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const search = useSearch({ strict: false }) as CoursesSearch
  const perms = useResourcePermissions('courses')
  const data = useCurriculumData(schoolId)
  const { facts, usage } = data

  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<SubjectGroup | null>(null)
  const [grade, setGrade] = useState<string | null>(null)
  const [requirement, setRequirement] = useState<Requirement | null>(null)
  const [status, setStatus] = useState<CourseStatus>('active')
  const [sort, setSort] = useState<CourseSort>('subject')

  const setSearch = useCallback(
    (patch: Partial<CoursesSearch>) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true }),
    [navigate],
  )

  const filter = useMemo<CourseFilter>(
    () => ({ query, group, grade, requirement, status, band: search.band ?? null, check: search.check ?? null }),
    [query, group, grade, requirement, status, search.band, search.check],
  )
  const shown = useMemo(() => sortFacts(filterFacts(facts, filter), sort, usage), [facts, filter, sort, usage])
  const groups = useMemo(() => groupFacts(shown), [shown])
  const inStatus = useMemo(() => filterFacts(facts, { status }), [facts, status])
  const anyBand = useMemo(() => filterFacts(facts, filter, 'band'), [facts, filter])
  const bandChips = GRADE_BANDS.map((b) => ({ band: b, count: anyBand.filter((x) => x.bands.includes(b)).length })).filter((b) => b.count > 0)

  const active = facts.filter((x) => x.course.isActive !== false)
  const inactive = facts.length - active.length
  const subjects = new Set(active.map((x) => x.group).filter((g) => g !== 'unclassified' && g !== 'pre_primary')).size
  const checks = checkCounts(active)
  const coverage = gradeCoverage(data.schoolGrades, facts)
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

  const exportShown = () =>
    downloadCoursesCsv(
      shown.map((x) => x.course),
      `courses-${data.year?.name ?? 'catalog'}.csv`,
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
          value={data.isLoading ? '…' : String(active.length)}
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
            label={t('school.curriculum.hero.catalogBar', { active: active.length, inactive })}
            parts={[
              { value: active.length, tone: 'done' },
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
          onChange={(v) => v && setStatus(v as CourseStatus)}
          aria-label={t('school.curriculum.status')}
          options={STATUSES.map((value) => ({ value, label: t(`school.curriculum.statusOption.${value}`) }))}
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
        <Button variant="outline" onClick={exportShown} disabled={shown.length === 0}>
          <Download className="h-4 w-4" aria-hidden="true" />
          {t('school.curriculum.export')}
        </Button>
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

      {facts.length > 0 && <ColourKey t={t} />}

      {data.isLoading ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" aria-busy="true">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-40 animate-pulse rounded-2xl bg-[rgb(var(--background-tertiary))]" />
          ))}
        </div>
      ) : facts.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.5)] px-6 py-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]" aria-hidden="true">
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
                  <CourseTile key={x.course.courseId} facts={x} usage={usage.get(x.course.courseId)} t={t} />
                ))}
              </div>
            </section>
          )
        })
      )}

      {facts.length > 0 && (
        <ul aria-label={t('school.curriculum.notes.label')} className="flex flex-col gap-2">
          <li className="rounded-xl bg-[rgb(var(--crayon-blue-soft))] px-4 py-2.5 text-sm text-[rgb(var(--crayon-blue-ink))]">{t('school.curriculum.notes.offered')}</li>
          <li className="rounded-xl bg-[rgb(var(--crayon-teal-soft))] px-4 py-2.5 text-sm text-[rgb(var(--crayon-teal-ink))]">{t('school.curriculum.notes.gradeNames')}</li>
        </ul>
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
