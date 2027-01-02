import { formatSchoolTime } from '@edforge/date-utils'
import { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { CircleCheck, Clock, Upload, UserPlus, Users, WifiOff } from 'lucide-react'
import {
  Button,
  DataTable,
  EmptyListShape,
  EmptyState,
  ErrorState,
  Figure,
  InlineAlert,
  MobilePageFrame,
  NoAccess,
  PageHero,
  TableBeside,
  listQueryKey,
  useIsPhone,
  useListSelection,
  useMediaQuery,
  useOnlineStatus,
  usePageActions,
  useTableUrlState,
  useTableView,
  type BarAction,
  type ListSearch,
  type ListStateKind,
  type RowGroup,
  type SheetChoice,
} from '@edforge/ui'
import { csvCell } from '@edforge/ui/csv'
import { ABACContext, usePermission, useResourcePermissions } from '@edforge/abac'
import { useDockPlace, useFramePage, type DockFind } from '@edforge/config/dock-place'
import { isRefusal, readApiError } from '@edforge/api-client/errors'
import { useAcademicsI18n } from '../../../lib/i18n'
import { saveFile } from '../../../lib/download'
import { studentIdCardsPdf } from '../../../services/id-card.service'
import { showErrorToast } from '../../../lib/requestIdToast'
import { downloadCsv } from '../../../lib/school/classrooms'
import { normalizeName, statusGroup } from '../../../lib/school/students'
import { callsAbsent, classCode, inPreset, isLeader, studentsPersona, type ClassSection, type PresetRow, type StudentsPreset } from '../../../lib/school/students-list'
import type { StudentsModuleSearch } from '../../../lib/school/students-search'
import { sortGradeCodes } from '../../../schemas/course.form'
import { gradeName } from '../curriculum/labels'
import { MergePreviewDialog, type MergeStudent } from './MergePreviewDialog'
import { MoveClassDialog } from './MoveClassDialog'
import { DuplicateQuickLook, StudentQuickLook } from './StudentQuickLook'
import { studentsSheet } from './students-sheet'
import { noWord } from '../../../lib/school/absent-today'
import { useMayPrintIdCards } from '../id-cards/useMayPrintIdCards'
import { useAbsentToday } from './useAbsentToday'
import { useAttendanceDue } from '../../../hooks/useAttendanceDue'
import { useStudentsList, type StudentPair, type StudentRow } from './useStudentsList'

const presetRow = (r: StudentRow): PresetRow => ({ status: r.student.status, review: r.review, leftThisYear: r.leftThisYear, attendance: r.attendance, joined: r.joined, duplicate: !!r.pair })

/** A To fix pair's head in the approved screen's words; reasons it draws no sentence for are listed. */
function pairHeading(p: StudentPair, anotherClass: boolean, t: (key: string) => string): string {
  const has = (x: (typeof p.reasons)[number]) => p.reasons.includes(x)
  if (has('name_dob_exact') && has('guardian_phone')) return t('studentsList.dup.group.sameParent')
  if (has('name_dob_exact') && anotherClass) return t('studentsList.dup.group.anotherClass')
  if (has('name_dob_similar') && has('guardian_phone')) return t('studentsList.dup.group.spelled')
  return p.reasons.map((x) => t(`studentsList.dup.reason.${x}`)).join(' · ')
}
const PRESETS: readonly StudentsPreset[] = ['review', 'new', 'left', 'today', 'absent', 'tofix']

const numeric = (g: string) => /^\d+$/.test(g)

export function StudentsList({ schoolId }: { schoolId: string }) {
  const { t, formatNumber, formatDate, i18n } = useAcademicsI18n()
  const navigate = useNavigate()
  const phone = useIsPhone()
  const wide = useMediaQuery('(min-width: 1280px)')
  // A tablet in the hand has the dock, as a phone does: the job is the dock's pill, never a head button (kit contextDock).
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const docked = phone || touch
  const online = useOnlineStatus()
  const search = useSearch({ strict: false }) as StudentsModuleSearch
  const raw = search as Record<string, unknown>
  const user = useContext(ABACContext)?.user
  const persona = studentsPersona(user, schoolId)
  const perms = useResourcePermissions('students')
  const canMove = usePermission('edit', 'scheduling', schoolId)
  const cards = useMayPrintIdCards(schoolId)
  const cardsOn = cards.on && cards.allowed
  const data = useStudentsList(schoolId)
  const calls = !!persona && callsAbsent(persona) && data.attendanceOn
  const absentView = calls && raw.show === 'today'
  // The quick look says who is out today too, on any view.
  // Nothing is read for the preset until it or a quick look is open: the list's request budget only goes down.
  const out = useAbsentToday(schoolId, data.yearId, { canRead: absentView || (calls && !!raw.sel), shown: absentView })

  const shortGrade = useCallback((g: string) => (numeric(g) ? formatNumber(Number(g)) : gradeName(g, t)), [formatNumber, t])
  // The server lists a teacher only their own classes, so it can't show that a grade has one section: a teacher always reads the letter.
  const perGrade = useMemo(() => (persona === 'teacher' ? new Map([...data.perGrade.keys()].map((g) => [g, 2])) : data.perGrade), [persona, data.perGrade])
  const nameOfSection = useCallback(
    (s: Pick<ClassSection, 'grade' | 'letter'>) => classCode(s.grade, s, perGrade, { gradeName: (g) => gradeName(g, t), short: shortGrade, section: (grade, letter) => t('phoneLists.classes.section', { grade, letter }) }),
    [perGrade, shortGrade, t],
  )
  // The Class column's code as the approved frame writes it: "7 B", "5" for a grade's only section, "LKG".
  const classOf = useCallback(
    (r: StudentRow) => classCode(r.grade, r.section, perGrade, { gradeName: (g) => (numeric(g) ? shortGrade(g) : gradeName(g, t)), short: shortGrade, section: (grade, letter) => t('phoneLists.classes.section', { grade, letter }) }),
    [perGrade, shortGrade, t],
  )
  const presetName = useCallback((s: Pick<ClassSection, 'grade' | 'letter'>) => (s.letter && (perGrade.get(s.grade) ?? 0) > 1 ? `${gradeName(s.grade, t)} ${s.letter}` : gradeName(s.grade, t)), [perGrade, t])
  const classNameOf = useCallback((r: StudentRow) => presetName({ grade: r.grade, letter: r.section?.letter ?? '' }), [presetName])

  const grades = useMemo<SheetChoice[]>(() => sortGradeCodes(data.rows.map((r) => r.grade)).map((g) => ({ value: g, label: gradeName(g, t) })), [data.rows, t])
  const teacherSections = useMemo(() => {
    const seen = new Map<string, ClassSection>()
    for (const r of data.rows) if (r.section) seen.set(r.section.sectionId, r.section)
    const order = sortGradeCodes([...seen.values()].map((s) => s.grade))
    return [...seen.values()].sort((a, b) => order.indexOf(a.grade) - order.indexOf(b.grade) || a.letter.localeCompare(b.letter))
  }, [data.rows])
  const classes = useMemo<SheetChoice[]>(() => teacherSections.map((s) => ({ value: s.sectionId, label: presetName(s) })), [teacherSections, presetName])

  const [moving, setMoving] = useState<readonly StudentRow[] | null>(null)
  const [merging, setMerging] = useState<{ students: [MergeStudent, MergeStudent]; keep: string } | null>(null)
  const formatDay = useCallback((day: string) => formatDate(new Date(`${day.slice(0, 10)}T12:00:00Z`), { month: 'short', day: 'numeric', timeZone: 'UTC' }), [formatDate])
  const formatBirth = useCallback((day: string) => formatDate(new Date(`${day.slice(0, 10)}T12:00:00Z`), { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }), [formatDate])
  const leader = !!persona && isLeader(persona)
  const toFix = leader ? data.pairs.length : 0

  const exportRows = useCallback(
    (rows: readonly StudentRow[]) => {
      const head = ['student', 'id', 'class', 'status', 'attendance'].map((k) => t(`studentsList.csv.${k}`))
      const lines = rows.map((r) =>
        [r.name, r.student.studentNumber ?? '', classOf(r), t(`studentsList.status.${statusGroup(r.student.status)}`), r.attendance?.rate == null ? '' : Math.round(r.attendance.rate)].map(csvCell).join(','),
      )
      downloadCsv([head.map(csvCell).join(','), ...lines].join('\n'), 'students.csv')
    },
    [classOf, t],
  )
  const printCards = useCallback(
    async (rows: readonly StudentRow[]) => {
      const sectionId = rows[0]?.section?.sectionId
      if (!sectionId) return
      try {
        saveFile(await studentIdCardsPdf({ schoolId, sectionId, studentIds: rows.map((r) => r.id), layout: 'sheet' }), 'id-cards.pdf')
      } catch (err) {
        showErrorToast(t('studentsList.cards.failed'), err)
      }
    },
    [schoolId, t],
  )
  const sheet = useMemo(
    () =>
      studentsSheet(persona ?? 'staff', {
        t,
        formatNumber,
        formatDay,
        classOf,
        classNameOf,
        wide: !phone && wide,
        attendanceOn: data.attendanceOn,
        toFix,
        grades,
        classes,
        canMove,
        // Read from the address: the sheet is built before the table's URL state reads it.
        toFixView: raw.show === 'tofix',
        absent: absentView ? (out.byStudent ?? new Map()) : null,
        onMove: (rows) => setMoving(rows),
        onExport: exportRows,
        ...(cardsOn && { onPrintCards: (rows: readonly StudentRow[]) => void printCards(rows) }),
      }),
    [persona, t, formatNumber, formatDay, classOf, classNameOf, phone, wide, data.attendanceOn, toFix, grades, classes, canMove, raw.show, absentView, out.byStudent, exportRows, cardsOn, printCards],
  )

  const go = useCallback((next: ListSearch) => void navigate({ to: '/students', search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true }), [navigate])
  const url = useTableUrlState(raw, go, sheet)

  const q = normalizeName(url.query.q ?? '')
  const grade = url.filter('grade')
  const preset = url.preset
  const { loadExits } = data
  useEffect(() => {
    if (preset === 'left') loadExits()
  }, [preset, loadExits])
  const searched = useMemo(
    () =>
      data.rows.filter((r) => {
        if (grade && r.grade !== grade) return false
        if (!q) return true
        const words = [r.name, r.student.studentNumber ?? '', ...(r.student.guardians ?? []).map((g) => `${g.firstName} ${g.lastName}`)].map(normalizeName).join(' | ')
        return words.includes(q)
      }),
    [data.rows, grade, q],
  )
  const teacher = persona === 'teacher'
  const pairOrder = useMemo(() => new Map(data.pairs.map((p, i) => [p.key, i])), [data.pairs])
  const rows = useMemo(() => {
    const shown = searched.filter((r) => (!preset ? true : teacher ? r.section?.sectionId === preset : inPreset({ ...presetRow(r), out: !!out.byStudent?.has(r.id) }, preset as StudentsPreset)))
    // To fix lists each pair together, the kept record first (DR-072 section 3).
    if (preset === 'tofix') shown.sort((a, b) => (pairOrder.get(a.pair!.key) ?? 0) - (pairOrder.get(b.pair!.key) ?? 0) || Number(b.pair!.kept) - Number(a.pair!.kept))
    // Those with no word from home come first: they are the calls to make. Who came in late comes last.
    if (preset === 'today') {
      const rank = (r: StudentRow) => { const a = out.byStudent!.get(r.id)!; return a.late ? 2 : noWord(a) ? 0 : 1 }
      shown.sort((a, b) => rank(a) - rank(b))
    }
    return shown
  }, [searched, preset, teacher, pairOrder, out.byStudent])
  const pairByKey = useMemo(() => new Map<string, StudentPair>(data.pairs.map((p) => [p.key, p])), [data.pairs])
  const groups = useMemo<RowGroup[] | undefined>(() => {
    if (preset === 'today' && out.byStudent) {
      const firstLate = rows.findIndex((r) => out.byStudent!.get(r.id)?.late)
      const absent = firstLate < 0 ? rows.length : firstLate
      const head = (at: number, label: string, n: number) => ({ at, label, sub: t('studentsList.out.students', { count: n, n: formatNumber(n) }) })
      return [
        ...(absent > 0 ? [head(0, t('studentsList.out.groupAbsent'), absent)] : []),
        ...(rows.length > absent ? [head(absent, t('studentsList.out.groupLate'), rows.length - absent)] : []),
      ]
    }
    if (preset !== 'tofix') return undefined
    const heads: RowGroup[] = []
    rows.forEach((r, at) => {
      if (at > 0 && rows[at - 1]!.pair?.key === r.pair?.key) return
      const p = r.pair ? pairByKey.get(r.pair.key) : undefined
      const other = rows[at + 1]?.section?.sectionId
      heads.push({ at, label: p ? pairHeading(p, !!r.section && !!other && r.section.sectionId !== other, t) : '' })
    })
    return heads
  }, [preset, rows, pairByKey, t, formatNumber, out.byStudent])
  const counts = useMemo(() => {
    // Every record counts until a pair is merged or dismissed: only some roles can read which records
    // pair up, and every role has to read the same totals.
    const out_: Record<string, number> = { '': searched.length }
    if (teacher) for (const s of teacherSections) out_[s.sectionId] = searched.filter((r) => r.section?.sectionId === s.sectionId).length
    else
      for (const p of PRESETS) {
        if (p === 'today') {
          if (out.byStudent) out_.today = searched.filter((r) => out.byStudent!.get(r.id)?.late === undefined && out.byStudent!.has(r.id)).length
          continue
        }
        if (p === 'left' && searched.some((r) => r.leftThisYear === null && statusGroup(r.student.status) === 'left')) continue
        out_[p] = p === 'tofix' ? new Set(searched.flatMap((r) => (r.pair ? [r.pair.key] : []))).size : searched.filter((r) => inPreset(presetRow(r), p)).length
      }
    return out_
  }, [searched, teacher, teacherSections, out.byStudent])

  const selecting = phone && search.selecting === '1'
  const setSelecting = (on: boolean) => go({ selecting: on ? '1' : undefined } as ListSearch)
  const selection = useListSelection({ pageIds: useMemo(() => rows.map((r) => r.id), [rows]), allIds: useMemo(() => rows.map((r) => r.id), [rows]), phone: selecting, resetKey: JSON.stringify(listQueryKey(url.query)) })
  const [view, keepView] = useTableView('academics.students', search.view)

  const openId = url.query.sel
  const openRow = openId ? data.rows.find((r) => r.id === openId) : undefined
  const recordHref = (id: string) => `/academics/students/${id}`
  const toRecord = (id: string) => void navigate({ to: '/students/$studentId', params: { studentId: id } as never })
  const closeOpen = () => {
    const id = openId
    url.select(undefined)
    if (id) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus())
  }
  const openPair = openRow?.pair && preset === 'tofix' ? pairByKey.get(openRow.pair.key) : undefined
  const mergePair = (p: StudentPair) => (leader && perms.delete ? () => setMerging({ students: p.students, keep: p.keptId }) : undefined)

  const err = data.error
  const offline = !online || (err != null && readApiError(err).status === undefined)
  const denied = !perms.view || !persona || (isRefusal(err) && data.rows.length === 0)
  const total = data.rows.length
  // Absent today with nobody to list says which kind of morning it is.
  const nobody = absentView && preset === 'today' && !q && !grade && out.byStudent?.size === 0
  const state: ListStateKind | null = (data.loading && total === 0) || (absentView && out.loading) ? 'loading' : absentView && out.failed ? 'error' : nobody ? 'empty' : rows.length === 0 && total > 0 ? 'filtered' : null
  const empty = !data.loading && err == null && total === 0
  const myClasses = teacherSections.length
  const count = Math.max(total, data.total ?? 0)
  // The school's figure is its enrolled students (the approved screen, L-15), the same count as Academics and Today.
  // All counts everyone listed, so when the two differ the line says which one this is.
  const complete = data.total === null || total >= data.total
  const enrolled = !complete ? null : data.enrolled === undefined ? data.rows.filter((r) => statusGroup(r.student.status) === 'active').length : data.enrolled
  const allEnrolled = enrolled === data.rows.length
  // A list that couldn't load has no count: "0 students" would claim the school has none.
  const failed = err != null && total === 0
  const sub = empty || failed
    ? data.termName ?? undefined
    : data.loading && total === 0
      ? undefined
      : teacher
        ? t('studentsList.teacherSub', { count: myClasses, students: t('studentsList.studentCount', { count, n: formatNumber(count) }), classes: formatNumber(myClasses) })
        : enrolled === null && complete
          ? data.termName ?? undefined
        : enrolled === null
          ? // Pages still on their way: say how far it is, so a search that misses is not read as "not here".
            t('studentsList.subLoading', { count: data.total ?? total, n: formatNumber(total), total: formatNumber(data.total ?? total) })
          : data.termName
            ? t(allEnrolled ? 'studentsList.sub' : 'studentsList.subEnrolled', { count: enrolled, n: formatNumber(enrolled), term: data.termName })
            : t(allEnrolled ? 'studentsList.subNoTerm' : 'studentsList.subEnrolledNoTerm', { count: enrolled, n: formatNumber(enrolled) })

  // The approved frame's error card stands alone: no head actions while the list couldn't load.
  // Admit a student is for whoever holds students:create (each school decides who); Import students sits beside it on a desktop.
  // The vice principal's Absent today is for calling, so it offers no admitting.
  const admit = perms.create && !empty && !denied && !failed && !(persona === 'vice-principal' && preset === 'today')
  const toImport = () => void navigate({ to: '/students/import' })
  const toAdmit = () => void navigate({ to: '/students/new', search: {} as never })
  const barActions: BarAction[] | null = admit && !docked
    ? [
        { label: t('studentsList.import'), icon: Upload, onPress: toImport },
        { label: t('studentsList.admit'), kind: 'filled', icon: UserPlus, onPress: toAdmit },
      ]
    : null
  usePageActions(barActions)
  const chosenPreset = [...(sheet.presets?.choices ?? []), ...(sheet.presets?.alert ? [sheet.presets.alert] : [])].find((c) => c.value === preset)?.label
  const find: DockFind | undefined =
    denied || empty || failed
      ? undefined
      : {
          placeholder: t('studentsList.search'),
          value: url.query.q ?? '',
          onChange: (value) => url.set({ q: value || undefined }),
          matches: data.loading && total === 0 ? undefined : rows.length,
          wider: chosenPreset && rows.length === 0 ? { label: chosenPreset, onPress: () => url.setPreset(undefined) } : undefined,
        }
  useDockPlace(docked ? { shape: 'list', kind: 'Student', searchLabel: find && t('studentsList.search'), find, jobs: admit ? { [t('studentsList.admit')]: { onPress: toAdmit, icon: UserPlus } } : undefined } : null)
  // Figure parity (S3-21): the school's enrolled students, read the same on every width.
  const subLine = sub && !teacher && enrolled !== null && !empty ? <Figure name="students" value={enrolled}>{sub}</Figure> : sub
  const unmarked = out.taken?.waiting ?? []
  const registers = useAttendanceDue(schoolId, unmarked.length > 0)
  // Before the first period ends, a class still to mark isn't late: it isn't listed.
  const waiting = registers.due ? unmarked : []
  const quiet = preset === 'today' ? rows.filter((r) => noWord(out.byStudent!.get(r.id)!)).length : 0
  const waitingNames = waiting.flatMap((id) => { const s = data.sections.get(id); return s ? [nameOfSection(s)] : [] })
  const absentLine =
    absentView && preset === 'today' && out.byStudent && (rows.length > 0 || waiting.length > 0 || out.lateOnSheets > 0) && !nobody ? (
      <p className="mb-3 text-sm text-text-secondary max-md:text-phone-footnote" aria-live="polite">
        {[
          quiet > 0 && t(rows.some((r) => out.byStudent!.get(r.id)?.unsure) ? 'studentsList.out.noReasonCount' : 'studentsList.out.noWord', { count: quiet, n: formatNumber(quiet) }),
          out.lateOnSheets > 0 && t('studentsList.out.sheetLate', { count: out.lateOnSheets, n: formatNumber(out.lateOnSheets) }),
          waiting.length > 0 &&
            (waitingNames.length === waiting.length && waiting.length <= 3
              ? t('studentsList.out.waiting', { count: waiting.length, classes: new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(waitingNames) })
              : t('studentsList.out.waitingMany', { count: waiting.length, n: formatNumber(waiting.length) })),
          out.readAt && t('studentsList.out.asOf', { time: formatSchoolTime(new Date(out.readAt), { language: i18n.language }) }),
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
    ) : null
  const morning = !out.taken || out.taken.due === 0 ? 'unread' : unmarked.length === out.taken.due && !out.taken.started ? 'early' : unmarked.length === 0 ? 'allIn' : 'soFar'
  const emptyKind = out.lateOnSheets > 0 ? 'late' : morning
  const emptyCount = emptyKind === 'late' ? out.lateOnSheets : out.taken?.due ?? 0
  const nobodyView = nobody ? (
    <EmptyState
      size="inline"
      icon={emptyKind === 'allIn' ? <CircleCheck /> : <Clock />}
      title={t(`studentsList.out.empty.${emptyKind}.title`, { count: emptyCount, n: formatNumber(emptyCount) })}
      description={t(`studentsList.out.empty.${emptyKind}.body`, { count: emptyCount, n: formatNumber(emptyCount) })}
    />
  ) : undefined
  const time = data.updatedAt ? formatSchoolTime(new Date(data.updatedAt), { language: i18n.language }) : ''
  let body
  if (denied) body = <NoAccess level={2} title={t('studentsList.deny.title')} who={t('studentsList.deny.body')} />
  else if (err != null && total === 0)
    body = (
      <ErrorState
        title={offline ? t('studentsList.offlineTitle') : t('studentsList.errorTitle')}
        description={offline ? t('studentsList.offlineBody') : t('studentsList.errorBody')}
        retryLabel={t('studentsList.tryAgain')}
        onRetry={data.retry}
      />
    )
  else if (empty)
    body = (
      <EmptyListShape columns={[t('studentsList.col.student'), t('studentsList.col.class'), t('studentsList.col.attendance'), t('studentsList.col.parent')]} label={t('studentsList.emptyTitle')}>
        {/* The frame's state card, on a phone too; inside the list's shape it sits 4px tighter. */}
        <EmptyState
          className="sm:pb-6 sm:pt-7"
          icon={<Users />}
          title={t('studentsList.emptyTitle')}
          description={t(!perms.create ? 'studentsList.emptyBodyReadOnly' : data.sections.size > 0 ? 'studentsList.emptyBody' : 'studentsList.emptyBodyNoClasses')}
          action={
            perms.create ? (
              // The frame keeps both on one line at 390px, past the card's padding.
              <span className="flex flex-wrap items-center justify-center gap-2 max-sm:-mx-3">
                <button type="button" className="ef-btn filled" onClick={toImport}>
                  <Upload aria-hidden="true" />
                  {t('studentsList.importSheet')}
                </button>
                <button type="button" className="ef-btn plain" onClick={toAdmit}>
                  {t('studentsList.admitOne')}
                </button>
              </span>
            ) : undefined
          }
        />
      </EmptyListShape>
    )
  else
    body = (
      <>
        {(offline || data.stale) && total > 0 && (
          <InlineAlert variant="neutral" icon={<WifiOff className="text-text-secondary" />} className="offline-line mb-4">
            {t('studentsList.offlineLine', { time })}
          </InlineAlert>
        )}
        {absentLine}
        <TableBeside
          kind="quick"
          side={
            openRow && !phone ? (
              openPair ? (
                <DuplicateQuickLook pair={openPair} t={t} gradeOf={(g) => gradeName(g, t)} formatBirth={formatBirth} onClose={closeOpen} onMerge={mergePair(openPair)} />
              ) : (
                <StudentQuickLook
                  row={openRow}
                  persona={persona!}
                  absence={out.byStudent?.get(openRow.id)}
                  formatDay={formatDay}
                  t={t}
                  formatNumber={formatNumber}
                  classOf={classNameOf}
                  onClose={closeOpen}
                  onOpenRecord={() => toRecord(openRow.id)}
                  recordHref={recordHref(openRow.id)}
                />
              )
            ) : undefined
          }
        >
          <DataTable
            sheet={sheet}
            rows={rows}
            url={url}
            counts={state === 'loading' || !complete ? undefined : counts}
            total={data.rows.length}
            matching={rows.length}
            selection={selection}
            groups={groups}
            openId={openRow ? openId : undefined}
            onOpen={(row) => (!row ? closeOpen() : phone ? toRecord(row.id) : url.toggle(row.id))}
            selecting={selecting}
            onSelecting={setSelecting}
            view={view}
            onView={(v) => {
              keepView(v)
              go({ view: undefined } as ListSearch)
            }}
            state={state}
            stateView={nobodyView}
            onRetry={absentView && out.failed ? out.retry : data.retry}
          />
        </TableBeside>
      </>
    )

  const dialogs = (
    <>
      {moving && <MoveClassDialog rows={moving} schoolId={schoolId} sections={data.sections} t={t} formatNumber={formatNumber} nameOf={nameOfSection} onClose={() => { setMoving(null); selection.clear() }} />}
      {merging && <MergePreviewDialog students={merging.students} keep={merging.keep} schoolId={schoolId} t={t} onClose={() => setMerging(null)} />}
    </>
  )

  if (phone)
    return (
      // A state card stands on the page's own ground: the frame doesn't paint it a second time.
      <MobilePageFrame chrome="root" title={t('studentsList.title')} state="ready" className={empty || failed || denied ? 'bg-transparent' : undefined}>
        {/* The line sits right under the school's name, as the frame's (kit `.lsub`). */}
        {sub && <p className="-mb-1.25 -mt-3 text-phone-subhead leading-5.5 text-text-secondary">{subLine}</p>}
        {body}
        {dialogs}
      </MobilePageFrame>
    )

  return (
    <div className="flex flex-col">
      <FrameMargins />
      <PageHero
        variant="page"
        className="md:pb-5"
        title={t('studentsList.title')}
        description={subLine}
        descriptionBelow
        menu={
          admit && !docked && (
            <span className="flex items-center gap-2">
              <Button variant="plain" onClick={toImport}>
                <Upload className="h-4 w-4" aria-hidden="true" />
                {t('studentsList.import')}
              </Button>
              <Button variant="filled" onClick={toAdmit}>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                {t('studentsList.admit')}
              </Button>
            </span>
          )
        }
      />
      {body}
      {dialogs}
    </div>
  )
}

/** The frame draws the kit's page margins around the list (kit `.page`) on a desktop and an iPad. */
function FrameMargins() {
  useFramePage()
  return null
}
