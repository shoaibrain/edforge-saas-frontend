/**
 * The Students tab (/students): one hero band (enrolled this year by band,
 * here today, what to check), then every student grouped by grade or by
 * linked family. With "may be duplicates" picked, the server's candidate
 * pairs list above the table, each with a merge preview.
 * Grade, check, group, status and the search (?q=, written once typing
 * settles) live in the URL. A search with digits also asks the server, which
 * matches guardian phones.
 *
 * Replaces the KPI band, the attention drawer and the legacy table, which
 * loaded one page of 50 and counted from it.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { ChevronRight, Download, Search, Users } from 'lucide-react'
import { Button, Checkbox, Input, Pager, Select, TABLET_HIDDEN, cn, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@edforge/ui'
import { useAcadFlag, useResourcePermissions } from '@edforge/abac'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import type { StudentResponseDto } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../../stores/app.store'
import { backendPending } from '../../../lib/backend-pending'
import { useSchoolEnabledGradeOptions } from '../../../hooks/useGradeOptions'
import { useEnrolledThisYear } from '../../../hooks/useAcademicsOverview'
import { useStudentSearchIds } from '../../../hooks/useStudents'
import { useDebounce } from '../../../hooks/useDebounce'
import { useAcademicsI18n } from '../../../lib/i18n'
import { isPrePrimary } from '../../../lib/school/policy'
import { downloadCsv } from '../../../lib/school/classrooms'
import {
  LOW_ATTENDANCE_THRESHOLD,
  STATUS_FILTERS,
  STUDENT_CHECKS,
  attendanceBand,
  canReEnroll,
  checkCounts,
  filterStudents,
  DEFAULT_STUDENT_STATUS,
  studentsListModel,
  groupByFamily,
  groupByGrade,
  pageOfGroups,
  pageOfStudent,
  STUDENTS_PAGE_SIZE,
  statusGroup,
  studentsToCsv,
  type StatusFilter,
  type StudentCheck,
  type StudentGroup,
} from '../../../lib/school/students'
import type { StudentsModuleSearch } from '../../../lib/school/students-search'
import type { StudentWave1 } from '../../../types/wave1'
import { sortGradeCodes } from '../../../schemas/course.form'
import { UserAvatar } from '../../common/UserAvatar'
import { GuardianCell } from '../../students/cells/GuardianCell'
import { Flag, PulseBand, PulseSection, StackBar, type PulseTone as Tone } from '@edforge/ui'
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
import { defaultKeep } from '../../../lib/school/merge'
import { ICON_BUTTON } from '../classrooms/styles'

const CHECK_TONE: Record<StudentCheck, Tone> = { low_attendance: 'red', no_classroom: 'orange', duplicate: 'gold', no_phone: 'gold', test: 'violet' }

const BAND_FILL = {
  good: 'bg-[rgb(var(--tint))]',
  // Below the threshold is at risk, the same red as the Low attendance check (S3-01).
  low: 'bg-[rgb(var(--state-danger-fg))]',
  none: 'bg-transparent',
} as const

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
    'inline-flex h-8 items-center rounded-lg px-2.5 text-sm',
    on ? 'bg-[rgb(var(--background-secondary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'font-medium text-[rgb(var(--text-secondary))]',
  )
}

const GO = 'text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] rounded'

export function StudentsTab() {
  const { t, formatNumber } = useAcademicsI18n()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const search = useSearch({ strict: false }) as StudentsModuleSearch
  const data = useStudentsData(schoolId)
  const enrolled = useEnrolledThisYear(schoolId || null)
  const { students, checksOf, rates, classrooms, familyOf } = data
  const [query, setQuery] = useState(search.q ?? '')
  const settledQuery = useDebounce(query.trim(), 300)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [dialog, setDialog] = useState<{ action: StudentAction; student: StudentResponseDto } | null>(null)
  const [merging, setMerging] = useState<{ students: [MergeStudent, MergeStudent]; keep: string } | null>(null)
  const [givingLogin, setGivingLogin] = useState<StudentResponseDto | null>(null)
  const [testRecord, setTestRecord] = useState<StudentWave1 | null>(null)
  const [reEnrolling, setReEnrolling] = useState<StudentResponseDto | null>(null)
  const [moving, setMoving] = useState<{ kind: 'transfer' | 'no_show'; student: MovingStudent } | null>(null)
  const testRecordsOn = useAcadFlag('acadTestRecords')
  const phoneMatches = useStudentSearchIds(schoolId, settledQuery)
  const perms = useResourcePermissions('students')
  const enrollmentPerms = useResourcePermissions('enrollment')
  const schedPerms = useResourcePermissions('scheduling')
  const enabledGrades = useSchoolEnabledGradeOptions(schoolId)
  const calendarSystem = getSchoolContext().resolvedSettings?.calendarSystem ?? 'gregorian'

  const status: StatusFilter = search.status ?? DEFAULT_STUDENT_STATUS
  const setSearch = useCallback(
    (patch: Partial<StudentsModuleSearch>) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true }),
    [navigate],
  )
  // The box follows ?q= when the URL changes (back, a link); typing writes ?q= once it settles.
  const writtenQuery = useRef(search.q)
  useEffect(() => {
    if (search.q === writtenQuery.current) return
    writtenQuery.current = search.q
    setQuery(search.q ?? '')
  }, [search.q])
  useEffect(() => {
    const q = settledQuery || undefined
    if (q === writtenQuery.current) return
    writtenQuery.current = q
    setSearch({ q })
  }, [settledQuery, setSearch])

  const filter = useMemo(
    () => ({ query, queryMatches: phoneMatches, grade: search.grade ?? null, status, check: search.check ?? null }),
    [query, phoneMatches, search.grade, status, search.check],
  )
  const shown = useMemo(() => filterStudents(students, filter, checksOf), [students, filter, checksOf])
  const anyGrade = useMemo(() => filterStudents(students, filter, checksOf, 'grade'), [students, filter, checksOf])
  const groups: StudentGroup<StudentResponseDto>[] = useMemo(
    () => (search.group === 'family' ? groupByFamily(shown, familyOf) : groupByGrade(shown)),
    [shown, search.group, familyOf],
  )
  // NET-4 / A11Y-1 (#752): 50 rows a page keeps the table small (a full roster was ~4,000+ nodes per 100 rows).
  const [page, setPage] = useState(1)
  // A new filter or grouping starts again at the first page.
  const listKey = JSON.stringify([query, search.grade, status, search.check, search.group])
  const lastListKey = useRef(listKey)
  useEffect(() => {
    if (lastListKey.current === listKey) return
    lastListKey.current = listKey
    setPage(1)
  }, [listKey])
  // A student opened from a link or Back is on the page that shows their row.
  const rosterReady = !data.loading.roster
  useEffect(() => {
    if (!search.sel || !rosterReady) return
    const on = pageOfStudent(groups, search.sel)
    if (on !== null) setPage(on)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.sel, rosterReady])
  const paged = useMemo(() => pageOfGroups(groups, page), [groups, page])

  const bands = useMemo(() => {
    const out = { pre: 0, primary: 0, lower: 0, upper: 0 }
    for (const [grade, count] of Object.entries(enrolled.byGrade)) {
      const n = Number(grade)
      if (isPrePrimary(grade)) out.pre += count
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
  const flags = STUDENT_CHECKS.filter((c) => counts[c] > 0)

  const gradeChips = useMemo(() => {
    const per = new Map<string, number>()
    for (const s of anyGrade) per.set(s.currentGradeLevel, (per.get(s.currentGradeLevel) ?? 0) + 1)
    return sortGradeCodes([...per.keys()]).map((g) => ({ grade: g, count: per.get(g) ?? 0 }))
  }, [anyGrade])

  const siblingsOf = useCallback(
    (s: StudentResponseDto) => {
      const f = familyOf.get(s.studentId)
      if (!f) return 0
      return students.filter((o) => o.studentId !== s.studentId && familyOf.get(o.studentId)?.familyId === f.familyId && statusGroup(o.status) !== 'left').length
    },
    [students, familyOf],
  )

  const siblingsList = (s: StudentResponseDto) => {
    const f = familyOf.get(s.studentId)
    if (!f) return []
    return students.filter((o) => o.studentId !== s.studentId && familyOf.get(o.studentId)?.familyId === f.familyId && statusGroup(o.status) !== 'left')
  }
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

  const filterOn = !!(query || search.grade || search.check || search.status)
  const showAll = () => {
    setQuery('')
    writtenQuery.current = undefined
    setSearch({ q: undefined, grade: undefined, check: undefined, status: undefined })
  }

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const allShown = shown.length > 0 && shown.every((s) => selected.has(s.studentId))
  const selectedRows = students.filter((s) => selected.has(s.studentId))
  const open = search.sel ? students.find((s) => s.studentId === search.sel) ?? null : null
  const closeQuickLook = () => {
    const id = search.sel
    setSearch({ sel: undefined })
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-student-open="${id}"]`)?.focus())
  }
  const compact = !!open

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
  const listCount =
    data.total === null
      ? null
      : data.loading.roster
        ? t('school.students.loadingSome', { loaded: students.length, total: data.total })
        : shown.length === scope.inScope
          ? t('school.students.showingScopeAll', { total: scope.inScope, scope: scopeLabel })
          : t('school.students.showingScope', { shown: shown.length, total: scope.inScope, scope: scopeLabel })

  const marks = data.todayMarks
  const notMarked = marks ? Math.max(0, marks.total - marks.marked) : 0

  return (
    <div className="flex flex-col gap-4">
      <PulseBand
        label={t('school.students.heroLabel')}
        head={
          <>
            {data.yearLabel && <span>{t('school.students.year', { year: data.yearLabel })}</span>}
            {enrolled.total !== null && <span>· {t('school.students.gradeCount', { count: enrolledGrades })}</span>}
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
        <PulseSection
          tone="teal"
          label={t('school.students.hero.today')}
          value={marks ? String(marks.present) : '—'}
          unit={marks ? t('school.students.hero.todayUnit', { absent: marks.absent, late: marks.late }) : t('school.students.hero.noMarks')}
          caption={marks ? t('school.students.hero.notMarked', { n: notMarked, total: marks.total }) : undefined}
          action={
            <button type="button" className={GO} onClick={() => navigate({ to: '/classrooms', search: { tab: 'attendance' } as never })}>
              {t('school.students.hero.openAttendance')}
            </button>
          }
        >
          {marks && (
            <StackBar
              label={t('school.students.hero.todayBar', { marked: marks.marked, total: marks.total })}
              parts={[
                { value: marks.marked, tone: 'done' },
                { value: notMarked, tone: 'rest' },
              ]}
            />
          )}
        </PulseSection>
        <PulseSection tone="orange" label={t('school.students.hero.toCheck')} caption={flags.length ? t('school.students.hero.pickFlag') : t('school.students.hero.nothingToCheck')}>
          {flags.length > 0 && (
            <div role="group" aria-label={t('school.students.hero.checkFlags')} className="flex flex-wrap gap-2">
              {flags.map((c) => (
                <Flag key={c} tone={CHECK_TONE[c]} count={counts[c]} label={t(`school.students.check.${c}`, { pct: LOW_ATTENDANCE_THRESHOLD })} pressed={search.check === c} onClick={() => setSearch({ check: search.check === c ? undefined : c })} />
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
          placeholder={t('school.students.searchPlaceholder')}
          aria-label={t('school.students.searchLabel')}
          prefix={<Search className="h-4 w-4" aria-hidden="true" />}
          className="w-80"
        />
        <Select
          value={status}
          onChange={(v) => v && setSearch({ status: v === DEFAULT_STUDENT_STATUS ? undefined : (v as StudentsModuleSearch['status']) })}
          aria-label={t('school.students.statusLabel')}
          options={STATUS_FILTERS.map((value) => ({ value, label: t(`school.students.status.${value}`) }))}
          className="w-48"
        />
        <span className="flex-1" />
        <div role="group" aria-label={t('school.students.groupLabel')} className="inline-flex gap-0.5 rounded-xl bg-[rgb(var(--background-tertiary))] p-1">
          <button type="button" aria-pressed={search.group !== 'family'} onClick={() => setSearch({ group: undefined })} className={seg(search.group !== 'family')}>
            {t('school.students.byGrade')}
          </button>
          <button type="button" aria-pressed={search.group === 'family'} onClick={() => setSearch({ group: 'family' })} className={seg(search.group === 'family')}>
            {t('school.students.byFamily')}
          </button>
        </div>
        <Button variant="outline" onClick={() => exportRows(shown)} disabled={shown.length === 0}>
          <Download className="h-4 w-4" aria-hidden="true" />
          {t('school.students.export')}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {gradeChips.length > 1 && (
          <div role="group" aria-label={t('school.students.gradeFilter')} className="flex flex-wrap gap-1.5">
            <button type="button" aria-pressed={!search.grade} onClick={() => setSearch({ grade: undefined })} className={chip(!search.grade)}>
              <b className="font-semibold tabular-nums">{anyGrade.length}</b> {t(`school.students.allChip.${status}`)}
            </button>
            {gradeChips.map((c) => (
              <button key={c.grade} type="button" aria-pressed={search.grade === c.grade} onClick={() => setSearch({ grade: search.grade === c.grade ? undefined : c.grade })} className={chip(search.grade === c.grade)}>
                {gradeName(c.grade, t)} <b className="font-semibold tabular-nums">{c.count}</b>
              </button>
            ))}
          </div>
        )}
        <span className="flex-1" />
        <span className="text-sm text-[rgb(var(--text-secondary))]">
          <span aria-live="polite">{listCount}</span>
          {listCount && <span className="text-[rgb(var(--text-tertiary))]"> · {t('school.students.recordsNote')}</span>}
        </span>
        {filterOn && (
          <Button variant="ghost" size="sm" onClick={showAll}>
            {t('school.students.showAll')}
          </Button>
        )}
      </div>

      {data.rosterError != null && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-[rgb(var(--state-danger-border))] bg-[rgb(var(--state-danger-bg))] px-4 py-3 text-sm text-[rgb(var(--text-primary))]">
          <span className="min-w-0 flex-1">{t('school.students.listFailed')}</span>
          <Button variant="outline" size="sm" onClick={data.retryRoster}>
            {t('school.students.retry')}
          </Button>
        </div>
      )}

      {students.length > 0 && <ColourKey t={t} showRate={data.attendanceOn} />}

      {selected.size > 0 && (
        <div role="status" aria-live="polite" className="flex flex-wrap items-center gap-2.5 rounded-xl bg-[rgb(var(--tint-soft))] px-4 py-2.5 font-semibold text-[rgb(var(--tint-ink))]">
          <span>{t('school.students.selectedCount', { count: selected.size })}</span>
          <span className="flex-1" />
          <Button variant="outline" size="sm" onClick={() => backendPending(t('school.students.messageGuardians'), ['POST /messages · classroom teachers, guardians of absent students'], { everyClick: true })}>
            {t('school.students.messageGuardians')}
          </Button>
          {schedPerms.edit && data.sections.length > 0 && (
            <Menu as="div" className="relative">
              <MenuButton className="inline-flex h-8 items-center rounded-lg border border-[rgb(var(--border-primary)/0.5)] bg-[rgb(var(--background-secondary))] px-3 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]">
                {t('school.students.putInClassroom')}
              </MenuButton>
              <MenuItems anchor="bottom end" className="z-50 flex max-h-72 min-w-56 flex-col gap-0.5 overflow-y-auto rounded-xl bg-[rgb(var(--background-secondary))] p-1.5 shadow-lg ring-1 ring-[rgb(var(--border-primary)/0.3)] focus:outline-none">
                {data.sections.map((c) => (
                  <MenuItem key={c.sectionId}>
                    <button
                      type="button"
                      onClick={() => navigate({ to: '/classrooms/$sectionId', params: { sectionId: c.sectionId }, search: { tab: 'people', mode: 'add' } as never })}
                      className="flex h-9 items-center rounded-lg px-2.5 text-left text-sm text-[rgb(var(--text-primary))] data-[focus]:bg-[rgb(var(--background-tertiary))]"
                    >
                      {c.title}
                    </button>
                  </MenuItem>
                ))}
              </MenuItems>
            </Menu>
          )}
          <Button variant="outline" size="sm" onClick={() => exportRows(selectedRows)}>
            {t('school.students.exportThese')}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
            {t('school.students.clear')}
          </Button>
        </div>
      )}

      {search.check === 'duplicate' && (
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

      {data.loading.roster && students.length === 0 ? (
        <div className="h-96 animate-pulse rounded-2xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
      ) : students.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.5)] px-6 py-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]" aria-hidden="true">
            <Users className="h-6 w-6" />
          </span>
          <p className="font-semibold text-[rgb(var(--text-primary))]">{t(perms.create ? 'school.students.emptyTitle' : 'school.students.emptyTitleOwn')}</p>
          <p className="max-w-md text-sm text-[rgb(var(--text-secondary))]">{t(perms.create ? 'school.students.emptyBody' : 'school.students.emptyBodyOwn')}</p>
        </div>
      ) : shown.length === 0 ? (
        <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('school.students.noMatch')}</p>
      ) : (
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
        <div className="min-w-0 flex-1 overflow-x-auto rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
          <Table className="w-full border-collapse text-sm" aria-label={t('school.students.listLabel')}>
            <TableHeader>
              <TableRow className="bg-[rgb(var(--background-primary))] text-left text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
                <TableHead scope="col" className="w-10 py-2.5 pl-4">
                  <Checkbox size="sm" checked={allShown} indeterminate={!allShown && shown.some((s) => selected.has(s.studentId))} onChange={() => setSelected(allShown ? new Set() : new Set(shown.map((s) => s.studentId)))} aria-label={t('school.students.selectAllShown')} />
                </TableHead>
                <TableHead scope="col" className="px-3 py-2.5">{t('school.students.col.student')}</TableHead>
                {!compact && <TableHead scope="col" className={cn('px-3 py-2.5', TABLET_HIDDEN)}>{t('school.students.col.classrooms')}</TableHead>}
                <TableHead scope="col" className="px-3 py-2.5">{t('school.students.col.guardian')}</TableHead>
                {!compact && <TableHead scope="col" className={cn('px-3 py-2.5', TABLET_HIDDEN)}>{t('school.students.col.family')}</TableHead>}
                {!compact && data.attendanceOn && <TableHead scope="col" className="px-3 py-2.5">{t('school.students.col.attendance')}</TableHead>}
                <TableHead scope="col" className="px-3 py-2.5">{t('school.students.col.status')}</TableHead>
                <TableHead scope="col" className="px-3 py-2.5"><span className="sr-only">{t('school.students.col.open')}</span></TableHead>
              </TableRow>
            </TableHeader>
            {paged.groups.map((g) => (
              <TableBody key={g.key}>
                <TableRow className="border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--tint-soft)/0.3)]">
                  <TableHead scope="rowgroup" colSpan={compact ? 5 : data.attendanceOn ? 8 : 7} className="px-4 py-2 text-left text-sm font-semibold text-[rgb(var(--text-primary))]">
                    {g.kind === 'grade' ? gradeName(g.key, t) : g.label ?? t('school.students.notLinked')}{' '}
                    <span className="font-medium text-[rgb(var(--text-tertiary))]">· {t('school.students.studentCount', { count: g.count })}</span>
                  </TableHead>
                </TableRow>
                {g.students.map((s) => (
                  <Row
                    key={s.studentId}
                    s={s}
                    t={t}
                    checks={checksOf(s)}
                    rate={rates.get(s.studentId)}
                    showRate={data.attendanceOn}
                    rooms={classrooms ? classrooms.get(s.studentId) ?? 0 : null}
                    siblings={siblingsOf(s)}
                    readmitted={data.duplicates.get(s.studentId)?.readmitted ?? false}
                    compact={compact}
                    selected={selected.has(s.studentId)}
                    open={open?.studentId === s.studentId}
                    onToggle={() => toggle(s.studentId)}
                    onOpen={() => setSearch({ sel: search.sel === s.studentId ? undefined : s.studentId })}
                  />
                ))}
              </TableBody>
            ))}
          </Table>
          {paged.total > STUDENTS_PAGE_SIZE && (
            <Pager
              className="border-t border-[rgb(var(--border-secondary))] px-4 py-3"
              page={paged.page}
              pages={paged.pages}
              from={paged.from}
              to={paged.to}
              total={paged.total}
              size={STUDENTS_PAGE_SIZE}
              onPage={setPage}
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
        {open && (
          <div className="order-first xl:sticky xl:top-4 xl:order-none xl:w-96 xl:flex-none">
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
              onClose={closeQuickLook}
            />
          </div>
        )}
        </div>
      )}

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

type Translate = (key: string, values?: Record<string, unknown>) => string

function Row({
  s,
  t,
  checks,
  rate,
  showRate,
  rooms,
  siblings,
  readmitted,
  compact,
  selected,
  open,
  onToggle,
  onOpen,
}: {
  s: StudentResponseDto
  t: Translate
  checks: readonly StudentCheck[]
  rate: number | undefined
  showRate: boolean
  rooms: number | null
  siblings: number
  readmitted: boolean
  compact: boolean
  selected: boolean
  open: boolean
  onToggle: () => void
  onOpen: () => void
}) {
  const group = statusGroup(s.status)
  const band = attendanceBand(rate)
  const flag = checks.includes('duplicate') ? (readmitted ? 'readmitted' : 'duplicate') : checks.includes('test') ? 'test' : null
  const name = s.fullName || `${s.firstName} ${s.lastName}`
  return (
    <TableRow className={cn('border-t border-[rgb(var(--border-secondary))] hover:bg-[rgb(var(--background-primary))]', (open || selected) && 'bg-[rgb(var(--tint-soft)/0.5)]')}>
      <TableCell className="w-10 py-2.5 pl-4">
        <Checkbox size="sm" checked={selected} onChange={onToggle} aria-label={t('school.students.select', { name })} />
      </TableCell>
      <TableCell className="px-3 py-2.5">
        <span className={cn('flex min-w-0 items-center gap-3', compact ? 'max-w-56' : 'max-w-xs')}>
          <UserAvatar userName={name} size="sm" />
          <span className="flex min-w-0 flex-col">
            <Link
              to="/students/$studentId"
              params={{ studentId: s.studentId }}
              search={{} as never}
              className="truncate rounded font-semibold text-[rgb(var(--text-primary))] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
            >
              {name}
            </Link>
            <span className="flex min-w-0 items-center gap-2 text-xs">
              {s.studentNumber && <span className="truncate font-mono text-[rgb(var(--text-tertiary))]">{s.studentNumber}</span>}
              {flag && <span className="whitespace-nowrap font-semibold text-[rgb(var(--state-warning-fg))]">{t(`school.students.flag.${flag}`)}</span>}
            </span>
          </span>
        </span>
      </TableCell>
      {!compact && <TableCell className={cn('px-3 py-2.5', TABLET_HIDDEN)}>
        {rooms === null ? (
          <span className="text-[rgb(var(--text-tertiary))]">…</span>
        ) : rooms === 0 ? (
          <span className="text-[rgb(var(--text-tertiary))]">{group === 'active' ? t('school.students.noClassroom') : '—'}</span>
        ) : (
          <span className="text-[rgb(var(--text-primary))]">{t('school.students.classroomCount', { count: rooms })}</span>
        )}
      </TableCell>}
      <TableCell className="px-3 py-2.5"><GuardianCell guardians={s.guardians} /></TableCell>
      {!compact && <TableCell className={cn('px-3 py-2.5', TABLET_HIDDEN)}>
        {siblings > 0 && (
          <span className="inline-flex h-6 items-center rounded-full bg-[rgb(var(--tint-soft))] px-2.5 text-xs font-bold text-[rgb(var(--tint-ink))]">
            {t('school.students.siblingCount', { count: siblings })}
          </span>
        )}
      </TableCell>}
      {!compact && showRate && <TableCell className="px-3 py-2.5">
        <span className="flex min-w-28 items-center gap-2">
          {/* No recorded day: "—" and no bar, so it never reads as 0 % (S1-04). */}
          {rate === undefined ? (
            <span className="flex-1" aria-hidden="true" />
          ) : (
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]" aria-hidden="true">
              <span className={cn('block h-full rounded-full', BAND_FILL[band])} style={{ width: `${Math.min(100, rate)}%` }} />
            </span>
          )}
          <b className="w-10 text-right text-xs font-semibold tabular-nums text-[rgb(var(--text-secondary))]">{rate === undefined ? '—' : `${Math.round(rate)}%`}</b>
        </span>
      </TableCell>}
      <TableCell className="px-3 py-2.5">
        <StudentStatusBadge group={group} t={t} />
      </TableCell>
      <TableCell className="px-3 py-2.5 text-right">
        <button
          type="button"
          onClick={onOpen}
          data-student-open={s.studentId}
          aria-expanded={open}
          aria-controls={open ? 'student-quick-look' : undefined}
          aria-label={t('school.students.quickLookAt', { name })}
          className={ICON_BUTTON}
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </TableCell>
    </TableRow>
  )
}

function ColourKey({ t, showRate }: { t: Translate; showRate: boolean }) {
  const k = 'font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
  return (
    <div role="group" aria-label={t('school.key.label')} className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[rgb(var(--text-secondary))]">
      {showRate && <span className="flex flex-wrap items-center gap-2.5">
        <span className={k}>{t('school.students.col.attendance')}</span>
        {(['good', 'low'] as const).map((b) => (
          <span key={b} className="inline-flex items-center gap-1.5">
            <i className={cn('block h-1.5 w-4 rounded-full', BAND_FILL[b])} aria-hidden="true" />
            {t(`school.students.band.${b}`, { pct: LOW_ATTENDANCE_THRESHOLD })}
          </span>
        ))}
      </span>}
      <span className="flex flex-wrap items-center gap-1.5">
        <span className={k}>{t('school.students.col.status')}</span>
        {(['active', 'pending', 'left'] as const).map((g) => (
          <StudentStatusBadge key={g} group={g} t={t} />
        ))}
      </span>
    </div>
  )
}
