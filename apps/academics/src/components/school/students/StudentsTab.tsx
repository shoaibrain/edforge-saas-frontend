/**
 * The Students tab (/students) on the list board (S8-02, P-2 "Students"):
 * the band (enrolled this year, today's marks, the To fix column), the pill
 * toolbar (search, Status, By grade / By family, Export), the grade chips
 * with the showing line, the key, then the table with Quick look in the page.
 *
 * The list is the kit's: the fields come from `studentsListSpec`, the state
 * is the URL (`q`, `grade`, `check`, `status`, `group`, `sel`, `page`,
 * `size`; `students-search.ts`), 25 rows a page (25 / 50 / 100), a row is a
 * link to its quick look, the checkbox selects without opening it and the
 * dark selection bar carries the bulk actions. Grade group rows show from a
 * full page up. With "Possible duplicates" pressed, the server's candidate
 * pairs list above the table, each with a merge preview. A search with
 * digits also asks the server, which matches guardian phones.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronRight, Download, MessageSquare, UserPlus } from 'lucide-react'
import {
  Button,
  Checkbox,
  ChipsShowing,
  FilterChips,
  ListKey,
  ListKeyTerm,
  ListState,
  Modal,
  Pager,
  ListToolbar,
  PillSelect,
  QuickLookFrame,
  ROW_LINK_CONTROL,
  ROW_LINK_ROW,
  RowLink,
  SelectionContextBar,
  TABLET_HIDDEN,
  TodoCards,
  cn,
  listStateOf,
  useListSelection,
  useListUrlState,
  useQuickLook,
  visibleFields,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type FixItem,
  type ListSearch,
  type PulseTone as Tone,
} from '@edforge/ui'
import { isRefusal } from '@edforge/api-client/errors'
import { useAcadFlag, useResourcePermissions } from '@edforge/abac'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import type { StudentResponseDto } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../../stores/app.store'
import { backendPending } from '../../../lib/backend-pending'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { useEnrolledThisYear } from '../../../hooks/useAcademicsOverview'
import { useStudentSearchIds } from '../../../hooks/useStudents'
import { useDebounce } from '../../../hooks/useDebounce'
import { useAcademicsI18n } from '../../../lib/i18n'
import { isPrePrimary } from '../../../lib/school/policy'
import { downloadCsv } from '../../../lib/school/classrooms'
import {
  LOW_ATTENDANCE_THRESHOLD,
  STATUS_FILTERS,
  STUDENTS_PAGE_SIZE,
  STUDENTS_PAGE_SIZES,
  canReEnroll,
  checkCounts,
  filterStudents,
  DEFAULT_STUDENT_STATUS,
  studentsListModel,
  groupByFamily,
  groupByGrade,
  pageOfGroups,
  pageOfStudent,
  showGroupRows,
  statusCounts,
  statusGroup,
  studentsToCsv,
  type StatusFilter,
  type StudentCheck,
  type StudentGroup,
} from '../../../lib/school/students'
import type { StudentWave1 } from '../../../types/wave1'
import { sortGradeCodes } from '../../../schemas/course.form'
import { UserAvatar } from '../../common/UserAvatar'
import { Figure, PulseBand, PulseSection, StackBar } from '@edforge/ui'
import { gradeName } from '../curriculum/labels'
import { useStudentsData } from './useStudentsData'
import { StudentQuickLook, type StudentAction } from './StudentQuickLook'
import { StudentActionDialog } from './StudentActionDialog'
import { DuplicateReview } from './DuplicateReview'
import { MergePreviewDialog, type MergeStudent } from './MergePreviewDialog'
import { GiveLoginDialog } from '../../students/GiveLoginDialog'
import { TestRecordDialog } from './TestRecordDialog'
import { ReEnrollStudentDialog } from './ReEnrollDialog'
import { NoShowDialog, TransferSchoolDialog, movingStudent, type MovingStudent } from './MoveStudentDialogs'
import { StudentStatusBadge } from './StudentStatusBadge'
import { BAND_FILL, STUDENTS_FILTER_IDS, studentName, studentsListSpec, tableFields } from './studentsListSpec'
import { defaultKeep } from '../../../lib/school/merge'

/** The To fix column, in the board's order; test records last, and only when there are some. */
const FIX_TONE: Record<StudentCheck, Tone> = { low_attendance: 'red', no_classroom: 'orange', no_phone: 'gold', duplicate: 'gold', test: 'violet' }
const FIX_ORDER: readonly StudentCheck[] = ['low_attendance', 'no_classroom', 'no_phone', 'duplicate', 'test']

