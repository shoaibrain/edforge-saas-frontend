/**
 * The Grade levels tab (/curriculum?tab=grade-levels): one hero band (grades
 * in use, compulsory subjects covered, what to check), then the grade map:
 * the school's grades down, subjects across, so a missing compulsory subject
 * or a grade with students and no course shows at a glance. A grade opens a
 * panel with its courses. Focus, the students-only switch and the open grade
 * live in the URL.
 *
 * Replaces the grade-level table and drawer, which counted courses from the
 * filtered first page and left Edit and Export as "coming soon".
 */
import { useCallback, useMemo, type KeyboardEvent } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { X } from 'lucide-react'
import { Button, cn } from '@edforge/ui'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useYearLabel } from '../../../hooks/useYearLabel'
import {
  GRADE_BANDS,
  SUBJECT_COLUMNS,
  compulsoryColumns,
  doubleCountsPrePrimary,
  gradeMapSummary,
  gradeRows,
  matchesGradeFocus,
  reportingLine,
  type GradeFocus,
  type GradeRow,
  type SubjectColumn,
} from '../../../lib/school/curriculum'
import { SUBJECT_COVER } from '../../../lib/school/subject'
import { ICON_BUTTON } from '../classrooms/styles'
import { Flag, PulseBand, PulseSection, StackBar } from '@edforge/ui'
import { GROUP_STYLE, gradeName, type Translate } from './labels'
import { useCurriculumData } from './useCurriculumData'

export interface GradeMapSearch {
  gfocus?: GradeFocus
  who?: 'students'
  grade?: string
}

const FOCUS: { key: GradeFocus; tone: 'red' | 'orange' | 'gold' }[] = [
  { key: 'nocourse', tone: 'red' },
  { key: 'gap', tone: 'orange' },
  { key: 'empty', tone: 'gold' },
]

const DOT = 'inline-grid h-7 min-w-7 place-items-center rounded-lg px-1.5 text-xs font-bold tabular-nums'
const CELL: Record<'on' | 'two' | 'miss' | 'none', string> = {
  on: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  two: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
  miss: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))] ring-1 ring-[rgb(var(--crayon-orange)/0.5)]',
  none: 'text-[rgb(var(--text-tertiary))]',
}

function seg(on: boolean): string {
  return cn(
    'inline-flex h-8 items-center rounded-lg px-2.5 text-sm',
    on ? 'bg-[rgb(var(--background-secondary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'font-medium text-[rgb(var(--text-secondary))]',
  )
}

