/**
 * ProgressTab — the classroom's Progress tab (/classrooms/:id?tab=progress):
 * one page for how each student is doing. A "Needs a look" ribbon, an
 * attendance card and a marks card, then one student table with two lenses,
 * Marks and Register (?lens=register). The ribbon filters the table
 * (?focus=), the term pills pick the term (?term=), and a student opens the
 * same panel as on People (?student=). Taking attendance is a page step
 * (?mode=attendance&date=).
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, BookAlert, ClipboardCheck, ClipboardList, PenLine, Search, TrendingDown } from 'lucide-react'
import { useResourcePermissions, usePermission } from '@edforge/abac'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { Button, Input, cn } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAttendanceDateActions } from '../../../stores/attendance.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { gradeKeys } from '../../../hooks/useGrades'
import { periodId, type MarkRow, type ProgressFocus } from '../../../lib/progress'
import { BulkGradeModal } from '../../grades/BulkGradeModal'
import { AssignmentEditor } from '../../grades/AssignmentEditor'
import { FinalizationWizard } from '../../grades/FinalizationWizard'
import { SectionAttendanceWrapper } from '../../attendance/SectionAttendanceWrapper'
import { StudentPanel } from '../people/StudentPanel'
import { useProgressData } from './useProgressData'
import { AttendanceCard, MarksCard } from './ProgressCards'
import { MarksLens, RegisterLens, type SaveContext } from './ProgressLenses'

type ProgressSearch = {
  term?: string
  lens?: 'marks' | 'register'
  focus?: ProgressFocus | 'grade'
  student?: string
  mode?: string
  date?: string
}

const FOCUS: ProgressFocus[] = ['today', 'blank', 'marks', 'attendance']

type Tone = 'blue' | 'teal' | 'gold' | 'red' | 'orange'

const TONE: Record<Tone, { tile: string; act: string }> = {
  blue: { tile: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]', act: 'text-[rgb(var(--crayon-blue-ink))]' },
  teal: { tile: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]', act: 'text-[rgb(var(--crayon-teal-ink))]' },
  gold: { tile: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]', act: 'text-[rgb(var(--crayon-gold-ink))]' },
  red: { tile: 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]', act: 'text-[rgb(var(--crayon-red-ink))]' },
  orange: { tile: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]', act: 'text-[rgb(var(--crayon-orange-ink))]' },
}

export function ProgressTab({ section }: { section: SectionResponseDto }) {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const schoolId = useActiveSchoolId() || section.schoolId
  const search = useSearch({ strict: false }) as ProgressSearch
  const locale = getSchoolContext().resolvedSettings?.locale ?? 'en-US'
  const gradePerms = useResourcePermissions('grades')
  const canTakeAttendance = usePermission('create', 'attendance')

  const data = useProgressData(section, schoolId, search.term)
  const { people, marks, term, termId } = data
  const lens = search.lens === 'register' || !data.hasYear ? 'register' : 'marks'
  const focus = search.focus && (FOCUS as string[]).includes(search.focus) ? (search.focus as ProgressFocus) : null
  const [query, setQuery] = useState('')
  const [modal, setModal] = useState<'record' | 'assessment' | 'finalize' | null>(null)

  const setSearch = useCallback(
    (patch: Partial<ProgressSearch>) =>
      navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true }),
    [navigate],
  )
  const openDay = (date?: string) => setSearch({ mode: 'attendance', date, student: undefined })
  const openStudent = (id: string) => setSearch({ student: id })
  const closeStudent = (target: string) => {
    setSearch({ student: undefined })
    requestAnimationFrame(() => document.querySelector<HTMLElement>(target)?.focus())
  }

  const peopleById = useMemo(() => new Map(people.rows.map((r) => [r.studentId, r])), [people.rows])
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return data.markRows
      .filter((r: MarkRow) => {
        if (q && !r.name.toLowerCase().includes(q) && !r.number.toLowerCase().includes(q)) return false
        const p = peopleById.get(r.studentId)
        switch (focus) {
          case 'today':
            return !!p && (p.today === 'absent' || p.today === 'late' || p.today === 'partial')
          case 'blank':
            return r.blanks > 0
          case 'marks':
            return r.belowPass
          case 'attendance':
            return !!p?.lowAttendance
          default:
            return true
        }
      })
      .sort((a, b) => Number(a.left) - Number(b.left) || a.name.localeCompare(b.name))
  }, [data.markRows, query, focus, peopleById])

  const todayDay = data.registerDays.find((d) => d.isToday) ?? null
  const absentToday = people.summary.missingToday
  const passMark = people.thresholds.passMark
  const linePct = people.thresholds.atRiskPct

  const save: SaveContext | null =
    termId && data.yearId && section.courseId && section.primaryTeacherId
      ? {
          sectionId: section.sectionId,
          courseId: section.courseId,
          courseName: section.courseName,
          schoolId,
          termId,
          academicYearId: data.yearId,
          teacherId: section.primaryTeacherId,
        }
      : null
  const canEditMarks = gradePerms.edit && !!save
  // A finalized term reads only: no new marks, no blanks to chase.
  const canRecord = gradePerms.create && !!save && !marks.allFinal
  const policyCategories = data.categories.map((c) => ({ id: c.id, label: c.name }))
  const panelRow = search.student ? peopleById.get(search.student) ?? null : null

  if (search.mode === 'attendance') {
    return <AttendanceStep sectionId={section.sectionId} date={search.date} today={data.today} onBack={() => setSearch({ mode: undefined, date: undefined })} t={t} />
  }

  const tiles: Array<{ key: string; tone: Tone; icon: typeof ClipboardCheck; big: string; label: string; act: string; pressed: boolean; onClick: () => void }> = []
  if (todayDay && !todayDay.taken && canTakeAttendance) {
    tiles.push({ key: 'today', tone: 'blue', icon: ClipboardCheck, big: t('classrooms.progress.ribbon.notTaken'), label: t('classrooms.progress.ribbon.todayLabel'), act: t('classrooms.progress.takeAttendance'), pressed: false, onClick: () => openDay(undefined) })
  } else if (todayDay?.taken && absentToday > 0) {
    tiles.push({ key: 'today', tone: 'teal', icon: ClipboardCheck, big: String(absentToday), label: t('classrooms.progress.ribbon.absentToday'), act: t('classrooms.progress.ribbon.showThem'), pressed: focus === 'today', onClick: () => setSearch({ focus: focus === 'today' ? undefined : 'today', lens: 'register' }) })
  }
  if (marks.blanks > 0 && !marks.allFinal) {
    tiles.push({ key: 'blank', tone: 'orange', icon: PenLine, big: t('classrooms.progress.ribbon.blanks', { count: marks.blanks }), label: t('classrooms.progress.ribbon.blanksLabel', { count: marks.blankStudents }), act: t('classrooms.progress.ribbon.showThem'), pressed: focus === 'blank', onClick: () => setSearch({ focus: focus === 'blank' ? undefined : 'blank', lens: undefined }) })
  }
  if (passMark !== null && marks.belowPass > 0) {
    tiles.push({ key: 'marks', tone: 'red', icon: BookAlert, big: String(marks.belowPass), label: t('classrooms.progress.ribbon.belowPass', { mark: passMark }), act: t('classrooms.progress.ribbon.showThem'), pressed: focus === 'marks', onClick: () => setSearch({ focus: focus === 'marks' ? undefined : 'marks', lens: undefined }) })
  }
  if (people.summary.lowAttendance > 0) {
    tiles.push({ key: 'attendance', tone: 'gold', icon: TrendingDown, big: String(people.summary.lowAttendance), label: t('classrooms.progress.ribbon.under', { pct: linePct }), act: t('classrooms.progress.ribbon.showThem'), pressed: focus === 'attendance', onClick: () => setSearch({ focus: focus === 'attendance' ? undefined : 'attendance', lens: 'register' }) })
  }

  const focusNote: Record<ProgressFocus, string> = {
    today: t('classrooms.progress.focus.today'),
    blank: t('classrooms.progress.focus.blank'),
    marks: t('classrooms.progress.focus.marks', { mark: passMark ?? 0 }),
    attendance: t('classrooms.progress.focus.attendance', { pct: linePct }),
  }
  const total = data.markRows.filter((r) => !r.left).length
  const filterOn = !!focus || !!query

  return (
    <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-6">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-semibold text-[rgb(var(--text-primary))]">{t('classrooms.progress.title')}</h2>
          {data.periods.length > 0 && (
            <div role="group" aria-label={t('classrooms.progress.termLabel')} className="inline-flex flex-wrap gap-0.5 rounded-xl bg-[rgb(var(--background-tertiary))] p-1">
              {data.periods.map((p) => {
                const id = periodId(p)
                const on = id === termId
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setSearch({ term: id })}
                    className={cn('inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm', on ? 'bg-[rgb(var(--background-secondary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'font-medium text-[rgb(var(--text-secondary))]')}
                  >
                    {p.name}
                    {p.isCurrent && <span className="text-xs font-medium text-[rgb(var(--text-tertiary))]">{t('classrooms.progress.current')}</span>}
                  </button>
                )
              })}
            </div>
          )}
          <span className="flex-1" />
          {canRecord && (
            <Button variant="outline" onClick={() => setModal('record')}>
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
              {t('classrooms.progress.recordMarks')}
            </Button>
          )}
          {canTakeAttendance && (
            <Button onClick={() => openDay(undefined)}>
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              {t('classrooms.progress.takeAttendance')}
            </Button>
          )}
        </div>

        {tiles.length > 0 && (
          <div role="group" aria-label={t('classrooms.people.needsLook')} className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-4">
            {tiles.map((tile) => (
              <button
                key={tile.key}
                type="button"
                aria-pressed={tile.key === 'today' && tile.tone === 'blue' ? undefined : tile.pressed}
                onClick={tile.onClick}
                className={cn(
                  'flex items-start gap-3 rounded-xl border bg-[rgb(var(--background-primary))] px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
                  tile.pressed ? 'border-[rgb(var(--text-primary))] shadow-[inset_0_0_0_1px_rgb(var(--text-primary))]' : 'border-transparent hover:border-[rgb(var(--border-primary)/0.5)]',
                )}
              >
                <span className={cn('grid h-9 w-9 flex-none place-items-center rounded-lg', TONE[tile.tone].tile)} aria-hidden="true">
                  <tile.icon className="h-4.5 w-4.5" />
                </span>
                <span>
                  <span className="block text-lg font-bold tabular-nums text-[rgb(var(--text-primary))]">{tile.big}</span>
                  <span className="block text-sm text-[rgb(var(--text-secondary))]">{tile.label}</span>
                  <span className={cn('mt-0.5 block text-xs font-semibold', TONE[tile.tone].act)}>{tile.act}</span>
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <AttendanceCard
            rate30={data.rate30}
            lowCount={people.summary.lowAttendance}
            linePct={linePct}
            days={data.registerDays}
            loading={data.daysLoading}
            calendarMissing={data.calendarMissing}
            calendar={data.calendarSystem}
            locale={locale}
            onOpenDay={canTakeAttendance ? openDay : undefined}
            t={t}
          />
          <MarksCard
            termName={term?.name ?? null}
            marks={marks}
            passMark={passMark}
            gradesDue={term?.gradesDueDate ?? null}
            calendar={data.calendarSystem}
            hasYear={data.hasYear}
            hasTerms={data.periods.length > 0}
            onFinalize={gradePerms.edit && termId ? () => setModal('finalize') : undefined}
            t={t}
          />
        </div>

        <section aria-labelledby="progress-students" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 id="progress-students" tabIndex={-1} className="text-base font-semibold text-[rgb(var(--text-primary))] !outline-none">{t('classrooms.people.students')}</h3>
            <span className="flex-1" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('classrooms.people.searchPlaceholder')}
              aria-label={t('classrooms.people.searchLabel')}
              prefix={<Search className="h-4 w-4" aria-hidden="true" />}
              className="w-72"
            />
            <div role="group" aria-label={t('classrooms.progress.lensLabel')} className="inline-flex gap-0.5 rounded-xl bg-[rgb(var(--background-tertiary))] p-1">
              {data.hasYear && (
                <button type="button" aria-pressed={lens === 'marks'} onClick={() => setSearch({ lens: undefined })} className={seg(lens === 'marks')}>
                  {t('classrooms.progress.lens.marks')}
                </button>
              )}
              <button type="button" aria-pressed={lens === 'register'} onClick={() => setSearch({ lens: 'register' })} className={seg(lens === 'register')}>
                {t('classrooms.progress.lens.register')}
              </button>
            </div>
          </div>

          <div className="flex min-h-8 flex-wrap items-center gap-2 text-sm">
            <span className="text-[rgb(var(--text-secondary))]" aria-live="polite">
              {filterOn
                ? t('classrooms.people.showingSome', { shown: shown.filter((r) => !r.left).length, total }) + (focus ? ` · ${focusNote[focus]}` : '')
                : t('classrooms.people.showingAll', { total })}
            </span>
            {filterOn && (
              <Button variant="ghost" size="sm" onClick={() => { setQuery(''); setSearch({ focus: undefined }) }}>
                {t('classrooms.people.showEveryone')}
              </Button>
            )}
          </div>

          {people.isLoading || (lens === 'marks' && data.gradesLoading) ? (
            <div className="flex flex-col gap-2" aria-busy="true">
              {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-[rgb(var(--background-tertiary))]" />)}
            </div>
          ) : total === 0 ? (
            <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.progress.noStudents')}</p>
          ) : shown.length === 0 ? (
            <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.people.noMatch')}</p>
          ) : lens === 'marks' ? (
            data.columns.length === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.5)] px-6 py-10 text-center">
                <p className="font-semibold text-[rgb(var(--text-primary))]">{t('classrooms.progress.noAssessmentsTitle')}</p>
                <p className="max-w-md text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.progress.noAssessmentsBody')}</p>
                {canRecord && <Button onClick={() => setModal('assessment')}>{t('classrooms.progress.lens.addAssessment')}</Button>}
              </div>
            ) : (
              <MarksLens
                rows={shown}
                columns={data.columns}
                categories={data.categories}
                canEdit={canEditMarks}
                save={save}
                passMark={passMark}
                openStudentId={panelRow?.studentId ?? null}
                onOpenStudent={openStudent}
                onAddAssessment={canRecord ? () => setModal('assessment') : undefined}
                onOpenClasswork={() => navigate({ search: { tab: 'classwork' } as never })}
                calendar={data.calendarSystem}
                t={t}
              />
            )
          ) : (
            <RegisterLens
              rows={shown}
              people={peopleById}
              days={data.registerDays}
              codes={data.codes}
              openStudentId={panelRow?.studentId ?? null}
              onOpenStudent={openStudent}
              onOpenDay={canTakeAttendance ? openDay : undefined}
              calendar={data.calendarSystem}
              locale={locale}
              t={t}
            />
          )}
        </section>
      </div>

      {panelRow && (
        <div className="order-first xl:sticky xl:top-4 xl:order-none xl:w-100 xl:flex-none">
          <StudentPanel
            key={panelRow.studentId}
            row={panelRow}
            section={section}
            schoolId={schoolId}
            thresholds={people.thresholds}
            onClose={() => closeStudent(`[data-student-open="${panelRow.studentId}"]`)}
            onRemoved={() => closeStudent('#progress-students')}
          />
        </div>
      )}

      {modal === 'record' && save && (
        <BulkGradeModal
          open
          onClose={() => setModal(null)}
          students={data.roster}
          sectionId={section.sectionId}
          courseId={save.courseId}
          courseName={section.courseName}
          schoolId={schoolId}
          termId={save.termId}
          academicYearId={save.academicYearId}
          teacherId={save.teacherId}
          categories={policyCategories}
        />
      )}
      {modal === 'assessment' && save && (
        <AssignmentEditor
          onClose={() => setModal(null)}
          sectionId={section.sectionId}
          courseId={save.courseId}
          schoolId={schoolId}
          termId={save.termId}
          academicYearId={save.academicYearId}
          teacherId={save.teacherId}
          students={data.roster}
          categories={policyCategories}
        />
      )}
      {modal === 'finalize' && termId && (
        <FinalizationWizard
          open
          onClose={() => {
            setModal(null)
            void queryClient.invalidateQueries({ queryKey: gradeKeys.sectionGrades() })
          }}
          sectionId={section.sectionId}
          schoolId={schoolId}
          termId={termId}
        />
      )}
    </div>
  )
}

function AttendanceStep({ sectionId, date, today, onBack, t }: { sectionId: string; date?: string; today: string; onBack: () => void; t: (key: string, values?: Record<string, unknown>) => string }) {
  const { setSelectedDate } = useAttendanceDateActions()
  useEffect(() => {
    const valid = date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today ? date : today
    setSelectedDate(valid)
  }, [date, today, setSelectedDate])
  // The attendance board shares this date; leave it on today.
  useEffect(() => () => setSelectedDate(today), [today, setSelectedDate])
  return (
    <div className="flex flex-col gap-4">
      <div>
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-sm font-semibold text-[rgb(var(--action-secondary-fg))] hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('classrooms.progress.backToProgress')}
        </button>
      </div>
      <h2 className="text-2xl font-semibold text-[rgb(var(--text-primary))]">{t('classrooms.progress.takeAttendance')}</h2>
      <SectionAttendanceWrapper sectionId={sectionId} />
    </div>
  )
}

function seg(on: boolean): string {
  return cn(
    'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm',
    on ? 'bg-[rgb(var(--background-secondary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'font-medium text-[rgb(var(--text-secondary))]',
  )
}
