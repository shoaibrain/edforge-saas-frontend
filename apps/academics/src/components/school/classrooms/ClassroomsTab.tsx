/**
 * The Classrooms tab (/classrooms) on the list board (S8-06, P-4
 * "Classrooms"): the band (attendance today as the school's sentence, the
 * term's marks, seats), the pill toolbar (search, Teacher, Status, Sort, By
 * classroom / List, Export), the today presets with the showing line, the
 * key, then the table with Quick look in the page.
 *
 * The list is the kit's: the fields come from `classroomsListSpec`, the state
 * is the URL (`q`, `teacher`, `state`, `today`, `grade`, `focus`, `sort`,
 * `sel`, `page`, `size`; `classrooms-search.ts`), 25 rows a page (25 / 50 /
 * 100), a row is a link to its quick look, the checkbox selects without
 * opening it and the dark selection bar carries the bulk actions. `?view=cards`
 * shows a card per classroom instead of the table.
 *
 * Replaces the Attention Corner and the KPI band, which counted only the
 * first 50 classrooms and used the device's date.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useAcadFlag, usePermission, useResourcePermissions } from '@edforge/abac'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { Bell, ChevronRight, Download, FileText, MessageSquare } from 'lucide-react'
import { useAttendanceReminders } from '../../../hooks/useAttendanceReminders'
import { ClassesFirstRun } from './ClassesFirstRun'
import {
  Button,
  Checkbox,
  ChipsShowing,
  ErrorState,
  FilterChips,
  Figure,
  Flag,
  InlineAlert,
  ListKey,
  ListKeyTerm,
  ListState,
  Pager,
  ListToolbar,
  PillSelect,
  PulseBand,
  PulseSection,
  QuickLookFrame,
  ROW_LINK_CONTROL,
  ROW_LINK_ROW,
  RowLink,
  SelectionContextBar,
  StackBar,
  TABLET_HIDDEN,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  cn,
  listStateOf,
  useListSelection,
  useListUrlState,
  useQuickLook,
  visibleFields,
  type FilterChip,
  type ListSearch,
} from '@edforge/ui'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { backendPending } from '../../../lib/backend-pending'
import { formatSchoolDate, schoolToday } from '@edforge/date-utils'
import { useDownloadRosterPdf } from '../../../hooks/useSections'
import { ENDED_EMPLOYMENT, flattenStaffData, useSchoolStaff } from '../../../hooks/useStaff'
import { useSectionGradeMismatches } from '../../../hooks/useSectionRules'
import { useClassroomStaffWrite } from '../../../hooks/useClassroomStaffWrite'
import { useDebounce } from '../../../hooks/useDebounce'
import { useYearFileLabel, useYearLabel } from '../../../hooks/useYearLabel'
import { rosterFileName } from '../../../lib/roster'
import { longDate } from '../../../lib/school-date'
import { todayLabel as todayText } from '../../../lib/school/attendance'
import {
  classroomsToCsv,
  downloadCsv,
  filterClassrooms,
  gradesLabel,
  marksText,
  marksTotals,
  matchesTodayPreset,
  seatsSummary,
  sortClassrooms,
  studentsMarkedToday,
  todaySummary,
  type ClassroomFilter,
  type ClassroomRow,
  type ClassroomSort,
  type StatusFilter,
  type TodayPreset,
} from '../../../lib/school/classrooms'
import { YearChip } from '../YearChip'
import { ClassroomTile } from './ClassroomTile'
import { QuickLook } from './QuickLook'
import { useClassroomsData } from './useClassroomsData'
import { CLASSROOMS_FILTER_IDS, CLASSROOMS_SORT_KEYS, classroomsListSpec, tableFields } from './classroomsListSpec'

export interface ClassroomsSearch {
  view?: 'list' | 'cards'
  sel?: string
  year?: string
}

type FilterId = (typeof CLASSROOMS_FILTER_IDS)[number]

const STATUSES: StatusFilter[] = ['active', 'closed', 'all']
const TODAY_PRESETS: TodayPreset[] = ['not_marked', 'marked']
const DEFAULT_SORT = { key: 'grade', dir: 'asc' } as const

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 86_400_000)
}

function seg(on: boolean): string {
  return cn(
    'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm',
    on ? 'bg-[rgb(var(--background-secondary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'font-medium text-[rgb(var(--text-secondary))]',
  )
}

const GO = 'text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] rounded'

export function ClassroomsTab() {
  const { t, formatNumber } = useAcademicsI18n()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const raw = useSearch({ strict: false }) as Record<string, unknown>
  const search = raw as ClassroomsSearch
  const schedPerms = useResourcePermissions('scheduling')
  const gradePerms = useResourcePermissions('grades')
  const canTake = usePermission('create', 'attendance')
  const isOnStaff = useClassroomStaffWrite()
  const canRecordIn = (r: ClassroomRow) => gradePerms.create || isOnStaff(r)

  const data = useClassroomsData(schoolId, search.year, undefined, undefined, { summary: true })
  const { year, term, today, todayKind, calendarSystem } = data
  const staffQuery = useSchoolStaff(schoolId, !!schoolId)
  const endedStaffIds = useMemo(
    () => new Set(flattenStaffData(staffQuery.data).filter((s) => s.employmentStatus && ENDED_EMPLOYMENT.has(s.employmentStatus)).map((s) => s.staffId)),
    [staffQuery.data],
  )
  const rows = useMemo(
    () => (endedStaffIds.size === 0 ? data.rows : data.rows.map((r) => (r.teacherId && endedStaffIds.has(r.teacherId) ? { ...r, teacherLeft: true } : r))),
    [data.rows, endedStaffIds],
  )
  const yearName = useYearLabel()(year)
  const yearFile = useYearFileLabel()(year)
  const view = search.view === 'cards' ? 'cards' : 'list'

  const writeUrl = useCallback(
    (next: ListSearch) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true }),
    [navigate],
  )
  const setSearch = useCallback(
    (patch: Partial<ClassroomsSearch>) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true }),
    [navigate],
  )
  const list = useListUrlState(raw, writeUrl, { filterIds: CLASSROOMS_FILTER_IDS, singleIds: CLASSROOMS_FILTER_IDS, sortKeys: CLASSROOMS_SORT_KEYS, defaultSort: DEFAULT_SORT })
  const { query: lq } = list
  const filterOf = (id: FilterId) => {
    const v = lq.filters[id]
    return typeof v === 'string' ? v : undefined
  }
  const setFilter = (id: FilterId, value: string | undefined) => {
    const { [id]: _drop, ...rest } = lq.filters
    list.set({ filters: value ? { ...rest, [id]: value } : rest })
  }
  const teacherId = filterOf('teacher') ?? null
  const status = (STATUSES.includes(filterOf('state') as StatusFilter) ? filterOf('state') : 'active') as StatusFilter
  const preset = (TODAY_PRESETS as readonly string[]).includes(filterOf('today') ?? '') && todayKind === 'school' ? (filterOf('today') as TodayPreset) : null
  const grade = filterOf('grade') ?? null
  const focus = (['full', 'low'] as const).find((f) => f === filterOf('focus')) ?? null
  const sort = (lq.sort?.key ?? 'grade') as ClassroomSort

  // The box follows ?q= when the URL changes (back, a link); typing writes ?q= once it settles.
  const [query, setQuery] = useState(lq.q ?? '')
  const settledQuery = useDebounce(query.trim(), 300)
  const writtenQuery = useRef(lq.q)
  useEffect(() => {
    if (lq.q === writtenQuery.current) return
    writtenQuery.current = lq.q
    setQuery(lq.q ?? '')
  }, [lq.q])
  useEffect(() => {
    const q = settledQuery || undefined
    if (q === writtenQuery.current) return
    writtenQuery.current = q
    list.set({ q })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settledQuery])

  const filter = useMemo<ClassroomFilter>(() => ({ query, teacherId, status, grade, focus }), [query, teacherId, status, grade, focus])
  // Everything but today's preset: the presets count from here.
  const base = useMemo(() => filterClassrooms(rows, filter), [rows, filter])
  const shown = useMemo(() => {
    const sorted = sortClassrooms(
      base.filter((r) => matchesTodayPreset(r, preset)),
      sort,
    )
    return lq.sort?.dir === 'desc' ? sorted.reverse() : sorted
  }, [base, preset, sort, lq.sort?.dir])
  const inStatus = useMemo(() => filterClassrooms(rows, { status }), [rows, status])
  const presetCount = (p: TodayPreset) => base.filter((r) => matchesTodayPreset(r, p)).length

  const todayTotals = todaySummary(rows)
  const students = studentsMarkedToday(rows)
  const marks = marksTotals(rows)
  const seats = seatsSummary(rows)
  const termName = term?.name ?? t('school.classrooms.thisTerm')
  const dueLabel = term?.gradesDueDate ? longDate(term.gradesDueDate, calendarSystem) : null
  const todayLong = longDate(today, calendarSystem)

  const filterOn = !!(query || teacherId || grade || focus || preset || status !== 'active')
  const showAll = () => {
    setQuery('')
    writtenQuery.current = undefined
    list.clear()
  }
  const clearSearch = () => {
    setQuery('')
    writtenQuery.current = undefined
    list.set({ q: undefined })
  }

  const teacherCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of inStatus) for (const id of new Set([r.teacherId, ...r.coTeacherIds])) if (id) counts.set(id, (counts.get(id) ?? 0) + 1)
    return counts
  }, [inStatus])
  const teacherName = teacherId ? data.teachers.find((x) => x.staffId === teacherId)?.name ?? data.staffName(teacherId) : null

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
  const exportRows = (rowsOut: readonly ClassroomRow[]) => downloadCsv(classroomsToCsv(rowsOut, csvLabels), `classrooms-${yearFile || 'export'}.csv`)

  // 25 rows a page, paged on the device: the year's classrooms are one read.
  const size = lq.size
  const pages = Math.max(1, Math.ceil(shown.length / size))
  const page = Math.min(lq.page, pages)
  const pageRows = useMemo(() => shown.slice((page - 1) * size, page * size), [shown, page, size])
  // A classroom opened from a link or Back is on the page that shows its row.
  useEffect(() => {
    if (!lq.sel || data.isLoading) return
    const at = shown.findIndex((r) => r.id === lq.sel)
    const on = at < 0 ? null : Math.floor(at / size) + 1
    if (on !== null && on !== lq.page) list.set({ page: on })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lq.sel, data.isLoading])

  const listKey = JSON.stringify([lq.q, teacherId, status, preset, grade, focus, year?.yearId])
  const selection = useListSelection({
    pageIds: useMemo(() => pageRows.map((r) => r.id), [pageRows]),
    allIds: useMemo(() => shown.map((r) => r.id), [shown]),
    resetKey: listKey,
  })
  const selectedRows = rows.filter((r) => selection.isSelected(r.id))

  const ql = useQuickLook({ sel: lq.sel, onSelect: list.select, recordHref: (id) => `/classrooms/${id}`, onPush: (href) => void navigate({ to: href as never }) })
  const openRow = view === 'list' && lq.sel ? rows.find((r) => r.id === lq.sel) ?? null : null
  const compact = !!openRow

  const spec = useMemo(
    () =>
      classroomsListSpec({
        t,
        formatNumber,
        rowHref: (r) => `/classrooms/${r.id}`,
        addHref: schedPerms.create ? '/classrooms/create' : undefined,
        emptyTitle: t('school.classrooms.emptyTitle', { year: yearName }),
      }),
    [t, formatNumber, schedPerms.create, yearName],
  )
  const columns = visibleFields(tableFields(spec), { layout: 'desktop', quickLook: compact })
  const subField = spec.fields.find((f) => f.id === 'sub')!

  const remindOn = useAcadFlag('acadStaffReminders')
  const reminders = useAttendanceReminders(schoolId)
  const unmarkedIds = selectedRows.filter((r) => r.isActive && r.today.state === 'not_taken').map((r) => r.id)
  const remind = () => {
    reminders.mutate(
      { sectionIds: unmarkedIds, date: data.day, text: { subject: t('school.classrooms.remind.subject'), body: t('school.classrooms.remind.body') } },
      {
        onSuccess: (r) => {
          if (r.sent > 0) toast.success(t('school.classrooms.remind.sent', { count: r.sent }))
          if (r.limited > 0) toast.info(t('school.classrooms.remind.limited', { count: r.limited }))
          if (r.forbidden) toast.error(t('school.classrooms.remind.leaderOnly'))
          if (r.failed > 0) toast.error(t('school.classrooms.remind.failed', { count: r.failed }))
        },
      },
    )
  }
  const rosterPdf = useDownloadRosterPdf()
  const printRosters = async () => {
    const printedOn = schoolToday(getSchoolContext().resolvedSettings?.timezone)
    const fileDay = calendarSystem === 'bikram_sambat' ? formatSchoolDate(printedOn, 'numeric', { calendar: calendarSystem }) : printedOn
    const targets = selectedRows
    let failed = 0
    for (const r of targets) {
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
    if (failed > 0) toast.error(t('school.classrooms.rosterPdfsFailed', { count: failed, total: targets.length }))
  }

  const cause = [
    preset ? t(`school.classrooms.cause.${preset}`) : '',
    focus ? t(`school.classrooms.hero.${focus}`) : '',
    grade ? gradesLabel([grade], t) : '',
    teacherName ?? '',
    status !== 'active' ? t(`school.classrooms.statusOption.${status}`) : '',
  ]
    .filter(Boolean)
    .join(' · ')
  const state = listStateOf({ loading: data.isLoading, error: data.isError, count: shown.length, filtered: rows.length > 0 })
  const stillToMark = todayTotals.notTaken + todayTotals.inProgress

  // The list could not load, or the year has no classes: the state alone, never the figures and filters of a list that isn't there.
  if (state === 'error') return <ErrorState title={t('school.classrooms.firstRun.error')} onRetry={data.retry} />
  if (state === 'empty') {
    return (
      <div className="flex flex-col gap-4">
        {year && !year.isCurrent && (
          <div>
            <YearChip years={data.years} value={year.yearId} onChange={(id) => setSearch({ year: id, sel: undefined })} />
          </div>
        )}
        <ClassesFirstRun />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <PulseBand
        label={t('school.classrooms.heroLabel')}
        head={
          <>
            {year && <YearChip years={data.years} value={year.yearId} onChange={(id) => { selection.clear(); setSearch({ year: id, sel: undefined }) }} />}
            {term && <span>{dueLabel ? t('school.classrooms.termDue', { term: term.name, date: dueLabel }) : term.name}</span>}
          </>
        }
      >
        {todayKind === 'school' ? (
          <PulseSection
            tone="blue"
            label={t('school.classrooms.hero.attendance')}
            // Figure parity compares the classrooms taken of those expected today (S3-21).
            value={<Figure name="classroomsTaken" value={`${todayTotals.taken}/${todayTotals.expected}`}>{formatNumber(todayTotals.taken)}</Figure>}
            unit={t('school.classrooms.hero.takenOf', { expected: formatNumber(todayTotals.expected), marked: formatNumber(students.marked), enrolled: formatNumber(students.enrolled) })}
            caption={[
              t('school.classrooms.hero.stillToMark', { count: stillToMark, value: formatNumber(stillToMark) }),
              ...(todayTotals.off > 0 ? [t('school.classrooms.hero.off', { count: todayTotals.off })] : []),
            ].join(' · ')}
            action={
              <button type="button" className={GO} onClick={() => navigate({ to: '/', search: {} as never })}>
                {t('school.classrooms.hero.openAttendance')} →
              </button>
            }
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
          value={marks.loading ? '…' : formatNumber(marks.withMarks)}
          unit={marks.loading ? undefined : t('school.classrooms.hero.marksOf', { total: formatNumber(marks.classrooms) })}
          caption={
            term?.gradesDueDate && todayKind !== 'past_year' && dueLabel
              ? daysBetween(today, term.gradesDueDate) >= 0
                ? t('school.classrooms.hero.dueIn', { date: dueLabel, count: daysBetween(today, term.gradesDueDate) })
                : t('school.classrooms.hero.duePassed', { date: dueLabel })
              : undefined
          }
          action={
            <button type="button" className={GO} onClick={() => navigate({ search: { tab: 'gradebook' } as never })}>
              {t('school.classrooms.hero.openGradebook')} →
            </button>
          }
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
          caption={seats.full + seats.low > 0 ? undefined : t('school.classrooms.hero.noFlags')}
        >
          {seats.full + seats.low > 0 && (
            <div role="group" aria-label={t('school.classrooms.hero.seatFlags')} className="flex flex-wrap gap-2">
              {seats.full > 0 && (
                <Flag tone="orange" count={seats.full} label={t('school.classrooms.hero.full')} pressed={focus === 'full'} onClick={() => setFilter('focus', focus === 'full' ? undefined : 'full')} />
              )}
              {seats.low > 0 && (
                <Flag tone="gold" count={seats.low} label={t('school.classrooms.hero.low')} pressed={focus === 'low'} onClick={() => setFilter('focus', focus === 'low' ? undefined : 'low')} />
              )}
            </div>
          )}
        </PulseSection>
      </PulseBand>

      <ListToolbar
        layout="desktop"
        listName={t('school.tabs.classrooms')}
        placeholder={t('school.classrooms.searchPlaceholder')}
        searchLabel={t('school.classrooms.searchLabel')}
        maxLength={100}
        search={query}
        onSearch={setQuery}
        debounceMs={0}
        minChars={1}
        chips={[]}
        onRemoveChip={() => undefined}
        controls={
          <>
            <PillSelect
              label={t('school.classrooms.teacher')}
              value={teacherId ?? ''}
              active={!!teacherId}
              onChange={(v) => setFilter('teacher', v || undefined)}
              options={[
                { value: '', label: t('school.classrooms.anyTeacher') },
                ...data.teachers.filter((x) => teacherCounts.has(x.staffId)).map((x) => ({ value: x.staffId, label: x.name, count: formatNumber(teacherCounts.get(x.staffId) ?? 0) })),
              ]}
            />
            <PillSelect
              label={t('school.classrooms.status')}
              value={status}
              active={status !== 'active'}
              onChange={(v) => setFilter('state', v === 'active' ? undefined : v)}
              options={STATUSES.map((value) => ({ value, label: t(`school.classrooms.statusOption.${value}`) }))}
            />
          </>
        }
        end={
          <>
            <PillSelect
              label={t('school.classrooms.sortPill')}
              value={sort}
              onChange={(v) => list.set({ sort: v === 'grade' ? undefined : { key: v, dir: 'asc' } })}
              options={CLASSROOMS_SORT_KEYS.map((value) => ({ value, label: t(`school.classrooms.sort.${value}`) }))}
            />
            <div role="group" aria-label={t('school.classrooms.viewLabel')} className="inline-flex gap-0.5 rounded-full bg-[rgb(var(--background-tertiary))] p-1">
              <button type="button" aria-pressed={view === 'cards'} onClick={() => setSearch({ view: 'cards', sel: undefined })} className={seg(view === 'cards')}>
                {t('school.classrooms.classView')}
              </button>
              <button type="button" aria-pressed={view === 'list'} onClick={() => setSearch({ view: undefined })} className={seg(view === 'list')}>
                {t('school.classrooms.listView')}
              </button>
            </div>
            <Button variant="outline" className="rounded-full" onClick={() => exportRows(shown)} disabled={shown.length === 0}>
              <Download className="h-4 w-4" aria-hidden="true" />
              {t('school.classrooms.export')}
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        {todayKind === 'school' && rows.length > 0 && (
          <FilterChips
            label={t('school.classrooms.todayFilter')}
            chips={[
              { id: '', label: t('school.classrooms.allGrades'), count: formatNumber(base.length), pressed: !preset },
              ...TODAY_PRESETS.map<FilterChip>((p) => ({ id: p, label: t(`school.classrooms.preset.${p}`), count: formatNumber(presetCount(p)), pressed: preset === p })),
            ]}
            onPick={(id) => setFilter('today', !id || preset === id ? undefined : id)}
          />
        )}
        <ChipsShowing>
          <span aria-live="polite" className="text-sm text-[rgb(var(--text-secondary))]">
            {filterOn ? t('school.classrooms.showingSome', { shown: shown.length, total: inStatus.length }) : t('school.classrooms.showingAll', { count: shown.length })}
          </span>
          {filterOn && (
            <button type="button" onClick={showAll} className={cn(GO, 'ml-2')}>
              {t('school.classrooms.showAll')}
            </button>
          )}
        </ChipsShowing>
      </div>

      {rows.length > 0 && (
        <ListKey
          items={[
            <>
              <ListKeyTerm>{t('school.key.today')}</ListKeyTerm>
              {LEGEND_TODAY.map((x) => (
                <span key={x.key} className={cn('inline-flex h-6 items-center rounded-md px-2 font-semibold', x.cls)}>
                  {t(`school.key.${x.key}`)}
                </span>
              ))}
            </>,
            ...(view === 'cards'
              ? [
                  <>
                    <ListKeyTerm>{t('school.key.seats')}</ListKeyTerm>
                    {LEGEND_SEATS.map((x) => (
                      <span key={x.key} className="inline-flex items-center gap-1.5">
                        <i className={cn('block h-1.5 w-4 rounded-full', x.cls)} aria-hidden="true" />
                        {t(`school.key.${x.key}`)}
                      </span>
                    ))}
                  </>,
                ]
              : []),
            <>
              <ListKeyTerm>{termName}</ListKeyTerm>
              <span className="font-semibold text-[rgb(var(--text-primary))]">{t('school.key.average')}</span>
              <span className="font-semibold text-[rgb(var(--state-warning-fg))]">{t('school.key.blanks')}</span>
              <span className="font-medium">{t('school.key.noMarks')}</span>
            </>,
          ]}
        />
      )}

      {year && <GradeMismatches schoolId={schoolId} yearId={year.yearId} t={t} />}

      {state ? (
        <ListState
          state={state}
          list={t('phoneLists.classes.list')}
          empty={spec.empty}
          search={lq.q}
          cause={cause || undefined}
          onClearSearch={clearSearch}
          onShowAll={showAll}
          onRetry={data.retry}
        />
      ) : view === 'cards' ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {shown.map((r) => (
            <ClassroomTile key={r.id} row={r} t={t} termName={termName} termId={term?.termId ?? null} canTake={canTake} canRecord={canRecordIn(r)} />
          ))}
        </div>
      ) : (
        <QuickLookFrame
          width={384}
          panel={
            openRow && (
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
                onClose={ql.close}
              />
            )
          }
        >
          {/* No min-width on the table: at 820 px it fits the page, never scrolling sideways. */}
          <div className="overflow-hidden rounded-xl border-[0.5px] border-[rgb(var(--border-primary)/0.15)] bg-[rgb(var(--background-secondary))]">
            <Table className="w-full table-fixed border-collapse text-sm" aria-label={t('school.classrooms.listLabel')}>
              <TableHeader>
                <TableRow className="bg-[rgb(var(--background-primary))] text-left text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
                  <TableHead scope="col" className="w-10 py-2.5 pl-4">
                    {selection.enabled && (
                      <Checkbox size="sm" checked={selection.page === 'all'} indeterminate={selection.page === 'some'} onChange={() => selection.togglePage()} aria-label={t('school.classrooms.selectAllShown')} />
                    )}
                  </TableHead>
                  {columns.map((f) => (
                    <TableHead
                      key={f.id}
                      scope="col"
                      className={cn('px-3 py-2.5', f.priority === 3 && TABLET_HIDDEN, f.column?.align === 'end' && 'w-24 text-right', f.id === 'classroom' && 'w-[32%]', f.id === 'today' && 'w-36')}
                    >
                      {f.label}
                    </TableHead>
                  ))}
                  <TableHead scope="col" className="w-10 px-3 py-2.5">
                    <span className="sr-only">{t('school.classrooms.col.open')}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map((r) => {
                  const isOpen = openRow?.id === r.id
                  const selected = selection.isSelected(r.id)
                  return (
                    <TableRow
                      key={r.id}
                      data-classroom-row={r.id}
                      className={cn(
                        ROW_LINK_ROW,
                        'border-t-[0.5px] border-[rgb(var(--border-primary)/0.15)] hover:bg-[rgb(var(--background-primary))]',
                        (isOpen || selected) && 'bg-[rgb(var(--tint-soft)/0.5)]',
                        isOpen && 'shadow-[inset_3px_0_0_rgb(var(--tint))]',
                      )}
                    >
                      <TableCell className={cn('w-10 py-2.5 pl-4', ROW_LINK_CONTROL)}>
                        {selection.enabled && <Checkbox size="sm" checked={selected} onChange={() => selection.toggle(r.id)} aria-label={t('school.classrooms.select', { name: r.title })} />}
                      </TableCell>
                      {columns.map((f) =>
                        f.id === 'classroom' ? (
                          <TableCell key={f.id} className="min-h-13 px-3 py-2">
                            <span className="flex min-w-0 flex-col">
                              <RowLink
                                href={ql.href(r.id)}
                                onOpen={() => ql.onOpen(r.id)}
                                data-row-id={r.id}
                                aria-label={t('school.classrooms.quickLookAt', { name: r.title })}
                                aria-expanded={isOpen}
                                aria-controls={isOpen ? 'classroom-quick-look' : undefined}
                                className="truncate font-semibold text-[rgb(var(--text-primary))]"
                              >
                                {r.title}
                              </RowLink>
                              <span className="truncate text-xs text-[rgb(var(--text-tertiary))]">{subField.value(r)}</span>
                            </span>
                          </TableCell>
                        ) : (
                          <TableCell key={f.id} className={cn('px-3 py-2', f.priority === 3 && TABLET_HIDDEN, f.column?.align === 'end' && 'text-right')}>
                            {f.value(r)}
                          </TableCell>
                        ),
                      )}
                      <TableCell className="px-3 py-2 text-right text-[rgb(var(--text-tertiary))]" aria-hidden="true">
                        <ChevronRight className="ml-auto h-4 w-4" />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
            {shown.length > 25 ? (
              <Pager
                className="border-t-[0.5px] border-[rgb(var(--border-primary)/0.15)] px-4 py-3"
                page={page}
                pages={pages}
                from={(page - 1) * size + 1}
                to={Math.min(page * size, shown.length)}
                total={shown.length}
                size={size}
                sizes={[25, 50, 100]}
                onPage={(next) => list.set({ page: next })}
                onSize={(next) => list.set({ size: next })}
                labels={{
                  range: (from, to, total) => t('school.classrooms.pagerRange', { from: formatNumber(from), to: formatNumber(to), total: formatNumber(total) }),
                  rowsPerPage: t('school.students.pager.rowsPerPage'),
                  previous: t('school.students.pager.previous'),
                  next: t('school.students.pager.next'),
                  page: (n) => t('school.students.pager.page', { page: formatNumber(n) }),
                  nav: t('school.classrooms.pagerNav'),
                }}
              />
            ) : null}
          </div>
        </QuickLookFrame>
      )}

      {view === 'list' && (
        <SelectionContextBar
          variant="float"
          selectedCount={selection.count}
          totalCount={shown.length}
          onSelectAll={selection.selectAll}
          onClear={selection.clear}
          aria-label={t('school.classrooms.selectionLabel')}
          actions={[
            { id: 'rosters', label: t('school.classrooms.rosterPdfs'), icon: <FileText className="h-4 w-4" aria-hidden="true" />, applicableIds: selectedRows.map((r) => r.id), onAction: () => void printRosters() },
            ...(remindOn && todayKind === 'school'
              ? [{ id: 'remind', label: t('school.classrooms.remind.action'), icon: <Bell className="h-4 w-4" aria-hidden="true" />, applicableIds: unmarkedIds, onAction: remind }]
              : []),
            { id: 'export', label: t('school.classrooms.export'), icon: <Download className="h-4 w-4" aria-hidden="true" />, applicableIds: selectedRows.map((r) => r.id), onAction: () => exportRows(selectedRows) },
            {
              id: 'message',
              label: t('school.classrooms.messageTeachers'),
              icon: <MessageSquare className="h-4 w-4" aria-hidden="true" />,
              applicableIds: selectedRows.map((r) => r.id),
              onAction: () => backendPending(t('school.classrooms.messageTeachers'), ['POST /messages · classroom teachers, guardians of absent students'], { everyClick: true }),
            },
          ]}
        />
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
  { key: 'taken', cls: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' },
  { key: 'inProgressKey', cls: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]' },
  { key: 'notTaken', cls: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' },
  { key: 'off', cls: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]' },
]

const LEGEND_SEATS: { key: string; cls: string }[] = [
  { key: 'filling', cls: 'bg-[rgb(var(--tint))]' },
  { key: 'full', cls: 'bg-[rgb(var(--state-warning-fg))]' },
  { key: 'low', cls: 'bg-[rgb(var(--state-warning-fg))]' },
]

const NOTE_TONE = {
  blue: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  violet: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  teal: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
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
