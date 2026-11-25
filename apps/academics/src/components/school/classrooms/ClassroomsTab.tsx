/**
 * The Classrooms tab (/classrooms, ?tab=classrooms): one hero band (today's
 * attendance, the term's marks, seats), then every classroom of the chosen
 * year as cards or a grouped list. The view, group, grade chip, seat flag,
 * year and open quick look live in the URL; search, teacher, course, status
 * and sort are page state.
 *
 * Replaces the Attention Corner and the KPI band, which counted only the
 * first 50 classrooms and used the device's date.
 */
import { useCallback, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { usePermission, useResourcePermissions } from '@edforge/abac'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { Download, LayoutGrid, List, Plus, School, Search } from 'lucide-react'
import { Button, InlineAlert, Input, Select, cn } from '@edforge/ui'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { backendPending } from '../../../lib/backend-pending'
import { formatSchoolDate, schoolToday } from '@edforge/date-utils'
import { useDownloadRosterPdf } from '../../../hooks/useSections'
import { useSectionGradeMismatches } from '../../../hooks/useSectionRules'
import { useClassroomStaffWrite } from '../../../hooks/useClassroomStaffWrite'
import { useYearFileLabel, useYearLabel } from '../../../hooks/useYearLabel'
import { rosterFileName } from '../../../lib/roster'
import { longDate } from '../../../lib/school-date'
import { todayLabel as todayText } from '../../../lib/school/attendance'
import {
  classroomsToCsv,
  downloadCsv,
  filterClassrooms,
  gradeChips,
  gradesLabel,
  groupClassrooms,
  marksText,
  marksTotals,
  seatsSummary,
  sortClassrooms,
  todaySummary,
  type ClassroomFilter,
  type ClassroomGroup,
  type ClassroomRow,
  type ClassroomSort,
  type SeatFocus,
  type StatusFilter,
} from '../../../lib/school/classrooms'
import { Flag, PulseBand, PulseSection, StackBar } from '@edforge/ui'
import { YearChip } from '../YearChip'
import { ClassroomTile } from './ClassroomTile'
import { ClassroomsList } from './ClassroomsList'
import { QuickLook } from './QuickLook'
import { useClassroomsData } from './useClassroomsData'

export interface ClassroomsSearch {
  view?: 'list'
  group?: Exclude<ClassroomGroup, 'teacher'>
  grade?: string
  focus?: SeatFocus
  sel?: string
  year?: string
}

const SORTS: ClassroomSort[] = ['grade', 'attention', 'fullest', 'emptiest', 'teacher']
const GROUPS: ClassroomGroup[] = ['teacher', 'grade', 'course', 'none']
const STATUSES: StatusFilter[] = ['active', 'closed', 'all']

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 86_400_000)
}

function chip(on: boolean): string {
  return cn(
    'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm',
    on
      ? 'border-[rgb(var(--crayon-violet))] bg-[rgb(var(--crayon-violet-soft))] font-semibold text-[rgb(var(--crayon-violet-ink))]'
      : 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] font-medium text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]',
  )
}

function seg(on: boolean): string {
  return cn(
    'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm',
    on ? 'bg-[rgb(var(--background-secondary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'font-medium text-[rgb(var(--text-secondary))]',
  )
}

const GO = 'text-sm font-semibold text-[rgb(var(--crayon-violet-ink))] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] rounded'

