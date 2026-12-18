/**
 * The school Gradebook (/classrooms?tab=gradebook): every open classroom's
 * marks for one term. The hero picks the year and term and shows how far
 * marking has got, what to check (blank marks, zero on everything) and the
 * term exams. The table opens a quick panel; recording and finalizing stay on
 * the classroom's own Progress page. URL: term, status, check, sel, gview.
 *
 * The table reads every classroom's marks from the one sections summary
 * (NET-1); the quick panel reads its classroom's grades when it opens, and
 * only the Insights view reads each classroom's grades.
 *
 * Replaces the Gradebook launchpad, the section grid and its modals; the
 * Insights view replaces Grade Analytics.
 */
import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useResourcePermissions } from '@edforge/abac'
import { BarChart3, ChevronRight, Download, LayoutList } from 'lucide-react'
import { Button, Select, cn } from '@edforge/ui'
import { csvCell } from '@edforge/ui/csv'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useExams } from '../../../hooks/useExams'
import { useClassroomStaffWrite } from '../../../hooks/useClassroomStaffWrite'
import { longDate } from '../../../lib/school-date'
import { periodId, pickTerm } from '../../../lib/progress'
import { gradesLabel, teachesHere, type ClassroomRow, downloadCsv } from '../../../lib/school/classrooms'
import { statusCounts, termExamFor, termExamsState, toCheck, type TermExam } from '../../../lib/school/gradebook'
import type { MarkingStatus } from '../../../lib/school/marks'
import { letterBands } from '../../../lib/school/policy'
import { NoCurrentAcademicYearEmptyState } from '../../common'
import { Flag, PulseBand, PulseSection, StackBar } from '@edforge/ui'
import { YearChip } from '../YearChip'
import { useYearFileLabel } from '../../../hooks/useYearLabel'
import { useClassroomsData } from '../classrooms/useClassroomsData'
import { ICON_BUTTON } from '../classrooms/styles'
import { GradebookPanel } from './GradebookPanel'
import { useClassroomBook } from './useClassroomBook'
import { STATUS_CHIP, examLabel } from './labels'
import { Insights } from './Insights'
import { buildInsights } from '../../../lib/school/insights'
import { sortGradeCodes } from '../../../schemas/course.form'

export interface GradebookSearch {
  year?: string
  term?: string
  status?: MarkingStatus
  check?: 'blank' | 'zero'
  sel?: string
  gview?: 'insights'
}

type Translate = (key: string, values?: Record<string, unknown>) => string

const STATUSES: MarkingStatus[] = ['not_started', 'marking', 'ready', 'finalized']

const COLUMNS = 'grid grid-cols-[minmax(220px,2fr)_100px_150px_120px_130px_130px_130px_36px] items-center gap-3'

function pill(on: boolean): string {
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

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 86_400_000)
}