export function GradeMapTab() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const search = useSearch({ strict: false }) as GradeMapSearch
  const data = useCurriculumData(schoolId)
  const yearLabel = useYearLabel()
  const { archetype, schoolGrades, classroomsByCourse } = data
  const hasStudents = data.studentsByGrade !== null

  const setSearch = useCallback(
    (patch: Partial<GradeMapSearch>) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true }),
    [navigate],
  )

  const activeFacts = useMemo(() => data.facts.filter((x) => x.course.isActive !== false), [data.facts])
  const rows = useMemo(
    () => gradeRows(schoolGrades, activeFacts.map((x) => x.course), data.studentsByGrade ?? {}, archetype),
    [schoolGrades, activeFacts, data.studentsByGrade, archetype],
  )
  const factsById = useMemo(() => new Map(activeFacts.map((x) => [x.course.courseId, x])), [activeFacts])
  const classes = useCallback(
    (r: GradeRow) => r.courses.reduce((n, c) => n + (classroomsByCourse.get(c.courseId)?.length ?? 0), 0),
    [classroomsByCourse],
  )
  const summary = gradeMapSummary(rows, archetype)
  const hasRules = summary.coreCovered !== null || rows.some((r) => compulsoryColumns(archetype, r.code).length > 0)

  const shown = rows.filter((r) => (search.who !== 'students' || r.students > 0) && matchesGradeFocus(r, search.gfocus))
  const bands = [...GRADE_BANDS, null].map((b) => ({ band: b, rows: shown.filter((r) => r.band === b) })).filter((g) => g.rows.length > 0)
  const filterOn = !!(search.gfocus || search.who)
  const open = search.grade ? rows.find((r) => r.code === search.grade) ?? null : null

  const closePanel = () => {
    const code = search.grade
    setSearch({ grade: undefined })
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-grade-open="${code}"]`)?.focus())
  }

  const cell = (r: GradeRow, col: SubjectColumn) => {
    const n = r.cells[col]
    const miss = r.missing.includes(col)
    const kind = n > 1 ? 'two' : n === 1 ? 'on' : miss ? 'miss' : 'none'
    const label = n > 0 ? t('school.curriculum.map.cellCourses', { count: n }) : miss ? t('school.curriculum.map.cellMissing') : t('school.curriculum.map.cellNone')
    return (
      <span className={cn(DOT, CELL[kind])} title={`${t(`school.curriculum.column.${col}`)}: ${label}`}>
        <span aria-hidden="true">{n > 0 ? n : miss ? '!' : '—'}</span>
        <span className="sr-only">{label}</span>
      </span>
    )
  }

  const column = (c: SubjectColumn) => t(`school.curriculum.column.${c}`)

  return (
    <div className="flex flex-col gap-4">
      <PulseBand
        label={t('school.curriculum.map.heroLabel')}
        head={
          <>
            {data.year && <span>{t('school.curriculum.map.year', { year: yearLabel(data.year) })}</span>}
            {hasRules && <span>· {t('school.curriculum.map.rulesFrom')}</span>}
            <span className="flex-1" />
            {hasStudents && <span>{t('school.curriculum.map.studentsToday')}</span>}
          </>
        }
      >
        <PulseSection
          tone="violet"
          label={t('school.curriculum.map.inUse')}
          value={data.isLoading ? '…' : hasStudents ? t('school.curriculum.hero.ofGrades', { n: summary.withStudents, total: summary.total }) : String(summary.total)}
          unit={hasStudents ? t('school.curriculum.map.inUseUnit') : t('school.curriculum.map.gradesUnit')}
          caption={[
            ...(hasStudents ? [t('school.curriculum.studentCount', { count: summary.students })] : []),
            t('school.curriculum.map.withCourse', { count: summary.withCourse }),
          ].join(' · ')}
        >
          {hasStudents && (
            <StackBar
              label={t('school.curriculum.map.inUseBar', { n: summary.withStudents, none: summary.total - summary.withStudents })}
              parts={[
                { value: summary.withStudents, tone: 'done' },
                { value: summary.total - summary.withStudents, tone: 'rest' },
              ]}
            />
          )}
        </PulseSection>
        {summary.coreCovered && (
          <PulseSection
            tone="teal"
            label={t('school.curriculum.map.core')}
            value={t('school.curriculum.hero.ofGrades', { n: summary.coreCovered.full, total: summary.coreCovered.of })}
            unit={t('school.curriculum.map.coreUnit')}
            caption={summary.mostMissing ? t('school.curriculum.map.mostMissing', { subject: column(summary.mostMissing.column), count: summary.mostMissing.grades }) : undefined}
          >
            <StackBar
              label={t('school.curriculum.map.coreBar', { full: summary.coreCovered.full, gap: summary.coreCovered.of - summary.coreCovered.full })}
              parts={[
                { value: summary.coreCovered.full, tone: 'done' },
                { value: summary.coreCovered.of - summary.coreCovered.full, tone: 'part' },
              ]}
            />
          </PulseSection>
        )}
        <PulseSection tone="orange" label={t('school.curriculum.hero.toCheck')} caption={t('school.curriculum.map.pickFlag')}>
          <div role="group" aria-label={t('school.curriculum.map.flags')} className="flex flex-wrap gap-2">
            {FOCUS.filter((f) => summary.focus[f.key] > 0 && (hasStudents || f.key !== 'empty')).map((f) => (
              <Flag
                key={f.key}
                tone={f.tone}
                count={summary.focus[f.key]}
                label={t(`school.curriculum.map.focus.${f.key}`)}
                pressed={search.gfocus === f.key}
                onClick={() => setSearch({ gfocus: search.gfocus === f.key ? undefined : f.key })}
              />
            ))}
          </div>
        </PulseSection>
      </PulseBand>

      {doubleCountsPrePrimary(schoolGrades, archetype) && (
        <p role="note" className="rounded-xl bg-[rgb(var(--crayon-violet-soft))] px-4 py-2.5 text-sm text-[rgb(var(--crayon-violet-ink))]">
          <b>{t('school.curriculum.map.bothTitle')}</b> {t('school.curriculum.map.bothBody')}
        </p>
      )}

      <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {hasStudents && (
              <div role="group" aria-label={t('school.curriculum.map.show')} className="inline-flex gap-0.5 rounded-xl bg-[rgb(var(--background-tertiary))] p-1">
                <button type="button" aria-pressed={search.who !== 'students'} onClick={() => setSearch({ who: undefined })} className={seg(search.who !== 'students')}>
                  {t('school.curriculum.map.allGrades')}
                </button>
                <button type="button" aria-pressed={search.who === 'students'} onClick={() => setSearch({ who: 'students' })} className={seg(search.who === 'students')}>
                  {t('school.curriculum.map.withStudents')}
                </button>
              </div>
            )}
            <span className="flex-1" />
            <span className="text-sm text-[rgb(var(--text-secondary))]" aria-live="polite">
              {filterOn ? t('school.curriculum.map.showingSome', { shown: shown.length, total: rows.length }) : t('school.curriculum.map.showingAll', { count: rows.length })}
            </span>
            {filterOn && (
              <Button variant="ghost" size="sm" onClick={() => setSearch({ gfocus: undefined, who: undefined })}>
                {t('school.curriculum.showAll')}
              </Button>
            )}
          </div>

          <div role="group" aria-label={t('school.key.label')} className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[rgb(var(--text-secondary))]">
            <span className="font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('school.curriculum.map.keyCell')}</span>
            <span className="inline-flex items-center gap-1.5"><span className={cn(DOT, CELL.on)} aria-hidden="true">1</span>{t('school.curriculum.map.keyOn')}</span>
            <span className="inline-flex items-center gap-1.5"><span className={cn(DOT, CELL.two)} aria-hidden="true">2</span>{t('school.curriculum.map.keyTwo')}</span>
            {hasRules && <span className="inline-flex items-center gap-1.5"><span className={cn(DOT, CELL.miss)} aria-hidden="true">!</span>{t('school.curriculum.map.keyMiss')}</span>}
            <span className="inline-flex items-center gap-1.5"><span className={cn(DOT, CELL.none)} aria-hidden="true">—</span>{t('school.curriculum.map.keyNone')}</span>
          </div>

          {data.isLoading ? (
            <div className="h-96 animate-pulse rounded-2xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
          ) : shown.length === 0 ? (
            <p className="rounded-xl bg-[rgb(var(--background-secondary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('school.curriculum.map.noMatch')}</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
              <table className="w-full min-w-max border-collapse text-sm" aria-label={t('school.curriculum.map.tableLabel')}>
                <thead>
                  <tr className="bg-[rgb(var(--background-primary))] text-left text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
                    <th scope="col" className="px-4 py-2.5">{t('school.curriculum.grade')}</th>
                    {hasStudents && <th scope="col" className="px-3 py-2.5">{t('school.curriculum.map.students')}</th>}
                    <th scope="col" className="px-3 py-2.5">{t('school.curriculum.map.classes')}</th>
                    {SUBJECT_COLUMNS.map((c) => (
                      <th key={c} scope="col" className="px-2 py-2.5 text-center">{column(c)}</th>
                    ))}
                  </tr>
                </thead>
                {bands.map((g) => (
                  <tbody key={g.band ?? 'other'}>
                    <tr className="border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--crayon-violet-soft)/0.3)]">
                      <th scope="colgroup" colSpan={SUBJECT_COLUMNS.length + (hasStudents ? 3 : 2)} className="px-4 py-2 text-left text-sm font-semibold text-[rgb(var(--text-primary))]">
                        {g.band ? t(`school.curriculum.band.${g.band}`) : t('school.curriculum.noBand')} <span className="font-medium text-[rgb(var(--text-tertiary))]">· {g.rows.length}</span>
                      </th>
                    </tr>
                    {g.rows.map((r) => {
                      const line = reportingLine(r.code, archetype)
                      const isOpen = open?.code === r.code
                      return (
                        <tr key={r.code} className={cn('border-t border-[rgb(var(--border-secondary))]', isOpen && 'bg-[rgb(var(--crayon-violet-soft)/0.5)]')}>
                          <th scope="row" className="px-4 py-2 text-left font-normal">
                            <button
                              type="button"
                              data-grade-open={r.code}
                              aria-expanded={isOpen}
                              aria-controls={isOpen ? 'grade-panel' : undefined}
                              onClick={() => setSearch({ grade: isOpen ? undefined : r.code })}
                              className="flex items-center gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
                            >
                              <span className="inline-grid h-8 min-w-10 place-items-center rounded-lg bg-[rgb(var(--crayon-violet-soft))] px-1.5 text-xs font-bold text-[rgb(var(--crayon-violet-ink))]">{r.code}</span>
                              <span className="flex flex-col">
                                <b className="font-semibold text-[rgb(var(--text-primary))]">{gradeName(r.code, t)}</b>
                                {line && <span className="text-xs text-[rgb(var(--text-tertiary))]">{t(`school.curriculum.map.line.${line}`)}</span>}
                              </span>
                            </button>
                          </th>
                          {hasStudents && <td className="px-3 py-2 font-semibold tabular-nums text-[rgb(var(--text-primary))]">{r.students || '—'}</td>}
                          <td className="px-3 py-2 tabular-nums text-[rgb(var(--text-secondary))]">{classes(r) || '—'}</td>
                          {SUBJECT_COLUMNS.map((c) => (
                            <td key={c} className="px-2 py-2 text-center">{cell(r, c)}</td>
                          ))}
                        </tr>
                      )
                    })}
                  </tbody>
                ))}
              </table>
            </div>
          )}
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{hasRules ? t('school.curriculum.map.footRules') : t('school.curriculum.map.footNoRules')}</p>
        </div>

        {open && (
          <div className="order-first xl:sticky xl:top-4 xl:order-none xl:w-96 xl:flex-none">
            <GradePanel
              key={open.code}
              row={open}
              t={t}
              archetype={archetype}
              hasStudents={hasStudents}
              classes={classes(open)}
              offered={(id) => classroomsByCourse.get(id)?.length ?? 0}
              group={(id) => factsById.get(id)?.group ?? 'unclassified'}
              column={column}
              onClose={closePanel}
            />
          </div>
        )}
      </div>
    </div>
  )
}

function GradePanel({
  row,
  t,
  archetype,
  hasStudents,
  classes,
  offered,
  group,
  column,
  onClose,
}: {
  row: GradeRow
  t: Translate
  archetype: string | null
  hasStudents: boolean
  classes: number
  offered: (courseId: string) => number
  group: (courseId: string) => keyof typeof GROUP_STYLE
  column: (c: SubjectColumn) => string
  onClose: () => void
}) {
  const line = reportingLine(row.code, archetype)
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    onClose()
  }
  return (
    <aside
      id="grade-panel"
      aria-labelledby="grade-panel-name"
      onKeyDown={onKeyDown}
      className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] shadow-lg xl:max-h-[calc(100vh-var(--shell-topbar-h,4rem)-3rem)] xl:overflow-y-auto"
    >
      <div className="flex items-start gap-3.5 border-b border-[rgb(var(--border-secondary))] px-5 pb-4 pt-5">
        <span className="grid h-12 min-w-12 flex-none place-items-center rounded-2xl bg-[rgb(var(--crayon-violet-soft))] px-2 text-base font-bold text-[rgb(var(--crayon-violet-ink))]" aria-hidden="true">
          {row.code}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="grade-panel-name" className="text-lg font-bold text-[rgb(var(--text-primary))]">{gradeName(row.code, t)}</h2>
          {line && <span className="text-sm text-[rgb(var(--text-tertiary))]">{t(`school.curriculum.map.line.${line}`)}</span>}
        </div>
        <button type="button" onClick={onClose} aria-label={t('school.curriculum.map.closePanel')} className={ICON_BUTTON}>
          <X className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
      </div>
      <div className="flex flex-col gap-2 border-b border-[rgb(var(--border-secondary))] px-5 py-4 text-sm">
        {hasStudents && (
          <div className="flex justify-between gap-3"><span className="text-[rgb(var(--text-secondary))]">{t('school.curriculum.map.students')}</span><b className="tabular-nums">{row.students}</b></div>
        )}
        <div className="flex justify-between gap-3"><span className="text-[rgb(var(--text-secondary))]">{t('school.curriculum.map.classesThisYear')}</span><b className="tabular-nums">{classes}</b></div>
        <div className="flex justify-between gap-3"><span className="text-[rgb(var(--text-secondary))]">{t('school.curriculum.map.courses')}</span><b className="tabular-nums">{row.courses.length}</b></div>
      </div>
      {(row.noCourse || row.missing.length > 0) && (
        <div className="border-b border-[rgb(var(--border-secondary))] px-5 py-4">
          <p className="rounded-xl bg-[rgb(var(--crayon-orange-soft))] px-3.5 py-2.5 text-sm text-[rgb(var(--crayon-orange-ink))]">
            <b>
              {row.noCourse
                ? t('school.curriculum.map.noCourseFor', { grade: gradeName(row.code, t) })
                : t('school.curriculum.map.missingFor', { subjects: row.missing.map(column).join(', '), grade: gradeName(row.code, t) })}
            </b>{' '}
            {t('school.curriculum.map.missingHint')}
          </p>
        </div>
      )}
      <div className="flex flex-col gap-2.5 px-5 py-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('school.curriculum.map.courses')}</h3>
        {row.courses.length === 0 ? (
          <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('school.curriculum.map.noCourses')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {row.courses.map((c) => {
              const { tone, icon: Glyph } = GROUP_STYLE[group(c.courseId)]
              const n = offered(c.courseId)
              return (
                <li key={c.courseId}>
                  <Link
                    to="/curriculum/$courseId"
                    params={{ courseId: c.courseId }}
                    search={{ tab: undefined }}
                    className="flex items-center gap-2.5 rounded-lg text-sm hover:bg-[rgb(var(--background-primary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
                  >
                    <span className={cn('grid h-7 w-7 flex-none place-items-center rounded-lg', SUBJECT_COVER[tone])} aria-hidden="true">
                      <Glyph className="h-3.5 w-3.5" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <b className="truncate font-semibold text-[rgb(var(--text-primary))]">{c.courseName}</b>
                      {c.courseCode && <span className="truncate font-mono text-xs text-[rgb(var(--text-tertiary))]">{c.courseCode}</span>}
                    </span>
                    <span className={cn('text-xs', n ? 'font-semibold text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-tertiary))]')}>
                      {n ? t('school.curriculum.classroomCount', { count: n }) : t('school.curriculum.notOffered')}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </aside>
  )
}
