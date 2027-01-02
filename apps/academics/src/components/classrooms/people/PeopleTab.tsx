/**
 * PeopleTab — the classroom's People tab (/classrooms/:id?tab=people):
 * teachers, then students as a class view (default) or a list, with a
 * "Needs a look" ribbon and one banner for students outside the course's
 * grades. Everything shown comes from endpoints that exist today.
 *
 * Opening a student shows the student panel beside the roster
 * (?student=<id>). Add students, Roster PDF and Roll numbers turn the tab into
 * their own pages (?mode=add, ?mode=roster, ?mode=rolls); Roll numbers waits
 * for `acadRollNumbers`. A closed classroom's roster reads only.
 */
import { useCallback, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { AlertTriangle, BookAlert, ClipboardCheck, LayoutGrid, List, ListOrdered, Search, TrendingDown, UserPlus } from 'lucide-react'
import { useAcadFlag, useResourcePermissions } from '@edforge/abac'
import { Button, Checkbox, Input, NativeSelect, PdfAction, Skeleton, cn, ConfirmSheet, useIsPhone } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { sectionKeys } from '../../../hooks/useSections'
import { removeStudentFromSection } from '../../../services/academics.service'
import { filterPeople, gradeCounts, sortPeople, type PeopleFocus, type PeopleSort } from '../../../lib/people-insights'
import { usePeopleData } from './usePeopleData'
import { usePresenceSummary } from '../../../hooks/usePresenceSummary'
import { listColumns, StudentRow, StudentTile, TeachersStrip, gradeLabel } from './PeopleViews'
import { StudentPanel } from './StudentPanel'
import { AddStudentsWorkspace } from './AddStudentsWorkspace'
import { RosterWorkspace } from './RosterWorkspace'
import { RollNumbersWorkspace } from './RollNumbersWorkspace'
import { PhonePeople } from './PhonePeople'

type PeopleSearch = { roster?: 'list'; focus?: PeopleFocus; grade?: string; student?: string; mode?: 'add' | 'roster' | 'rolls' }

const FOCUS_VALUES: PeopleFocus[] = ['today', 'attendance', 'marks', 'grade']
const SORTS: PeopleSort[] = ['needs', 'name', 'attendance', 'marks', 'newest']

export function PeopleTab({ section, closed = false }: { section: SectionResponseDto; closed?: boolean }) {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const schoolId = useActiveSchoolId() || section.schoolId
  const search = useSearch({ strict: false }) as PeopleSearch
  const view = search.roster === 'list' ? 'list' : 'cards'
  const asked = search.focus && FOCUS_VALUES.includes(search.focus) ? search.focus : null
  const grade = search.grade || null
  const rollNumbersOn = useAcadFlag('acadRollNumbers')
  const schedPerms = useResourcePermissions('scheduling')
  const canNumber = rollNumbersOn && schedPerms.edit

  const isPhone = useIsPhone()
  // A step brings its own reads; the roster insights wait until the tab shows.
  const { rows, summary, thresholds, teachers, courseGrades, showAttendance, isLoading } = usePeopleData(section, schoolId, { enabled: !search.mode })
  const focus = asked && (showAttendance || (asked !== 'today' && asked !== 'attendance')) ? asked : null
  const presence = usePresenceSummary(!search.mode)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<PeopleSort>('needs')
  const [selectMode, setSelectMode] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [removing, setRemoving] = useState(false)

  const setSearch = useCallback(
    (patch: Partial<PeopleSearch>) => {
      setSelected(new Set())
      navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true })
    },
    [navigate],
  )

  const shown = useMemo(
    () => sortPeople(filterPeople(rows, { focus, grade, search: query }), sort),
    [rows, focus, grade, query, sort],
  )
  const grades = useMemo(() => gradeCounts(rows), [rows])
  const inGrade = shown.filter((r) => r.inCourseGrades !== false)
  const outGrade = shown.filter((r) => r.inCourseGrades === false)
  const groupList = view === 'list' && outGrade.length > 0

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const openStudent = (id: string) =>
    navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, student: id })) as never, replace: true })
  const closeStudent = (focusTarget: string) => {
    navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, student: undefined })) as never, replace: true })
    requestAnimationFrame(() => document.querySelector<HTMLElement>(focusTarget)?.focus())
  }
  const panelRow = search.student ? rows.find((r) => r.studentId === search.student) ?? null : null
  const openAdd = () => setSearch({ mode: 'add', student: undefined })
  // Keeps the selection: the roster page can print only the selected students.
  const openRoster = () =>
    navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, mode: 'roster', student: undefined })) as never, replace: true })
  const allShownSelected = shown.length > 0 && shown.every((r) => selected.has(r.studentId))
  const selectedRows = rows.filter((r) => selected.has(r.studentId))

  const removeSelected = async () => {
    setRemoving(true)
    let done = 0
    const failed: string[] = []
    for (const r of selectedRows) {
      try {
        await removeStudentFromSection(section.sectionId, schoolId, r.studentId)
        done += 1
      } catch {
        failed.push(r.name)
      }
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: sectionKeys.roster(section.sectionId) }),
      queryClient.invalidateQueries({ queryKey: sectionKeys.detail(section.sectionId) }),
      queryClient.invalidateQueries({ queryKey: sectionKeys.lists() }),
    ])
    setRemoving(false)
    setConfirmRemove(false)
    setSelected(new Set())
    if (panelRow && selected.has(panelRow.studentId)) closeStudent('#people-students')
    if (failed.length === 0) toast.success(t('classrooms.people.removedCount', { count: done }))
    else toast.error(t('classrooms.people.removedSome', { count: done, names: failed.join(', ') }))
  }

  const focusNote: Record<PeopleFocus, string> = {
    today: t('classrooms.people.focus.today'),
    attendance: t('classrooms.people.focus.attendance', { pct: thresholds.atRiskPct }),
    marks: t('classrooms.people.focus.marks'),
    grade: t('classrooms.people.focus.grade'),
  }
  const filterOn = !!focus || !!grade || !!query
  const showRibbon =
    summary.total > 0 && (showAttendance ? !summary.todayTaken || summary.missingToday + summary.lowAttendance + summary.belowPass > 0 : summary.belowPass > 0)
  const seatPct = section.maxEnrollment ? Math.min(100, Math.round((summary.total / section.maxEnrollment) * 100)) : 0

  const insight = (key: PeopleFocus, tone: 'teal' | 'blue' | 'gold' | 'red') => ({
    pressed: focus === key,
    className: cn(
      'flex items-start gap-3 rounded-xl border bg-[rgb(var(--background-primary))] px-4 py-3 text-left',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
      focus === key ? 'border-[rgb(var(--text-primary))] shadow-[inset_0_0_0_1px_rgb(var(--text-primary))]' : 'border-transparent hover:border-[rgb(var(--border-primary)/0.5)]',
    ),
    tile: {
      teal: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
      blue: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
      gold: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
      red: 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]',
    }[tone],
    act: {
      teal: 'text-[rgb(var(--tint-ink))]',
      blue: 'text-[rgb(var(--tint-ink))]',
      gold: 'text-[rgb(var(--state-warning-fg))]',
      red: 'text-[rgb(var(--state-danger-fg))]',
    }[tone],
    onClick: () => setSearch({ focus: focus === key ? undefined : key }),
  })

  const today = insight('today', summary.todayTaken ? 'teal' : 'blue')
  const att = insight('attendance', 'gold')
  const marks = insight('marks', 'red')

  if (search.mode === 'add' && !closed) {
    return <AddStudentsWorkspace section={section} schoolId={schoolId} onDone={() => setSearch({ mode: undefined })} />
  }
  if (search.mode === 'roster') {
    return <RosterWorkspace section={section} schoolId={schoolId} selectedIds={[...selected]} onDone={() => setSearch({ mode: undefined })} />
  }
  if (search.mode === 'rolls' && canNumber) {
    return <RollNumbersWorkspace section={section} schoolId={schoolId} onDone={() => setSearch({ mode: undefined })} />
  }
  if (isPhone) {
    return <PhonePeople rows={rows} loading={isLoading} canAdd={!closed} canNumber={canNumber} onStep={(mode) => setSearch({ mode })} />
  }

  return (
    <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-6">
        <TeachersStrip
          teachers={teachers}
          t={t}
          presenceByUserId={presence.data}
          onAddCoTeacher={closed ? undefined : () => navigate({ to: `/classrooms/${section.sectionId}/edit`, hash: 'coTeachers' })}
        />

        <section aria-labelledby="people-students" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="people-students" tabIndex={-1} className="text-lg font-semibold text-[rgb(var(--text-primary))] !outline-none">{t('classrooms.people.students')}</h2>
            <span className="inline-flex items-center gap-2.5 text-sm text-[rgb(var(--text-secondary))]">
              <span className="h-2 w-40 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]" aria-hidden="true">
                <span className="block h-full rounded-full bg-[rgb(var(--tint))]" style={{ width: `${seatPct}%` }} />
              </span>
              {t('classrooms.people.seats', { count: summary.total, max: section.maxEnrollment })}
              {summary.total > section.maxEnrollment && <span className="text-state-warning-fg">{t('classes.overCapacity')}</span>}
            </span>
            <span className="flex-1" />
            <PdfAction label={t('classrooms.people.rosterPdf')} onClick={openRoster} />
            {!closed && canNumber && rows.length > 0 && (
              <Button variant="outline" onClick={() => setSearch({ mode: 'rolls', student: undefined })}>
                <ListOrdered className="h-4 w-4" aria-hidden="true" />
                {t('classrooms.people.rollNumbers')}
              </Button>
            )}
            {!closed && (
              <Button onClick={openAdd}>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                {t('classrooms.people.addStudents')}
              </Button>
            )}
          </div>

          {summary.outsideGrades > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[rgb(var(--state-warning-bg))] px-4 py-3 text-sm text-[rgb(var(--state-warning-fg))]">
              <AlertTriangle className="h-5 w-5 flex-none" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <b className="font-semibold">{t('classrooms.people.outsideTitle', { count: summary.outsideGrades, course: section.courseName ?? '' })}</b>{' '}
                {t('classrooms.people.outsideBody')}
              </span>
              <Button variant="outline" size="sm" onClick={() => setSearch({ focus: 'grade', roster: 'list' })}>
                {t('classrooms.people.reviewOutside', { count: summary.outsideGrades })}
              </Button>
            </div>
          )}

          {showRibbon && (
            <div role="group" aria-label={t('classrooms.people.needsLook')} className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {showAttendance && (
                <>
                  <button type="button" aria-pressed={today.pressed} className={today.className} onClick={summary.todayTaken ? today.onClick : () => navigate({ search: { tab: 'progress', mode: 'attendance' } as never })}>
                    <span className={cn('grid h-9 w-9 flex-none place-items-center rounded-lg', today.tile)} aria-hidden="true"><ClipboardCheck className="h-4.5 w-4.5" /></span>
                    <span>
                      <span className="block text-lg font-bold tabular-nums text-[rgb(var(--text-primary))]">
                        {summary.todayTaken ? t('classrooms.people.presentOf', { present: summary.present, total: summary.total }) : t('classrooms.people.notTakenYet')}
                      </span>
                      <span className="block text-sm text-[rgb(var(--text-secondary))]">
                        {summary.todayTaken ? t('classrooms.people.missingToday', { count: summary.missingToday }) : t('classrooms.people.todayNotTaken')}
                      </span>
                      <span className={cn('mt-0.5 block text-xs font-semibold', today.act)}>
                        {summary.todayTaken ? t('classrooms.people.showMissing') : t('classrooms.people.takeAttendance')}
                      </span>
                    </span>
                  </button>
                  <button type="button" aria-pressed={att.pressed} className={att.className} onClick={att.onClick}>
                    <span className={cn('grid h-9 w-9 flex-none place-items-center rounded-lg', att.tile)} aria-hidden="true"><TrendingDown className="h-4.5 w-4.5" /></span>
                    <span>
                      <span className="block text-lg font-bold tabular-nums text-[rgb(var(--text-primary))]">{summary.lowAttendance}</span>
                      <span className="block text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.people.lowAttendance', { pct: thresholds.atRiskPct })}</span>
                      <span className={cn('mt-0.5 block text-xs font-semibold', att.act)}>{t('classrooms.people.showThem')}</span>
                    </span>
                  </button>
                </>
              )}
              {thresholds.passMark !== null && (
                <button type="button" aria-pressed={marks.pressed} className={marks.className} onClick={marks.onClick}>
                  <span className={cn('grid h-9 w-9 flex-none place-items-center rounded-lg', marks.tile)} aria-hidden="true"><BookAlert className="h-4.5 w-4.5" /></span>
                  <span>
                    <span className="block text-lg font-bold tabular-nums text-[rgb(var(--text-primary))]">{summary.belowPass}</span>
                    <span className="block text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.people.belowPass', { mark: thresholds.passMark })}</span>
                    <span className={cn('mt-0.5 block text-xs font-semibold', marks.act)}>{t('classrooms.people.showThem')}</span>
                  </span>
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('classrooms.people.searchPlaceholder')}
              aria-label={t('classrooms.people.searchLabel')}
              prefix={<Search className="h-4 w-4" aria-hidden="true" />}
              className="w-72"
            />
            {grades.length > 1 && (
              <div role="group" aria-label={t('classrooms.people.gradeFilter')} className="flex flex-wrap gap-1.5">
                <button type="button" aria-pressed={!grade} onClick={() => setSearch({ grade: undefined })} className={chip(!grade)}>
                  {t('classrooms.people.allGrades')} <b className="font-semibold tabular-nums">{rows.length}</b>
                </button>
                {grades.map((g) => (
                  <button key={g.grade} type="button" aria-pressed={grade === g.grade} onClick={() => setSearch({ grade: g.grade })} className={chip(grade === g.grade)}>
                    {gradeLabel(g.grade, t)} <b className="font-semibold tabular-nums">{g.count}</b>
                  </button>
                ))}
              </div>
            )}
            <span className="flex-1" />
            <NativeSelect
              value={sort}
              onChange={(v) => v && setSort(v as PeopleSort)}
              options={SORTS.filter((value) => showAttendance || value !== 'attendance').map((value) => ({ value, label: t(`classrooms.people.sort.${value}`) }))}
              aria-label={t('classrooms.people.sortLabel')}
              className="w-60"
            />
            {view === 'cards' && (
              <Button variant="outline" aria-pressed={selectMode} onClick={() => { setSelectMode((v) => !v); setSelected(new Set()) }}>
                {selectMode ? t('classrooms.people.doneSelecting') : t('classrooms.people.select')}
              </Button>
            )}
            <div role="group" aria-label={t('classrooms.people.viewLabel')} className="inline-flex gap-0.5 rounded-xl bg-[rgb(var(--background-tertiary))] p-1">
              <button type="button" aria-pressed={view === 'cards'} onClick={() => setSearch({ roster: undefined })} className={seg(view === 'cards')}>
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />{t('classrooms.people.classView')}
              </button>
              <button type="button" aria-pressed={view === 'list'} onClick={() => setSearch({ roster: 'list' })} className={seg(view === 'list')}>
                <List className="h-3.5 w-3.5" aria-hidden="true" />{t('classrooms.people.listView')}
              </button>
            </div>
          </div>

          <div className="flex min-h-8 flex-wrap items-center gap-2 text-sm">
            <span className="text-[rgb(var(--text-secondary))]" aria-live="polite">
              {filterOn
                ? t('classrooms.people.showingSome', { shown: shown.length, total: rows.length }) + (focus ? ` · ${focusNote[focus]}` : '')
                : t('classrooms.people.showingAll', { total: rows.length })}
            </span>
            {filterOn && (
              <Button variant="ghost" size="sm" onClick={() => { setQuery(''); setSearch({ focus: undefined, grade: undefined }) }}>
                {t('classrooms.people.showEveryone')}
              </Button>
            )}
          </div>

          {selected.size > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[rgb(var(--tint-soft))] px-4 py-2.5 font-semibold text-[rgb(var(--tint-ink))]">
              <span>{t('classrooms.people.selectedCount', { count: selected.size })}</span>
              <span className="flex-1" />
              <PdfAction size="inline" label={t('classrooms.people.rosterForThese')} onClick={openRoster} />
              {!closed && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmRemove(true)}
                  className="border-[rgb(var(--state-danger-border))] text-[rgb(var(--state-danger-fg))] hover:bg-[rgb(var(--state-danger-bg))]"
                >
                  {t('classrooms.people.removeFromClassroom')}
                </Button>
              )}
            </div>
          )}

          {isLoading ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-32 rounded-2xl" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.5)] px-6 py-12 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]" aria-hidden="true"><UserPlus className="h-6 w-6" /></span>
              <p className="font-semibold text-[rgb(var(--text-primary))]">{t('classrooms.people.emptyTitle')}</p>
              <p className="max-w-md text-sm text-[rgb(var(--text-secondary))]">
                {closed ? t('classrooms.roster.closed') : t('classrooms.people.emptyBody', { grades: courseGrades.map((g) => gradeLabel(g, t)).join(', ') || '—' })}
              </p>
              {!closed && <Button variant="outline" onClick={openAdd}>{t('classrooms.people.addStudents')}</Button>}
            </div>
          ) : shown.length === 0 ? (
            <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.people.noMatch')}</p>
          ) : view === 'cards' ? (
            <div className={cn('grid grid-cols-1 gap-3 sm:grid-cols-2', panelRow ? '2xl:grid-cols-3' : 'lg:grid-cols-3 xl:grid-cols-4')}>
              {shown.map((r) => (
                <StudentTile
                  showAttendance={showAttendance}
                  key={r.studentId}
                  row={r}
                  t={t}
                  selectMode={selectMode}
                  selected={selected.has(r.studentId)}
                  open={panelRow?.studentId === r.studentId}
                  onActivate={() => (selectMode ? toggle(r.studentId) : openStudent(r.studentId))}
                />
              ))}
            </div>
          ) : (
            <div role="grid" aria-label={t('classrooms.people.students')} className="overflow-x-auto rounded-xl border border-[rgb(var(--border-primary)/0.3)]">
              <div role="row" className={cn(listColumns(showAttendance), 'bg-[rgb(var(--background-primary))] px-4 py-2.5 text-xs font-semibold text-[rgb(var(--text-tertiary))]')}>
                <span role="columnheader">
                  <Checkbox
                    size="sm"
                    checked={allShownSelected}
                    indeterminate={!allShownSelected && shown.some((r) => selected.has(r.studentId))}
                    onChange={() => setSelected(allShownSelected ? new Set() : new Set(shown.map((r) => r.studentId)))}
                    aria-label={t('classrooms.people.selectAllShown')}
                  />
                </span>
                <span role="columnheader">{t('classrooms.people.col.student')}</span>
                <span role="columnheader">{t('classrooms.people.col.grade')}</span>
                {showAttendance && (
                  <>
                    <span role="columnheader">{t('classrooms.people.col.attendance')}</span>
                    <span role="columnheader">{t('classrooms.people.col.today')}</span>
                  </>
                )}
                <span role="columnheader">{t('classrooms.people.col.marks')}</span>
                <span role="columnheader"><span className="sr-only">{t('classrooms.people.col.open')}</span></span>
              </div>
              {(groupList ? [{ key: 'in', rows: inGrade }, { key: 'out', rows: outGrade }] : [{ key: 'all', rows: shown }]).map((g) =>
                g.rows.length === 0 ? null : (
                  <div key={g.key} role="rowgroup">
                    {groupList && (
                      <div
                        role="row"
                        className={cn(
                          'border-t border-[rgb(var(--border-secondary))] px-4 py-2 text-xs font-semibold',
                          g.key === 'out' ? 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]' : 'bg-[rgb(var(--background-primary))] text-[rgb(var(--text-secondary))]',
                        )}
                      >
                        <span role="columnheader">
                          {g.key === 'out'
                            ? t('classrooms.people.groupOut', { count: g.rows.length })
                            : t('classrooms.people.groupIn', { count: g.rows.length })}
                        </span>
                      </div>
                    )}
                    {g.rows.map((r) => (
                      <StudentRow key={r.studentId} row={r} t={t} showAttendance={showAttendance} selected={selected.has(r.studentId)} open={panelRow?.studentId === r.studentId} onToggle={() => toggle(r.studentId)} onOpen={() => openStudent(r.studentId)} />
                    ))}
                  </div>
                ),
              )}
            </div>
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
            thresholds={thresholds}
            showAttendance={showAttendance}
            onClose={() => closeStudent(`[data-student-open="${panelRow.studentId}"]`)}
            onRemoved={closed ? undefined : () => closeStudent('#people-students')}
          />
        </div>
      )}

      <ConfirmSheet
        open={confirmRemove}
        onCancel={() => setConfirmRemove(false)}
        onConfirm={removeSelected}
        title={t('classrooms.people.confirmRemoveTitle', { count: selectedRows.length })}
        body={t('classrooms.people.confirmRemoveBody')}
        confirmLabel={t('classrooms.people.removeFromClassroom')}
        cancelLabel={t('classrooms.people.keepThem')}
        tone="danger"
        busy={removing}
      />
    </div>
  )
}

function chip(on: boolean): string {
  return cn(
    'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm',
    on
      ? 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))] font-semibold text-[rgb(var(--tint-ink))]'
      : 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] font-medium text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]',
  )
}

function seg(on: boolean): string {
  return cn(
    'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm',
    on ? 'bg-[rgb(var(--background-secondary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'font-medium text-[rgb(var(--text-secondary))]',
  )
}