export function GradebookTab() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const search = useSearch({ strict: false }) as GradebookSearch
  const gradePerms = useResourcePermissions('grades')
  const isOnStaff = useClassroomStaffWrite()
  const insightsView = search.gview === 'insights'
  const data = useClassroomsData(schoolId, search.year, search.term, undefined, { attendance: false, summary: !insightsView })
  const { year, term, periods, policy, calendarSystem, today } = data
  const yearFile = useYearFileLabel()(year)
  const [teacherId, setTeacherId] = useState<string | null>(null)
  const [courseId, setCourseId] = useState<string | null>(null)

  const setSearch = useCallback(
    (patch: Partial<GradebookSearch>) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true }),
    [navigate],
  )

  const termId = term ? periodId(term) : year?.yearId
  const exams = useExams({ schoolId, academicYearId: year?.yearId, termId: term ? periodId(term) : undefined, limit: 100 }, !!year?.yearId && !!term)
  const termExams = useMemo<TermExam[]>(() => (exams.data?.items ?? []).map((e) => ({ examId: e.examId, examName: e.examName, status: e.status, startDate: e.startDate, gradeLevels: e.gradeLevels })), [exams.data])

  const selId = !insightsView && search.sel ? search.sel : null
  const fetchedBook = useClassroomBook(selId, schoolId, termId ?? null, !!selId && !data.books.has(selId))
  const open = useMemo(() => data.rows.filter((r) => r.isActive && (!teacherId || teachesHere(r, teacherId))), [data.rows, teacherId])
  const counts = statusCounts(open)
  const check = toCheck(open)
  const shown = useMemo(
    () =>
      open.filter((r) => {
        if (search.status && r.marks?.status !== search.status) return false
        if (search.check === 'blank' && !(r.marks && r.marks.blanks > 0)) return false
        if (search.check === 'zero' && !(r.marks && r.marks.zeroCount > 0)) return false
        return true
      }),
    [open, search.status, search.check],
  )
  const filterOn = !!(search.status || search.check || teacherId)
  const currentTermId = periods.length ? pickTerm(periods, today) : null
  const termName = term?.name ?? t('school.classrooms.thisTerm')
  const pass = data.passMark
  const bands = letterBands(policy)
  const policyLine = policy
    ? [
        policy.policyName,
        pass !== null ? t('school.gradebook.passMark', { mark: pass }) : null,
        bands.length ? `${bands[0].letter} – ${bands[bands.length - 1].letter}` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : t('school.gradebook.noPolicy')
  const schoolExams = termExamsState(termExams)
  const firstExam = termExamFor([], termExams.map((e) => ({ ...e, gradeLevels: undefined }))).exam

  const termBar = (
    <>
            {year && <YearChip years={data.years} value={year.yearId} onChange={(id) => setSearch({ year: id, term: undefined, sel: undefined })} />}
            {periods.length > 0 && (
              <div role="group" aria-label={t('school.gradebook.termLabel')} className="flex flex-wrap gap-1.5">
                {periods.map((p) => {
                  const id = periodId(p)
                  const on = id === termId
                  return (
                    <button key={id} type="button" aria-pressed={on} onClick={() => setSearch({ term: id === currentTermId ? undefined : id, sel: undefined })} className={pill(on)}>
                      {p.name}
                      {id === currentTermId && <span className="text-xs font-medium opacity-75">{` · ${t('school.gradebook.now')}`}</span>}
                    </button>
                  )
                })}
              </div>
            )}
            <span className="flex-1" />
            <span>{policyLine}</span>
    </>
  )

  if (!data.isLoading && !year) return <NoCurrentAcademicYearEmptyState />


  const viewSwitch = (
    <div role="group" aria-label={t('school.classrooms.viewLabel')} className="inline-flex gap-0.5 rounded-xl bg-[rgb(var(--background-tertiary))] p-1">
      <button type="button" aria-pressed={search.gview !== 'insights'} onClick={() => setSearch({ gview: undefined })} className={seg(search.gview !== 'insights')}>
        <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
        {t('school.gradebook.classrooms')}
      </button>
      <button type="button" aria-pressed={search.gview === 'insights'} onClick={() => setSearch({ gview: 'insights', sel: undefined })} className={seg(search.gview === 'insights')}>
        <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
        {t('school.gradebook.insights')}
      </button>
    </div>
  )

  if (insightsView && year) {
    const exportStudents = () => {
      const ins = buildInsights({ rows: data.rows, books: data.books, policy, passMark: pass, courseId, gradeOrder: sortGradeCodes })
      const header = ['student', 'grade', 'average', 'classrooms'].map((k) => t(`school.insights.csv.${k}`))
      const lines = ins.students.map((st) => [st.name, gradesLabel([st.grade], t), st.average, st.classroomIds.length].map(csvCell).join(','))
      downloadCsv([header.map(csvCell).join(','), ...lines].join('\r\n') + '\r\n', `gradebook-insights-${yearFile}-${termName}.csv`)
    }
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[rgb(var(--background-primary))] px-5 py-2.5 text-sm text-[rgb(var(--text-secondary))]">{termBar}</div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            value={courseId ?? ''}
            onChange={(v) => setCourseId(v || null)}
            clearable
            placeholder={t('school.classrooms.allCourses')}
            aria-label={t('school.classrooms.course')}
            options={data.courses.map((c) => ({ value: c.courseId, label: c.name }))}
            className="w-60"
          />
          <span className="flex-1" />
          <Button variant="outline" onClick={exportStudents}>
            <Download className="h-4 w-4" aria-hidden="true" />
            {t('school.classrooms.export')}
          </Button>
          {viewSwitch}
        </div>
        <Insights
          schoolId={schoolId}
          rows={data.rows}
          books={data.books}
          policy={policy}
          passMark={pass}
          termName={termName}
          termId={termId ?? null}
          yearStart={(year.startDate ?? today).slice(0, 10)}
          today={today}
          courseId={courseId}
        />
      </div>
    )
  }

  const openRow = search.sel ? open.find((r) => r.id === search.sel) ?? null : null
  const openBook = (openRow && data.books.get(openRow.id)) ?? fetchedBook
  const exportRows = () => {
    const header = ['classroom', 'grades', 'teacher', 'assessments', 'entered', 'blanks', 'average', 'belowPass', 'exam', 'status'].map((k) => t(`school.gradebook.csv.${k}`))
    const lines = shown.map((r) => {
      const m = r.marks
      const exam = termExamFor(r.grades, termExams)
      return [
        r.title,
        gradesLabel(r.grades, t),
        r.teacherName,
        m?.assessments ?? '',
        m ? `${m.entered}/${m.cells}` : '',
        m?.blanks ?? '',
        m?.classAverage === null || !m ? '' : m.classAverage.toFixed(1),
        m?.belowPass === null ? t('school.gradebook.notJudgedShort') : m?.belowPass ?? '',
        examLabel(exam.state, exam.exam, t, calendarSystem),
        m ? t(`school.gradebook.status.${m.status}`) : '',
      ]
        .map(csvCell)
        .join(',')
    })
    downloadCsv([header.map(csvCell).join(','), ...lines].join('\r\n') + '\r\n', `gradebook-${yearFile}-${termName}.csv`)
  }

  return (
    <div className="flex flex-col gap-4">
      <PulseBand
        label={t('school.gradebook.heroLabel')}
        head={termBar}
      >
        <PulseSection
          tone="violet"
          label={t('school.gradebook.hero.marks')}
          value={t('school.classrooms.hero.ofClassrooms', { n: counts.all - counts.not_started, total: counts.all })}
          unit={t('school.classrooms.hero.marksUnit')}
          caption={[
            t('school.gradebook.hero.notStarted', { count: counts.not_started }),
            counts.ready > 0 ? t('school.gradebook.hero.ready', { count: counts.ready }) : t('school.gradebook.hero.noneReady'),
            ...(term?.gradesDueDate && daysBetween(today, term.gradesDueDate) >= 0
              ? [t('school.classrooms.hero.dueIn', { date: longDate(term.gradesDueDate, calendarSystem), count: daysBetween(today, term.gradesDueDate) })]
              : []),
          ].join(' · ')}
        >
          <StackBar
            label={t('school.gradebook.hero.marksBar', { marking: counts.marking, ready: counts.ready, finalized: counts.finalized, none: counts.not_started })}
            parts={[
              { value: counts.finalized + counts.ready, tone: 'done' },
              { value: counts.marking, tone: 'part' },
              { value: counts.not_started, tone: 'rest' },
            ]}
          />
        </PulseSection>
        <PulseSection tone="orange" label={t('school.gradebook.hero.toCheck')} caption={t('school.gradebook.hero.toCheckCaption')}>
          {check.blanks + check.zero === 0 ? (
            <span className="text-sm text-[rgb(var(--text-secondary))]">{t('school.gradebook.hero.nothingToCheck')}</span>
          ) : (
            <div role="group" aria-label={t('school.gradebook.hero.toCheck')} className="flex flex-wrap gap-2">
              {check.blanks > 0 && (
                <Flag tone="orange" count={check.blanks} label={t('school.gradebook.hero.blankMarks', { count: check.blanks })} pressed={search.check === 'blank'} onClick={() => setSearch({ check: search.check === 'blank' ? undefined : 'blank' })} />
              )}
              {check.zero > 0 && (
                <Flag tone="red" count={check.zero} label={t('school.gradebook.hero.zero')} pressed={search.check === 'zero'} onClick={() => setSearch({ check: search.check === 'zero' ? undefined : 'zero' })} />
              )}
            </div>
          )}
        </PulseSection>
        <PulseSection
          tone="teal"
          label={t('school.gradebook.hero.exams')}
          value={examLabel(schoolExams, firstExam, t, calendarSystem)}
          caption={t('school.gradebook.hero.examsCaption')}
          action={
            <Link to="/exams" className="rounded text-sm font-semibold text-[rgb(var(--area-academics-ink))] hover:underline">
              {t('school.gradebook.hero.openExams')}
            </Link>
          }
        />
      </PulseBand>

      <div className="flex flex-wrap items-center gap-2.5">
        <div role="group" aria-label={t('school.gradebook.statusLabel')} className="flex flex-wrap gap-1.5">
          <button type="button" aria-pressed={!search.status} onClick={() => setSearch({ status: undefined })} className={pill(!search.status)}>
            {t('school.classrooms.allGrades')} <b className="font-semibold tabular-nums">{counts.all}</b>
          </button>
          {STATUSES.map((s) => (
            <button key={s} type="button" aria-pressed={search.status === s} onClick={() => setSearch({ status: search.status === s ? undefined : s })} className={pill(search.status === s)}>
              {t(`school.gradebook.status.${s}`)} <b className="font-semibold tabular-nums">{counts[s]}</b>
            </button>
          ))}
        </div>
        <Select
          value={teacherId ?? ''}
          onChange={(v) => setTeacherId(v || null)}
          clearable
          placeholder={t('school.classrooms.allTeachers')}
          aria-label={t('school.classrooms.teacher')}
          options={data.teachers.map((x) => ({ value: x.staffId, label: x.name }))}
          className="w-48"
        />
        <span className="flex-1" />
        <Button variant="outline" onClick={exportRows} disabled={shown.length === 0}>
          <Download className="h-4 w-4" aria-hidden="true" />
          {t('school.classrooms.export')}
        </Button>
        {viewSwitch}
      </div>

      <div className="flex min-h-8 flex-wrap items-center gap-2 text-sm">
        <span className="text-[rgb(var(--text-secondary))]" aria-live="polite">
          {filterOn
            ? t('school.classrooms.showingSome', { shown: shown.length, total: open.length }) + (search.check ? ` · ${t(`school.gradebook.checkNote.${search.check}`)}` : '')
            : t('school.classrooms.showingAll', { count: shown.length })}
        </span>
        {filterOn && (
          <Button variant="ghost" size="sm" onClick={() => { setTeacherId(null); setSearch({ status: undefined, check: undefined }) }}>
            {t('school.classrooms.showAll')}
          </Button>
        )}
      </div>

      {data.isLoading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
      ) : open.length === 0 ? (
        <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('school.gradebook.noClassrooms')}</p>
      ) : (
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
          <div className="min-w-0 flex-1">
            <div role="grid" aria-label={t('school.gradebook.tableLabel', { term: termName })} className="overflow-x-auto rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
              <div role="row" className={cn(COLUMNS, 'min-w-max bg-[rgb(var(--background-primary))] px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]')}>
                {['classroom', 'assessments', 'entered', 'average', 'belowPass', 'exam', 'status'].map((k) => (
                  <span key={k} role="columnheader">{t(`school.gradebook.col.${k}`)}</span>
                ))}
                <span role="columnheader"><span className="sr-only">{t('school.classrooms.col.open')}</span></span>
              </div>
              {shown.length === 0 ? (
                <p className="border-t border-[rgb(var(--border-secondary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('school.classrooms.noMatch')}</p>
              ) : (
                shown.map((r) => (
                  <GradebookRow key={r.id} row={r} t={t} exams={termExams} calendar={calendarSystem} open={openRow?.id === r.id} onOpen={() => setSearch({ sel: search.sel === r.id ? undefined : r.id })} />
                ))
              )}
            </div>
            <p className="mt-2 text-xs text-[rgb(var(--text-tertiary))]">
              {t('school.gradebook.footnote')} {t('school.gradebook.footnotePrePrimary')}
            </p>
          </div>
          {openRow && (
            <div className="order-first xl:sticky xl:top-4 xl:order-none xl:w-96 xl:flex-none">
              <GradebookPanel
                key={openRow.id}
                row={openRow}
                book={openBook}
                policy={policy}
                termName={termName}
                termId={termId ?? null}
                canRecord={gradePerms.create || isOnStaff(openRow)}
                onClose={() => {
                  const id = search.sel
                  setSearch({ sel: undefined })
                  requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-gradebook-open="${id}"]`)?.focus())
                }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function GradebookRow({ row, t, exams, calendar, open, onOpen }: { row: ClassroomRow; t: Translate; exams: TermExam[]; calendar: string; open: boolean; onOpen: () => void }) {
  const m = row.marks
  const exam = termExamFor(row.grades, exams)
  const sub = [gradesLabel(row.grades, t), row.teacherName].join(' · ')
  return (
    <div role="row" className={cn(COLUMNS, 'min-w-max border-t border-[rgb(var(--border-secondary))] px-4 py-2.5 text-sm hover:bg-[rgb(var(--background-primary))]', open && 'bg-[rgb(var(--area-academics-soft)/0.5)]')}>
      <span role="gridcell" className="flex min-w-0 flex-col">
        <span className="truncate font-semibold text-[rgb(var(--text-primary))]">{row.title}</span>
        <span className="truncate text-xs text-[rgb(var(--text-tertiary))]">{sub}</span>
      </span>
      <span role="gridcell" className="tabular-nums">{m ? m.assessments : '…'}</span>
      <span role="gridcell" className="tabular-nums">
        {!m ? '…' : m.assessments === 0 ? (
          <span className="text-[rgb(var(--text-tertiary))]">{t('school.gradebook.noAssessments')}</span>
        ) : (
          <>
            {t('school.gradebook.enteredOf', { entered: m.entered, cells: m.cells })}
            {m.blanks > 0 && <span className="font-semibold text-[rgb(var(--state-warning-fg))]"> · {t('school.marks.blanksOnly', { count: m.blanks })}</span>}
          </>
        )}
      </span>
      <span role="gridcell" className="font-semibold tabular-nums">{m?.classAverage == null ? '—' : `${m.classAverage.toFixed(1)}%`}</span>
      <span role="gridcell" className="tabular-nums">
        {!m || m.assessments === 0 ? '—' : m.belowPass === null ? <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.gradebook.notJudged')}</span> : m.belowPass > 0 ? <b className="text-[rgb(var(--state-danger-fg))]">{m.belowPass}</b> : '0'}
      </span>
      <span role="gridcell" className="text-xs text-[rgb(var(--text-secondary))]">{examLabel(exam.state, exam.exam, t, calendar)}</span>
      <span role="gridcell">
        {m && <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', STATUS_CHIP[m.status])}>{t(`school.gradebook.status.${m.status}`)}</span>}
      </span>
      <span role="gridcell">
        <button type="button" onClick={onOpen} data-gradebook-open={row.id} aria-expanded={open} aria-label={t('school.gradebook.quickLookAt', { name: row.title })} className={ICON_BUTTON}>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </span>
    </div>
  )
}