export function ClassroomsTab() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const search = useSearch({ strict: false }) as ClassroomsSearch
  const schedPerms = useResourcePermissions('scheduling')
  const gradePerms = useResourcePermissions('grades')
  const canTake = usePermission('create', 'attendance')
  const isOnStaff = useClassroomStaffWrite()
  const canRecordIn = (r: ClassroomRow) => gradePerms.create || isOnStaff(r)

  const data = useClassroomsData(schoolId, search.year)
  const { rows, year, term, today, todayKind, calendarSystem } = data
  const yearName = useYearLabel()(year)
  const yearFile = useYearFileLabel()(year)

  const view = search.view === 'list' ? 'list' : 'class'
  const group: ClassroomGroup = search.group ?? 'teacher'
  const [query, setQuery] = useState('')
  const [teacherId, setTeacherId] = useState<string | null>(null)
  const [courseId, setCourseId] = useState<string | null>(null)
  const [status, setStatus] = useState<StatusFilter>('active')
  const [sort, setSort] = useState<ClassroomSort>('grade')
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const setSearch = useCallback(
    (patch: Partial<ClassroomsSearch>) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true }),
    [navigate],
  )

  const filter = useMemo<ClassroomFilter>(
    () => ({ query, teacherId, courseId, status, grade: search.grade ?? null, focus: search.focus ?? null }),
    [query, teacherId, courseId, status, search.grade, search.focus],
  )
  const shown = useMemo(() => sortClassrooms(filterClassrooms(rows, filter), sort), [rows, filter, sort])
  const anyGrade = useMemo(() => filterClassrooms(rows, filter, 'grade'), [rows, filter])
  const chips = useMemo(() => gradeChips(anyGrade), [anyGrade])
  const inStatus = useMemo(() => filterClassrooms(rows, { status }), [rows, status])
  const gradeName = useCallback((g: string) => gradesLabel([g], t), [t])
  const groups = useMemo(() => groupClassrooms(shown, group, t('school.classrooms.noCourse'), gradeName), [shown, group, t, gradeName])

  const todayTotals = todaySummary(rows)
  const marks = marksTotals(rows)
  const seats = seatsSummary(rows)
  const termName = term?.name ?? t('school.classrooms.thisTerm')
  const dueLabel = term?.gradesDueDate ? longDate(term.gradesDueDate, calendarSystem) : null
  const todayLong = longDate(today, calendarSystem)
  const todayHeading = formatSchoolDate(today, 'weekday', { calendar: calendarSystem, secondary: true })

  const filterOn = !!(query || teacherId || courseId || search.grade || search.focus || status !== 'active')
  const showAll = () => {
    setQuery('')
    setTeacherId(null)
    setCourseId(null)
    setStatus('active')
    setSearch({ grade: undefined, focus: undefined })
  }

  const teacherCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of inStatus) for (const id of new Set([r.teacherId, ...r.coTeacherIds])) counts.set(id, (counts.get(id) ?? 0) + 1)
    return counts
  }, [inStatus])

  const csvLabels = {
    headers: [
      t('school.classrooms.csv.classroom'),
      t('school.classrooms.csv.course'),
      t('school.classrooms.csv.code'),
      t('school.classrooms.csv.grades'),
      t('school.classrooms.csv.teacher'),
      t('school.classrooms.csv.students'),
      t('school.classrooms.csv.seatLimit'),
      t('school.classrooms.csv.status'),
      t('school.classrooms.csv.today'),
      termName,
    ],
    gradeName: (g: readonly string[]) => gradesLabel(g, t),
    status: (r: ClassroomRow) => (r.isActive ? t('school.classrooms.active') : t('school.classrooms.closed')),
    today: (r: ClassroomRow) => todayText(r.today, t),
    marks: (r: ClassroomRow) => marksText(r, t).text,
  }
  const exportRows = (list: readonly ClassroomRow[]) => downloadCsv(classroomsToCsv(list, csvLabels), `classrooms-${yearFile || 'export'}.csv`)

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const selectedRows = rows.filter((r) => selected.has(r.id))
  const openRow = search.sel ? rows.find((r) => r.id === search.sel) ?? null : null
  const closeQuickLook = () => {
    const id = search.sel
    setSearch({ sel: undefined })
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-classroom-open="${id}"]`)?.focus())
  }

  const rosterPdf = useDownloadRosterPdf()
  const [printing, setPrinting] = useState(false)
  const printRosters = async () => {
    const printedOn = schoolToday(getSchoolContext().resolvedSettings?.timezone)
    const fileDay = calendarSystem === 'bikram_sambat' ? formatSchoolDate(printedOn, 'numeric', { calendar: calendarSystem }) : printedOn
    setPrinting(true)
    let failed = 0
    for (const r of selectedRows) {
      try {
        await rosterPdf.mutateAsync({
          sectionId: r.id,
          schoolId,
          fileName: rosterFileName(r.title, fileDay),
          query: { include: ['studentId', 'grade'], order: 'name', printedOn },
        })
      } catch {
        failed += 1
      }
    }
    setPrinting(false)
    if (failed > 0) toast.error(t('school.classrooms.rosterPdfsFailed', { count: failed, total: selectedRows.length }))
  }

  return (
    <div className="flex flex-col gap-4">
      <PulseBand
        label={t('school.classrooms.heroLabel')}
        head={
          <>
            {year && <YearChip years={data.years} value={year.yearId} onChange={(id) => { setSelected(new Set()); setSearch({ year: id, sel: undefined }) }} />}
            {term && <span>{dueLabel ? t('school.classrooms.termDue', { term: term.name, date: dueLabel }) : term.name}</span>}
            <span className="flex-1" />
            <span>{todayHeading}</span>
          </>
        }
      >
        {todayKind === 'school' ? (
          <PulseSection
            tone="blue"
            label={t('school.classrooms.hero.attendance')}
            value={t('school.classrooms.hero.ofExpected', { taken: todayTotals.taken, expected: todayTotals.expected })}
            unit={t('school.classrooms.hero.attendanceUnit')}
            caption={[
              t('school.classrooms.hero.notTaken', { count: todayTotals.notTaken }),
              t('school.classrooms.hero.inProgress', { count: todayTotals.inProgress }),
              ...(todayTotals.off > 0 ? [t('school.classrooms.hero.off', { count: todayTotals.off })] : []),
            ].join(' · ')}
            action={<button type="button" className={GO} onClick={() => navigate({ search: { tab: 'attendance' } as never })}>{t('school.classrooms.hero.openAttendance')}</button>}
          >
            <StackBar
              label={t('school.classrooms.hero.attendanceBar', { taken: todayTotals.taken, part: todayTotals.inProgress, none: todayTotals.notTaken })}
              parts={[
                { value: todayTotals.taken, tone: 'done' },
                { value: todayTotals.inProgress, tone: 'part' },
                { value: todayTotals.notTaken, tone: 'rest' },
              ]}
            />
          </PulseSection>
        ) : todayKind === 'no_school' ? (
          <PulseSection tone="blue" label={t('school.classrooms.hero.attendance')} value={t('school.classrooms.hero.noSchool')} caption={t('school.classrooms.hero.noSchoolCaption')} />
        ) : (
          <PulseSection
            tone="blue"
            label={t('school.classrooms.hero.classrooms')}
            value={String(inStatus.length)}
            unit={t('school.classrooms.hero.classroomsUnit', { year: yearName })}
            caption={t('school.classrooms.hero.yearClosed')}
          />
        )}
        <PulseSection
          tone="violet"
          label={t('school.classrooms.hero.marks', { term: termName })}
          value={marks.loading ? '…' : t('school.classrooms.hero.ofClassrooms', { n: marks.withMarks, total: marks.classrooms })}
          unit={t('school.classrooms.hero.marksUnit')}
          caption={
            term?.gradesDueDate && todayKind !== 'past_year' && dueLabel
              ? daysBetween(today, term.gradesDueDate) >= 0
                ? t('school.classrooms.hero.dueIn', { date: dueLabel, count: daysBetween(today, term.gradesDueDate) })
                : t('school.classrooms.hero.duePassed', { date: dueLabel })
              : undefined
          }
          action={<button type="button" className={GO} onClick={() => navigate({ search: { tab: 'gradebook' } as never })}>{t('school.classrooms.hero.openGradebook')}</button>}
        >
          <StackBar
            label={t('school.classrooms.hero.marksBar', { marking: marks.withMarks, none: marks.classrooms - marks.withMarks })}
            parts={[
              { value: marks.withMarks, tone: 'part' },
              { value: marks.classrooms - marks.withMarks, tone: 'rest' },
            ]}
          />
        </PulseSection>
        <PulseSection
          tone="orange"
          label={t('school.classrooms.hero.seats')}
          value={seats.pct === null ? '—' : `${seats.pct}%`}
          unit={seats.seats > 0 ? t('school.classrooms.hero.seatsUnit', { count: seats.seats }) : t('school.classrooms.hero.noLimits')}
          caption={seats.full + seats.low > 0 ? t('school.classrooms.hero.pickFlag') : t('school.classrooms.hero.noFlags')}
        >
          {seats.full + seats.low > 0 && (
            <div role="group" aria-label={t('school.classrooms.hero.seatFlags')} className="flex flex-wrap gap-2">
              {seats.full > 0 && (
                <Flag tone="orange" count={seats.full} label={t('school.classrooms.hero.full')} pressed={search.focus === 'full'} onClick={() => setSearch({ focus: search.focus === 'full' ? undefined : 'full' })} />
              )}
              {seats.low > 0 && (
                <Flag tone="gold" count={seats.low} label={t('school.classrooms.hero.low')} pressed={search.focus === 'low'} onClick={() => setSearch({ focus: search.focus === 'low' ? undefined : 'low' })} />
              )}
            </div>
          )}
        </PulseSection>
      </PulseBand>

      <div className="flex flex-wrap items-center gap-2.5">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('school.classrooms.searchPlaceholder')}
          aria-label={t('school.classrooms.searchLabel')}
          prefix={<Search className="h-4 w-4" aria-hidden="true" />}
          className="w-72"
        />
        <Select
          value={teacherId ?? ''}
          onChange={(v) => setTeacherId(v || null)}
          clearable
          placeholder={t('school.classrooms.allTeachers')}
          aria-label={t('school.classrooms.teacher')}
          options={data.teachers.filter((x) => teacherCounts.has(x.staffId)).map((x) => ({ value: x.staffId, label: `${x.name} · ${teacherCounts.get(x.staffId)}` }))}
          className="w-48"
        />
        <Select
          value={courseId ?? ''}
          onChange={(v) => setCourseId(v || null)}
          clearable
          placeholder={t('school.classrooms.allCourses')}
          aria-label={t('school.classrooms.course')}
          options={data.courses.map((c) => ({ value: c.courseId, label: c.name }))}
          className="w-48"
        />
        <Select
          value={status}
          onChange={(v) => v && setStatus(v as StatusFilter)}
          aria-label={t('school.classrooms.status')}
          options={STATUSES.map((value) => ({ value, label: t(`school.classrooms.statusOption.${value}`) }))}
          className="w-32"
        />
        <span className="flex-1" />
        {view === 'class' ? (
          <Select
            value={sort}
            onChange={(v) => v && setSort(v as ClassroomSort)}
            aria-label={t('school.classrooms.sortLabel')}
            options={SORTS.map((value) => ({ value, label: t(`school.classrooms.sort.${value}`) }))}
            className="w-52"
          />
        ) : (
          <Select
            value={group}
            onChange={(v) => v && setSearch({ group: v === 'teacher' ? undefined : (v as ClassroomsSearch['group']) })}
            aria-label={t('school.classrooms.groupLabel')}
            options={GROUPS.map((value) => ({ value, label: t(`school.classrooms.group.${value}`) }))}
            className="w-48"
          />
        )}
        <Button variant="outline" onClick={() => exportRows(shown)} disabled={shown.length === 0}>
          <Download className="h-4 w-4" aria-hidden="true" />
          {t('school.classrooms.export')}
        </Button>
        <div role="group" aria-label={t('school.classrooms.viewLabel')} className="inline-flex gap-0.5 rounded-xl bg-[rgb(var(--background-tertiary))] p-1">
          <button type="button" aria-pressed={view === 'class'} onClick={() => setSearch({ view: undefined, sel: undefined })} className={seg(view === 'class')}>
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            {t('school.classrooms.classView')}
          </button>
          <button type="button" aria-pressed={view === 'list'} onClick={() => setSearch({ view: 'list' })} className={seg(view === 'list')}>
            <List className="h-3.5 w-3.5" aria-hidden="true" />
            {t('school.classrooms.listView')}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {chips.length > 1 && (
          <div role="group" aria-label={t('school.classrooms.gradeFilter')} className="flex flex-wrap gap-1.5">
            <button type="button" aria-pressed={!search.grade} onClick={() => setSearch({ grade: undefined })} className={chip(!search.grade)}>
              {t('school.classrooms.allGrades')} <b className="font-semibold tabular-nums">{anyGrade.length}</b>
            </button>
            {chips.map((c) => (
              <button key={c.grade} type="button" aria-pressed={search.grade === c.grade} onClick={() => setSearch({ grade: search.grade === c.grade ? undefined : c.grade })} className={chip(search.grade === c.grade)}>
                {gradeName(c.grade)} <b className="font-semibold tabular-nums">{c.count}</b>
              </button>
            ))}
          </div>
        )}
        <span className="flex-1" />
        <span className="text-sm text-[rgb(var(--text-secondary))]" aria-live="polite">
          {filterOn ? t('school.classrooms.showingSome', { shown: shown.length, total: inStatus.length }) : t('school.classrooms.showingAll', { count: shown.length })}
        </span>
        {filterOn && (
          <Button variant="ghost" size="sm" onClick={showAll}>
            {t('school.classrooms.showAll')}
          </Button>
        )}
      </div>

      {view === 'class' && rows.length > 0 && <ColourKey t={t} termName={termName} />}

      {view === 'list' && selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl bg-[rgb(var(--crayon-violet-soft))] px-4 py-2.5 font-semibold text-[rgb(var(--crayon-violet-ink))]">
          <span>{t('school.classrooms.selectedCount', { count: selected.size })}</span>
          <span className="flex-1" />
          <Button variant="outline" size="sm" onClick={printRosters} isLoading={printing} disabled={printing}>
            {t('school.classrooms.rosterPdfs')}
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportRows(selectedRows)}>
            {t('school.classrooms.exportThese')}
          </Button>
          <Button variant="outline" size="sm" onClick={() => backendPending(t('school.classrooms.messageTeachers'), ['POST /messages · classroom teachers, guardians of absent students'], { everyClick: true })}>
            {t('school.classrooms.messageTeachers')}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
            {t('school.classrooms.clear')}
          </Button>
        </div>
      )}

      {year && <GradeMismatches schoolId={schoolId} yearId={year.yearId} t={t} />}

      {data.isLoading ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" aria-busy="true">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-60 animate-pulse rounded-2xl bg-[rgb(var(--background-tertiary))]" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.5)] px-6 py-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]" aria-hidden="true">
            <School className="h-6 w-6" />
          </span>
          <p className="font-semibold text-[rgb(var(--text-primary))]">{t('school.classrooms.emptyTitle', { year: yearName })}</p>
          <p className="max-w-md text-sm text-[rgb(var(--text-secondary))]">{t('school.classrooms.emptyBody')}</p>
          {schedPerms.create && (
            <Button onClick={() => navigate({ to: '/classrooms/create' })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('school.classrooms.newClassroom')}
            </Button>
          )}
        </div>
      ) : shown.length === 0 ? (
        <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('school.classrooms.noMatch')}</p>
      ) : view === 'class' ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {shown.map((r) => (
            <ClassroomTile key={r.id} row={r} t={t} termName={termName} termId={term?.termId ?? null} canTake={canTake} canRecord={canRecordIn(r)} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
          <div className="min-w-0 flex-1">
            <ClassroomsList
              groups={groups}
              shown={shown}
              selected={selected}
              openId={openRow?.id ?? null}
              termName={termName}
              t={t}
              onToggle={toggle}
              onToggleAll={() => setSelected(shown.every((r) => selected.has(r.id)) ? new Set() : new Set(shown.map((r) => r.id)))}
              onOpen={(id) => setSearch({ sel: search.sel === id ? undefined : id })}
              compact={!!openRow}
            />
          </div>
          {openRow && (
            <div className="order-first xl:sticky xl:top-4 xl:order-none xl:w-96 xl:flex-none">
              <QuickLook
                key={openRow.id}
                row={openRow}
                t={t}
                staffName={data.staffName}
                termName={termName}
                termId={term?.termId ?? null}
                dueLabel={dueLabel}
                todayLabel={todayLong}
                passMark={data.passMark}
                canTake={canTake}
                canRecord={canRecordIn(openRow)}
                canEdit={schedPerms.edit}
                onClose={closeQuickLook}
              />
            </div>
          )}
        </div>
      )}

      {rows.length > 0 && <Notes rows={shown} todayKind={todayKind} t={t} />}
    </div>
  )
}

const MISMATCH_SHOWN = 5

/** Students sitting in classrooms whose course doesn't take their grade, from the server's school-wide report. */
function GradeMismatches({ schoolId, yearId, t }: { schoolId: string; yearId: string; t: (k: string, v?: Record<string, unknown>) => string }) {
  const navigate = useNavigate()
  const report = useSectionGradeMismatches(schoolId, yearId).data
  if (!report || report.mismatchCount === 0) return null
  const classrooms = report.sections.filter((s) => s.students.length > 0)
  return (
    <InlineAlert variant="warning" title={t('school.classrooms.mismatch.title', { count: report.mismatchCount })}>
      <p>{t('school.classrooms.mismatch.body')}</p>
      <ul aria-label={t('school.classrooms.mismatch.list')} className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {classrooms.slice(0, MISMATCH_SHOWN).map((s) => (
          <li key={s.sectionId}>
            <button
              type="button"
              className={GO}
              onClick={() =>
                navigate({
                  to: '/classrooms/$sectionId',
                  params: { sectionId: s.sectionId },
                  search: { tab: 'people', focus: 'grade', roster: 'list' } as never,
                })
              }
            >
              {t('school.classrooms.mismatch.classroom', { name: s.sectionName, count: s.students.length })}
            </button>
          </li>
        ))}
        {classrooms.length > MISMATCH_SHOWN && <li>{t('school.classrooms.mismatch.more', { count: classrooms.length - MISMATCH_SHOWN })}</li>}
      </ul>
    </InlineAlert>
  )
}

const LEGEND_TODAY: { key: string; cls: string }[] = [
  { key: 'taken', cls: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]' },
  { key: 'inProgressKey', cls: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]' },
  { key: 'notTaken', cls: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]' },
  { key: 'off', cls: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]' },
]

const LEGEND_SEATS: { key: string; cls: string }[] = [
  { key: 'filling', cls: 'bg-[rgb(var(--crayon-violet))]' },
  { key: 'full', cls: 'bg-[rgb(var(--crayon-orange))]' },
  { key: 'low', cls: 'bg-[rgb(var(--crayon-gold))]' },
]

function ColourKey({ t, termName }: { t: (k: string, v?: Record<string, unknown>) => string; termName: string }) {
  return (
    <div role="group" aria-label={t('school.key.label')} className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[rgb(var(--text-secondary))]">
      <span className="flex flex-wrap items-center gap-1.5">
        <span className="font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('school.key.today')}</span>
        {LEGEND_TODAY.map((x) => (
          <span key={x.key} className={cn('inline-flex h-6 items-center rounded-md px-2 font-semibold', x.cls)}>{t(`school.key.${x.key}`)}</span>
        ))}
      </span>
      <span className="flex flex-wrap items-center gap-2.5">
        <span className="font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('school.key.seats')}</span>
        {LEGEND_SEATS.map((x) => (
          <span key={x.key} className="inline-flex items-center gap-1.5">
            <i className={cn('block h-1.5 w-4 rounded-full', x.cls)} aria-hidden="true" />
            {t(`school.key.${x.key}`)}
          </span>
        ))}
      </span>
      <span className="flex flex-wrap items-center gap-2.5">
        <span className="font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{termName}</span>
        <span className="font-semibold text-[rgb(var(--text-primary))]">{t('school.key.average')}</span>
        <span className="font-semibold text-[rgb(var(--state-warning-fg))]">{t('school.key.blanks')}</span>
        <span className="font-medium text-[rgb(var(--text-tertiary))]">{t('school.key.noMarks')}</span>
      </span>
    </div>
  )
}

const NOTE_TONE = {
  blue: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  violet: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
  teal: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
} as const

function Notes({ rows, todayKind, t }: { rows: ClassroomRow[]; todayKind: string; t: (k: string, v?: Record<string, unknown>) => string }) {
  const notes: { key: string; tone: keyof typeof NOTE_TONE; text: string }[] = []
  if (todayKind === 'school' && rows.some((r) => r.isActive && !r.hasMeetings)) notes.push({ key: 'meetings', tone: 'blue', text: t('school.classrooms.notes.meetings') })
  const pre = [...new Set(rows.filter((r) => r.prePrimary).flatMap((r) => r.grades))]
  if (pre.length > 0) notes.push({ key: 'pre', tone: 'violet', text: t('school.classrooms.notes.prePrimary', { grades: pre.join(', '), count: pre.length }) })
  if (rows.some((r) => r.grades.length > 1)) notes.push({ key: 'multi', tone: 'teal', text: t('school.classrooms.notes.multiGrade') })
  if (notes.length === 0) return null
  return (
    <ul aria-label={t('school.classrooms.notes.label')} className="flex flex-col gap-2">
      {notes.map((n) => (
        <li key={n.key} className={cn('rounded-xl px-4 py-2.5 text-sm', NOTE_TONE[n.tone])}>{n.text}</li>
      ))}
    </ul>
  )
}