function seg(on: boolean): string {
  return cn(
    'inline-flex h-8 items-center rounded-full px-3 text-sm',
    on ? 'bg-[rgb(var(--background-secondary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'font-medium text-[rgb(var(--text-secondary))]',
  )
}

const GO = 'text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] rounded'

export interface StudentsTabProps {
  /** The active students, for the page head's "272 active"; null until the roster has loaded. */
  onActiveCount?: (count: number | null) => void
}

export function StudentsTab({ onActiveCount }: StudentsTabProps = {}) {
  const { t, formatNumber } = useAcademicsI18n()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const raw = useSearch({ strict: false }) as Record<string, unknown>
  const data = useStudentsData(schoolId)
  const enrolled = useEnrolledThisYear(schoolId || null)
  const { students, checksOf, rates, classrooms, familyOf } = data
  const writeUrl = useCallback(
    (next: ListSearch) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true }),
    [navigate],
  )
  const list = useListUrlState(raw, writeUrl, { filterIds: STUDENTS_FILTER_IDS, singleIds: STUDENTS_FILTER_IDS, sizes: STUDENTS_PAGE_SIZES })
  const { query: lq } = list
  const filterOf = (id: (typeof STUDENTS_FILTER_IDS)[number]) => {
    const v = lq.filters[id]
    return typeof v === 'string' ? v : undefined
  }
  const grade = filterOf('grade')
  const check = filterOf('check') as StudentCheck | undefined
  const group = filterOf('group') === 'family' ? 'family' : undefined
  const status = ((STATUS_FILTERS as readonly string[]).includes(filterOf('status') ?? '') ? filterOf('status') : DEFAULT_STUDENT_STATUS) as StatusFilter
  const setFilter = (id: (typeof STUDENTS_FILTER_IDS)[number], value: string | undefined) => {
    const { [id]: _drop, ...rest } = lq.filters
    list.set({ filters: value ? { ...rest, [id]: value } : rest })
  }

  const [query, setQuery] = useState(lq.q ?? '')
  const settledQuery = useDebounce(query.trim(), 300)
  const [dialog, setDialog] = useState<{ action: StudentAction; student: StudentResponseDto } | null>(null)
  const [merging, setMerging] = useState<{ students: [MergeStudent, MergeStudent]; keep: string } | null>(null)
  const [givingLogin, setGivingLogin] = useState<StudentResponseDto | null>(null)
  const [testRecord, setTestRecord] = useState<StudentWave1 | null>(null)
  const [reEnrolling, setReEnrolling] = useState<StudentResponseDto | null>(null)
  const [moving, setMoving] = useState<{ kind: 'transfer' | 'no_show'; student: MovingStudent } | null>(null)
  const [placing, setPlacing] = useState(false)
  const testRecordsOn = useAcadFlag('acadTestRecords')
  const phoneMatches = useStudentSearchIds(schoolId, settledQuery)
  const perms = useResourcePermissions('students')
  const enrollmentPerms = useResourcePermissions('enrollment')
  const schedPerms = useResourcePermissions('scheduling')
  const enabledGrades = useSchoolEnabledGradeOptions(schoolId)
  const calendarSystem = getSchoolContext().resolvedSettings?.calendarSystem ?? 'gregorian'

  // The box follows ?q= when the URL changes (back, a link); typing writes ?q= once it settles.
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

  const filter = useMemo(() => ({ query, queryMatches: phoneMatches, grade: grade ?? null, status, check: check ?? null }), [query, phoneMatches, grade, status, check])
  const shown = useMemo(() => filterStudents(students, filter, checksOf), [students, filter, checksOf])
  const anyGrade = useMemo(() => filterStudents(students, filter, checksOf, 'grade'), [students, filter, checksOf])
  const anyStatus = useMemo(() => filterStudents(students, filter, checksOf, 'status'), [students, filter, checksOf])
  const groups: StudentGroup<StudentResponseDto>[] = useMemo(() => (group === 'family' ? groupByFamily(shown, familyOf) : groupByGrade(shown)), [shown, group, familyOf])
  const size = lq.size
  // A student opened from a link or Back is on the page that shows their row.
  const rosterReady = !data.loading.roster
  useEffect(() => {
    if (!lq.sel || !rosterReady) return
    const on = pageOfStudent(groups, lq.sel, size)
    if (on !== null && on !== lq.page) list.set({ page: on })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lq.sel, rosterReady])
  const paged = useMemo(() => pageOfGroups(groups, lq.page, size), [groups, lq.page, size])
  const pageRows = useMemo(() => paged.groups.flatMap((g) => g.students), [paged])
  const groupRows = paged.groups.length > 0 && showGroupRows(paged.groups[0]!.kind, shown.length)

  const listKey = JSON.stringify([lq.q, grade, status, check, group])
  const selection = useListSelection({
    pageIds: useMemo(() => pageRows.map((s) => s.studentId), [pageRows]),
    allIds: useMemo(() => shown.map((s) => s.studentId), [shown]),
    resetKey: listKey,
  })

  const bands = useMemo(() => {
    const out = { pre: 0, primary: 0, lower: 0, upper: 0 }
    for (const [g, count] of Object.entries(enrolled.byGrade)) {
      const n = Number(g)
      if (isPrePrimary(g)) out.pre += count
      else if (n >= 1 && n <= 5) out.primary += count
      else if (n >= 6 && n <= 8) out.lower += count
      else if (n >= 9) out.upper += count
    }
    return out
  }, [enrolled.byGrade])
  const enrolledGrades = Object.values(enrolled.byGrade).filter((n) => n > 0).length
  const enrolledNote = enrolled.total !== null || enrolled.loading ? null : !enrolled.allowed ? 'notAllowed' : !enrolled.yearId ? 'noYear' : 'enrolledFailed'
  const bandText = t('school.students.hero.bands', { primary: bands.pre + bands.primary, lower: bands.lower, upper: bands.upper })
  const counts = checkCounts(students.filter((s) => statusGroup(s.status) === 'active' || statusGroup(s.status) === 'pending'), checksOf)
  // A count the page cannot know yet is left out, never shown as 0.
  const known = (c: StudentCheck): boolean =>
    !data.loading.roster && (c !== 'no_classroom' || classrooms !== null) && (c !== 'duplicate' || !data.loading.duplicates) && (c !== 'low_attendance' || data.attendanceOn)
  const fixItems: FixItem[] = FIX_ORDER.map((c) => ({
    id: c,
    tone: FIX_TONE[c],
    count: known(c) ? counts[c] : null,
    label: t(`school.students.fix.${c}`, { pct: LOW_ATTENDANCE_THRESHOLD }),
    filter: { key: 'check', value: c },
  }))

  const gradeChips = useMemo(() => {
    if (enrolled.total !== null && status === DEFAULT_STUDENT_STATUS && !query && !check) {
      return sortGradeCodes(Object.keys(enrolled.byGrade).filter((g) => (enrolled.byGrade[g] ?? 0) > 0)).map((g) => ({
        grade: g,
        count: enrolled.byGrade[g] ?? 0,
      }))
    }
    const per = new Map<string, number>()
    for (const s of anyGrade) per.set(s.currentGradeLevel, (per.get(s.currentGradeLevel) ?? 0) + 1)
    return sortGradeCodes([...per.keys()]).map((g) => ({ grade: g, count: per.get(g) ?? 0 }))
  }, [anyGrade, enrolled.total, enrolled.byGrade, status, query, check])
  const byStatus = useMemo(() => statusCounts(anyStatus), [anyStatus])
  const usingEnrolledChips = enrolled.total !== null && status === DEFAULT_STUDENT_STATUS && !query && !check
  const activeNotEnrolledCount = enrolled.total !== null && rosterReady ? Math.max(0, byStatus.active - enrolled.total) : 0

  const siblingsList = useCallback(
    (s: StudentResponseDto) => {
      const f = familyOf.get(s.studentId)
      if (!f) return []
      return students.filter((o) => o.studentId !== s.studentId && familyOf.get(o.studentId)?.familyId === f.familyId && statusGroup(o.status) !== 'left')
    },
    [students, familyOf],
  )
  const otherOf = (s: StudentResponseDto) => {
    const id = data.duplicates.get(s.studentId)?.otherIds.at(0)
    return id ? students.find((o) => o.studentId === id) ?? null : null
  }
  const mergeWith = (s: StudentResponseDto) => {
    const other = otherOf(s)
    if (!other) return undefined
    const pair: [MergeStudent, MergeStudent] = [s, other]
    return () => setMerging({ students: pair, keep: defaultKeep(pair) })
  }

  const filterOn = !!(query || grade || check || filterOf('status'))
  const showAll = () => {
    setQuery('')
    writtenQuery.current = undefined
    list.set({ q: undefined, filters: {} })
  }
  const clearSearch = () => {
    setQuery('')
    writtenQuery.current = undefined
    list.set({ q: undefined })
  }

  const ql = useQuickLook({ sel: lq.sel, onSelect: list.select, recordHref: (id) => `/students/${id}`, onPush: (href) => void navigate({ to: href as never }) })
  const open = lq.sel ? students.find((s) => s.studentId === lq.sel) ?? null : null
  const compact = !!open

  const spec = useMemo(
    () =>
      studentsListSpec({
        t,
        gradeLabel: (g) => gradeName(g, t),
        rates,
        rateDetails: data.rateDetails,
        showRate: data.attendanceOn,
        classrooms,
        classroomsOf: data.classroomsOf,
        siblingsOf: (s) => siblingsList(s).length,
        checksOf,
        readmitted: (s) => data.duplicates.get(s.studentId)?.readmitted ?? false,
        rowHref: (s) => `/students/${s.studentId}`,
        addHref: perms.create ? '/students/new' : undefined,
      }),
    [t, rates, data.rateDetails, data.attendanceOn, classrooms, data.classroomsOf, siblingsList, checksOf, data.duplicates, perms.create],
  )
  const columns = visibleFields(tableFields(spec), { layout: 'desktop', quickLook: compact })
  const subField = spec.fields.find((f) => f.id === 'sub')!

  const exportRows = (rows: readonly StudentResponseDto[]) =>
    downloadCsv(
      studentsToCsv(rows, rates, {
        headers: ['student', 'id', 'grade', 'status', 'guardian', 'relationship', 'attendance'].map((k) => t(`school.students.csv.${k}`)),
        status: (s) => t(`school.students.status.${statusGroup(s.status)}`),
        grade: (g) => gradeName(g, t),
        relationship: (r) => {
          const label = t(`school.students.relationship.${r}`)
          return label === `school.students.relationship.${r}` ? r : label
        },
      }),
      `students-${data.yearFileLabel ?? 'export'}.csv`,
    )

  // One headline (S3-04, L-15): the scope's count, "272 active", not every record on file.
  const scope = studentsListModel(students, status)
  const scopeLabel = t(`school.students.allChip.${status}`)
  useEffect(() => {
    onActiveCount?.(data.loading.roster || data.total === null ? null : scope.active)
  }, [onActiveCount, data.loading.roster, data.total, scope.active])
  const causeText = check ? t(`school.students.cause.${check}`, { pct: LOW_ATTENDANCE_THRESHOLD }) : grade ? gradeName(grade, t) : undefined
  const listCount =
    data.total === null
      ? null
      : data.loading.roster
        ? t('school.students.loadingSome', { loaded: students.length, total: data.total })
        : shown.length === scope.inScope
          ? paged.total > size
            ? t('school.students.showingRange', { from: paged.from, to: paged.to, total: scope.inScope, scope: scopeLabel })
            : t('school.students.showingScopeAll', { total: scope.inScope, scope: scopeLabel })
          : t('school.students.showingScope', { shown: shown.length, total: scope.inScope, scope: causeText ?? scopeLabel })

  const marks = data.todayMarks
  const selectedRows = students.filter((s) => selection.isSelected(s.studentId))
  const state = listStateOf({ loading: data.loading.roster, error: data.rosterError, denied: isRefusal(data.rosterError) && shown.length === 0, count: shown.length, filtered: filterOn || students.length > 0 })
  const colSpan = columns.length + 2

  return (
    <div className="flex flex-col gap-4">
      <PulseBand
        label={t('school.students.heroLabel')}
        head={
          <>
            {data.yearLabel && <span>{t('school.students.year', { year: data.yearLabel })}</span>}
            {enrolled.total !== null && <span>· {t('school.students.gradeCount', { count: enrolledGrades })}</span>}
            {data.sections.length > 0 && <span>· {t('school.students.classroomCount', { count: data.sections.length })}</span>}
            <span className="flex-1" />
          </>
        }
      >
        <PulseSection
          tone="violet"
          label={t('school.students.hero.enrolled')}
          value={enrolled.total !== null ? String(enrolled.total) : enrolled.loading ? '…' : '—'}
          unit={enrolled.total !== null ? t('school.students.hero.enrolledUnit', { count: enrolled.total }) : undefined}
          caption={enrolled.total !== null ? bandText : enrolledNote && t(`school.students.hero.${enrolledNote}`)}
        >
          {enrolled.total !== null && (
            <StackBar
              label={bandText}
              parts={[
                { value: bands.pre + bands.primary, tone: 'done' },
                { value: bands.lower, tone: 'part' },
                { value: bands.upper, tone: 'rest' },
              ]}
            />
          )}
        </PulseSection>
        {data.attendanceOn && (
          <PulseSection
            tone="teal"
            label={t('school.students.hero.today')}
            // The school's enrolled count, as Academics shows it (#976 QA P0-2); figure parity compares it.
            value={marks ? <Figure name="marked" value={`${marks.marked}/${marks.total}`}>{String(marks.marked)}</Figure> : '—'}
            unit={marks ? t('school.students.hero.ofMarked', { total: marks.total }) : t('school.students.hero.noMarks')}
            caption={marks ? t('school.students.hero.presentAbsent', { present: marks.present, absent: marks.absent }) : undefined}
            action={
              <button type="button" className={GO} onClick={() => navigate({ to: '/', search: {} as never })}>
                {t('school.students.hero.openAttendance')} →
              </button>
            }
          >
            {marks && (
              <StackBar
                label={t('school.students.hero.todayBar', { marked: marks.marked, total: marks.total })}
                parts={[
                  { value: marks.marked, tone: 'done' },
                  { value: Math.max(0, marks.total - marks.marked), tone: 'rest' },
                ]}
              />
            )}
          </PulseSection>
        )}
        <TodoCards variant="fix" items={fixItems} active={{ check }} onApply={(_key, value) => setFilter('check', value)} />
      </PulseBand>

      <ListToolbar
        layout="desktop"
        listName={t('school.students.tab')}
        placeholder={t('school.students.searchPlaceholder')}
        searchLabel={t('school.students.searchLabel')}
        maxLength={100}
        search={query}
        onSearch={setQuery}
        debounceMs={0}
        minChars={1}
        chips={[]}
        onRemoveChip={() => undefined}
        controls={
          <PillSelect
            label={t('school.students.statusLabel')}
            value={status}
            active={status !== DEFAULT_STUDENT_STATUS}
            onChange={(v) => setFilter('status', v === DEFAULT_STUDENT_STATUS ? undefined : v)}
            options={STATUS_FILTERS.map((value) => ({ value, label: t(`school.students.status.${value}`), count: rosterReady ? formatNumber(byStatus[value]) : undefined }))}
          />
        }
        end={
          <>
            <div role="group" aria-label={t('school.students.groupLabel')} className="inline-flex gap-0.5 rounded-full bg-[rgb(var(--background-tertiary))] p-1">
              <button type="button" aria-pressed={group !== 'family'} onClick={() => setFilter('group', undefined)} className={seg(group !== 'family')}>
                {t('school.students.byGrade')}
              </button>
              <button type="button" aria-pressed={group === 'family'} onClick={() => setFilter('group', 'family')} className={seg(group === 'family')}>
                {t('school.students.byFamily')}
              </button>
            </div>
            <Button variant="outline" className="rounded-full" onClick={() => exportRows(shown)} disabled={shown.length === 0}>
              <Download className="h-4 w-4" aria-hidden="true" />
              {t('school.students.export')}
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        {gradeChips.length > 1 && (
          <FilterChips
            label={t('school.students.gradeFilter')}
            chips={[
              {
                id: '',
                label: usingEnrolledChips ? t('school.students.allEnrolledThisYear') : t('school.students.allGrades'),
                count: formatNumber(usingEnrolledChips ? enrolled.total! : anyGrade.length),
                pressed: !grade,
              },
              ...gradeChips.map((c) => ({ id: c.grade, label: gradeName(c.grade, t), count: formatNumber(c.count), pressed: grade === c.grade })),
            ]}
            onPick={(id) => setFilter('grade', !id || grade === id ? undefined : id)}
          />
        )}
        {activeNotEnrolledCount > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] px-3 py-1 text-xs font-medium text-[rgb(var(--text-secondary))]">
            {t('school.students.activeNotEnrolled')}
            <span className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{formatNumber(activeNotEnrolledCount)}</span>
          </span>
        )}
        <ChipsShowing>
          <span aria-live="polite" className="text-sm text-[rgb(var(--text-secondary))]">{listCount}</span>
          {filterOn && (
            <button type="button" onClick={showAll} className={cn(GO, 'ml-2')}>
              {t('school.students.showAll')}
            </button>
          )}
        </ChipsShowing>
      </div>

      {data.rosterError != null && students.length > 0 && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-[rgb(var(--state-danger-border))] bg-[rgb(var(--state-danger-bg))] px-4 py-3 text-sm text-[rgb(var(--text-primary))]">
          <span className="min-w-0 flex-1">{t('school.students.listFailed')}</span>
          <Button variant="outline" size="sm" onClick={data.retryRoster}>
            {t('school.students.retry')}
          </Button>
        </div>
      )}

      {students.length > 0 && (
        <ListKey
          items={[
            ...(data.attendanceOn
              ? [
                  <>
                    <ListKeyTerm>{t('school.students.keyAttendance')}</ListKeyTerm>
                    {(['good', 'low'] as const).map((b) => (
                      <span key={b} className="inline-flex items-center gap-1.5">
                        <i className={cn('block h-1.5 w-4 rounded-full', BAND_FILL[b])} aria-hidden="true" />
                        {t(`school.students.band.${b}`, { pct: LOW_ATTENDANCE_THRESHOLD })}
                      </span>
                    ))}
                  </>,
                ]
              : []),
            <>
              <ListKeyTerm>{t('school.students.col.status')}</ListKeyTerm>
              {(['active', 'pending', 'left'] as const).map((g) => (
                <StudentStatusBadge key={g} group={g} t={t} />
              ))}
            </>,
          ]}
        />
      )}

      {check === 'duplicate' && (
        <DuplicateReview
          pairs={data.duplicatePairs}
          loading={data.loading.duplicates}
          failed={data.duplicatesFailed}
          onRetry={data.retryDuplicates}
          canPreview={!!perms.delete}
          t={t}
          onPreview={(pair) => setMerging({ students: pair.students, keep: defaultKeep(pair.students) })}
        />
      )}

      {state ? (
        <ListState
          state={state}
          list={t('school.students.listNoun')}
          empty={perms.create ? spec.empty : { title: t('school.students.emptyTitleOwn') }}
          search={lq.q}
          cause={causeText}
          onClearSearch={clearSearch}
          onShowAll={showAll}
          onRetry={data.retryRoster}
        />
      ) : (
        <QuickLookFrame
          width={384}
          panel={
            open && (
              <StudentQuickLook
                key={open.studentId}
                student={open}
                t={t}
                today={data.today}
                calendarSystem={calendarSystem}
                rate={rates.get(open.studentId)}
                showRate={data.attendanceOn}
                classrooms={classrooms ? data.classroomsOf.get(open.studentId) ?? [] : undefined}
                duplicate={data.duplicates.get(open.studentId)}
                siblings={siblingsList(open)}
                otherNumber={otherOf(open)?.studentNumber ?? null}
                canEdit={perms.edit && !!data.yearId}
                onAction={(action) => setDialog({ action, student: open })}
                onMerge={perms.delete ? mergeWith(open) : undefined}
                onGiveLogin={perms.edit ? (person) => setGivingLogin(person) : undefined}
                onTestRecord={testRecordsOn && perms.delete ? (person) => setTestRecord(person) : undefined}
                onReEnroll={perms.edit && data.yearId && canReEnroll(open.status) ? () => setReEnrolling(open) : undefined}
                onMove={enrollmentPerms.edit && data.yearId ? (kind) => setMoving({ kind, student: movingStudent(open) }) : undefined}
                onClose={ql.close}
              />
            )
          }
        >
          <div className="overflow-x-auto rounded-xl border-[0.5px] border-[rgb(var(--border-primary)/0.15)] bg-[rgb(var(--background-secondary))]">
            <Table className="w-full border-collapse text-sm" aria-label={t('school.students.listLabel')}>
              <TableHeader>
                <TableRow className="bg-[rgb(var(--background-primary))] text-left text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
                  <TableHead scope="col" className="w-10 py-2.5 pl-4">
                    {selection.enabled && (
                      <Checkbox
                        size="sm"
                        checked={selection.page === 'all'}
                        indeterminate={selection.page === 'some'}
                        onChange={() => selection.togglePage()}
                        aria-label={t('school.students.selectAllShown')}
                      />
                    )}
                  </TableHead>
                  {columns.map((f) => (
                    <TableHead key={f.id} scope="col" className={cn('px-3 py-2.5', f.priority === 3 && TABLET_HIDDEN)}>
                      {f.label}
                    </TableHead>
                  ))}
                  <TableHead scope="col" className="px-3 py-2.5">
                    <span className="sr-only">{t('school.students.col.open')}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              {paged.groups.map((g) => (
                <TableBody key={g.key}>
                  {groupRows && (
                    <TableRow className="border-t-[0.5px] border-[rgb(var(--border-primary)/0.15)] bg-[rgb(var(--tint-soft)/0.3)]">
                      <TableHead scope="rowgroup" colSpan={colSpan} className="px-4 py-2 text-left text-sm font-semibold text-[rgb(var(--text-primary))]">
                        {g.kind === 'grade' ? gradeName(g.key, t) : g.label ?? t('school.students.notLinked')}{' '}
                        <span className="font-medium text-[rgb(var(--text-tertiary))]">
                          · {t('school.students.studentCount', { count: g.count })}
                          {g.continuesOn !== null && <> · {t('school.students.continuesOn', { page: formatNumber(g.continuesOn) })}</>}
                        </span>
                      </TableHead>
                    </TableRow>
                  )}
                  {g.students.map((s) => {
                    const name = studentName(s)
                    const isOpen = open?.studentId === s.studentId
                    const selected = selection.isSelected(s.studentId)
                    return (
                      <TableRow
                        key={s.studentId}
                        data-student-row={s.studentId}
                        className={cn(
                          ROW_LINK_ROW,
                          'border-t-[0.5px] border-[rgb(var(--border-primary)/0.15)] hover:bg-[rgb(var(--background-primary))]',
                          // The open row is filled with the tint, as a Mac list selects; no side stripe.
                          selected && !isOpen && 'bg-[rgb(var(--tint-soft)/0.5)]',
                          isOpen && 'bg-[rgb(var(--tint-soft))]',
                        )}
                      >
                        <TableCell className={cn('w-10 py-2.5 pl-4', ROW_LINK_CONTROL)}>
                          {selection.enabled && <Checkbox size="sm" checked={selected} onChange={() => selection.toggle(s.studentId)} aria-label={t('school.students.select', { name })} />}
                        </TableCell>
                        {columns.map((f) =>
                          f.id === 'student' ? (
                            // The student cell takes what the other columns leave and truncates the name (the guardian's
                            // name truncates at 160 px too), so Status and the row's chevron are never pushed out of the table
                            // (HQ QA, Students at 1280 beside Quick look).
                            <TableCell key={f.id} className="min-h-13 w-full max-w-0 px-3 py-2">
                              <span className="flex min-w-0 max-w-xs items-center gap-3">
                                <UserAvatar userId={s.studentId} userName={name} size="sm" />
                                <span className="flex min-w-0 flex-col">
                                  <RowLink
                                    href={ql.href(s.studentId)}
                                    onOpen={() => ql.onOpen(s.studentId)}
                                    data-row-id={s.studentId}
                                    aria-label={t('school.students.quickLookAt', { name })}
                                    aria-expanded={isOpen}
                                    aria-controls={isOpen ? 'student-quick-look' : undefined}
                                    className="truncate font-semibold text-[rgb(var(--text-primary))]"
                                  >
                                    {name}
                                  </RowLink>
                                  <span className="text-xs text-[rgb(var(--text-tertiary))]">{subField.value(s)}</span>
                                </span>
                              </span>
                            </TableCell>
                          ) : (
                            <TableCell key={f.id} className={cn('px-3 py-2', f.priority === 3 && TABLET_HIDDEN)}>
                              {f.value(s)}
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
              ))}
            </Table>
            {paged.total > STUDENTS_PAGE_SIZE && (
              <Pager
                className="border-t-[0.5px] border-[rgb(var(--border-primary)/0.15)] px-4 py-3"
                page={paged.page}
                pages={paged.pages}
                from={paged.from}
                to={paged.to}
                total={paged.total}
                size={size}
                sizes={STUDENTS_PAGE_SIZES}
                onPage={(page) => list.set({ page })}
                onSize={(next) => list.set({ size: next })}
                labels={{
                  range: (from, to, total) => t('school.students.pager.range', { from: formatNumber(from), to: formatNumber(to), total: formatNumber(total) }),
                  rowsPerPage: t('school.students.pager.rowsPerPage'),
                  previous: t('school.students.pager.previous'),
                  next: t('school.students.pager.next'),
                  page: (n) => t('school.students.pager.page', { page: formatNumber(n) }),
                  nav: t('school.students.pager.nav'),
                }}
              />
            )}
          </div>
        </QuickLookFrame>
      )}

      <SelectionContextBar
        variant="float"
        selectedCount={selection.count}
        totalCount={shown.length}
        onSelectAll={selection.selectAll}
        onClear={selection.clear}
        aria-label={t('school.students.selectionLabel')}
        actions={[
          ...(schedPerms.edit && data.sections.length > 0
            ? [{ id: 'place', label: t('school.students.putInClassroom'), icon: <UserPlus className="h-4 w-4" aria-hidden="true" />, applicableIds: selectedRows.map((s) => s.studentId), onAction: () => setPlacing(true) }]
            : []),
          {
            id: 'message',
            label: t('school.students.messageGuardians'),
            icon: <MessageSquare className="h-4 w-4" aria-hidden="true" />,
            applicableIds: selectedRows.map((s) => s.studentId),
            onAction: () => backendPending(t('school.students.messageGuardians'), ['POST /messages · classroom teachers, guardians of absent students'], { everyClick: true }),
          },
          { id: 'export', label: t('school.students.export'), icon: <Download className="h-4 w-4" aria-hidden="true" />, applicableIds: selectedRows.map((s) => s.studentId), onAction: () => exportRows(selectedRows) },
        ]}
      />

      <Modal open={placing} onClose={() => setPlacing(false)} title={t('school.students.putInClassroom')} size="sm">
        <ul className="flex max-h-80 flex-col gap-0.5 overflow-y-auto">
          {data.sections.map((c) => (
            <li key={c.sectionId}>
              <button
                type="button"
                onClick={() => {
                  setPlacing(false)
                  void navigate({ to: '/classrooms/$sectionId', params: { sectionId: c.sectionId }, search: { tab: 'people', mode: 'add' } as never })
                }}
                className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
              >
                {c.title}
              </button>
            </li>
          ))}
        </ul>
      </Modal>

      {dialog && data.yearId && (
        <StudentActionDialog
          action={dialog.action}
          student={dialog.student}
          schoolId={schoolId}
          yearId={data.yearId}
          today={data.today}
          calendarSystem={calendarSystem}
          grades={enabledGrades.options.map((o) => o.value)}
          t={t}
          onClose={() => setDialog(null)}
        />
      )}

      {merging && <MergePreviewDialog students={merging.students} keep={merging.keep} schoolId={schoolId} t={t} onClose={() => setMerging(null)} />}

      {givingLogin && (
        <GiveLoginDialog
          studentId={givingLogin.studentId}
          name={givingLogin.fullName || `${givingLogin.firstName} ${givingLogin.lastName}`}
          email={givingLogin.contactInfo?.email}
          schoolId={schoolId}
          t={t}
          onClose={() => setGivingLogin(null)}
        />
      )}

      {moving?.kind === 'transfer' && <TransferSchoolDialog student={moving.student} schoolId={schoolId} onClose={() => setMoving(null)} />}
      {moving?.kind === 'no_show' && <NoShowDialog student={moving.student} schoolId={schoolId} onClose={() => setMoving(null)} />}

      {reEnrolling && <ReEnrollStudentDialog student={reEnrolling} schoolId={schoolId} onClose={() => setReEnrolling(null)} onDone={() => setReEnrolling(null)} />}

      {testRecord && (
        <TestRecordDialog
          studentId={testRecord.studentId}
          name={testRecord.fullName || `${testRecord.firstName} ${testRecord.lastName}`}
          isTestRecord={!!testRecord.isTestRecord}
          schoolId={schoolId}
          t={t}
          onClose={() => setTestRecord(null)}
        />
      )}
    </div>
  )
}
