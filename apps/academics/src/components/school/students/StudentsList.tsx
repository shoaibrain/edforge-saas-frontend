import { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Upload, UserPlus } from 'lucide-react'
import {
  Button,
  DataTable,
  Figure,
  MobilePageFrame,
  PageHeader,
  PageShell,
  NoAccess,
  TableBeside,
  useBreakpoint,
  cn,
  focusRing,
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
  type SheetChoice,
} from '@edforge/ui'
import { csvCell } from '@edforge/ui/csv'
import { schoolLine } from '@edforge/config/school-line'
import { ABACContext, usePermission, useResourcePermissions } from '@edforge/abac'
import { isRefusal, readApiError } from '@edforge/api-client/errors'
import { useAcademicsI18n } from '../../../lib/i18n'
import { downloadCsv } from '../../../lib/school/classrooms'
import { normalizeName, statusGroup } from '../../../lib/school/students'
import { classCode, inPreset, studentsPersona, type ClassSection, type StudentsPreset } from '../../../lib/school/students-list'
import { defaultKeep } from '../../../lib/school/merge'
import { sortGradeCodes } from '../../../schemas/course.form'
import { useDownloadRosterPdf } from '../../../hooks/useSections'
import { gradeName } from '../curriculum/labels'
import { MergePreviewDialog, type MergeStudent } from './MergePreviewDialog'
import { MoveClassDialog } from './MoveClassDialog'
import { StudentQuickLook } from './StudentQuickLook'
import { OfflineLine, StudentsEmpty, StudentsError } from './StudentsStates'
import { studentsSheet } from './students-sheet'
import { useStudentsList, type StudentRow } from './useStudentsList'

const numeric = (g: string) => /^\d+$/.test(g)

export function StudentsList({ schoolId }: { schoolId: string }) {
  const { t, formatNumber } = useAcademicsI18n()
  const navigate = useNavigate()
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  // An iPad, as the approved frame means it: a tablet width, or a touch screen of any width (iPad 1180 sideways).
  const breakpoint = useBreakpoint()
  const ipad = !phone && (breakpoint === 'tablet' || touch)
  const online = useOnlineStatus()
  const raw = useSearch({ strict: false }) as Record<string, unknown>
  const user = useContext(ABACContext)?.user
  const persona = studentsPersona(user, schoolId)
  const perms = useResourcePermissions('students')
  const canMove = usePermission('edit', 'scheduling', schoolId)
  const canFinance = usePermission('view', 'billing', schoolId)
  const data = useStudentsList(schoolId)

  const shortGrade = useCallback((g: string) => (numeric(g) ? formatNumber(Number(g)) : gradeName(g, t)), [formatNumber, t])
  const nameOfSection = useCallback(
    (s: Pick<ClassSection, 'grade' | 'letter'>) => classCode(s.grade, s, data.perGrade, { gradeName: (g) => gradeName(g, t), short: shortGrade, section: (grade, letter) => t('phoneLists.classes.section', { grade, letter }) }),
    [data.perGrade, shortGrade, t],
  )
  // The Class column's code as the approved frame writes it: "7 B", "5" for a grade's only section, "LKG".
  const classOf = useCallback(
    (r: StudentRow) => classCode(r.grade, r.section, data.perGrade, { gradeName: (g) => (numeric(g) ? shortGrade(g) : gradeName(g, t)), short: shortGrade, section: (grade, letter) => t('phoneLists.classes.section', { grade, letter }) }),
    [data.perGrade, shortGrade, t],
  )
  const presetName = useCallback((s: Pick<ClassSection, 'grade' | 'letter'>) => (s.letter && (data.perGrade.get(s.grade) ?? 0) > 1 ? `${gradeName(s.grade, t)} ${s.letter}` : gradeName(s.grade, t)), [data.perGrade, t])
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
  const rosterPdf = useDownloadRosterPdf()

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
  const printList = useCallback(
    (rows: readonly StudentRow[]) => {
      const section = rows[0]?.section
      if (!section) return
      rosterPdf.mutate(
        { sectionId: section.sectionId, schoolId, query: { students: rows.map((r) => r.id) }, fileName: `${nameOfSection(section)}.pdf` },
        { onError: () => toast.error(t('studentsList.printFailed')) },
      )
    },
    [rosterPdf, schoolId, nameOfSection, t],
  )

  const sheet = useMemo(
    () =>
      studentsSheet(persona ?? 'librarian', {
        t,
        formatNumber,
        classOf,
        classNameOf,
        wide: !phone && !ipad,
        attendanceOn: data.attendanceOn,
        grades,
        classes,
        canMove,
        onMove: (rows) => setMoving(rows),
        onExport: exportRows,
        onPrintList: printList,
      }),
    [persona, t, formatNumber, classOf, classNameOf, phone, ipad, data.attendanceOn, grades, classes, canMove, exportRows, printList],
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
  const rows = useMemo(
    () => searched.filter((r) => (!preset ? true : teacher ? r.section?.sectionId === preset : inPreset({ status: r.student.status, review: r.review, leftThisYear: r.leftThisYear, attendance: r.attendance }, preset as StudentsPreset))),
    [searched, preset, teacher],
  )
  const counts = useMemo(() => {
    const out: Record<string, number> = { '': searched.length }
    if (teacher) for (const s of teacherSections) out[s.sectionId] = searched.filter((r) => r.section?.sectionId === s.sectionId).length
    else
      for (const p of ['active', 'review', 'left', 'absent'] as const) {
        if (p === 'left' && searched.some((r) => r.leftThisYear === null && statusGroup(r.student.status) === 'left')) continue
        out[p] = searched.filter((r) => inPreset({ status: r.student.status, review: r.review, leftThisYear: r.leftThisYear, attendance: r.attendance }, p)).length
      }
    return out
  }, [searched, teacher, teacherSections])

  const selecting = phone && raw.selecting === '1'
  const setSelecting = (on: boolean) => go({ selecting: on ? '1' : undefined } as ListSearch)
  const selection = useListSelection({ pageIds: useMemo(() => rows.map((r) => r.id), [rows]), allIds: useMemo(() => rows.map((r) => r.id), [rows]), phone: selecting, resetKey: JSON.stringify(listQueryKey(url.query)) })
  const [view, keepView] = useTableView('academics.students', raw.view === 'cards' ? 'cards' : raw.view === 'list' ? 'list' : undefined)

  const openId = url.query.sel
  const openRow = openId ? data.rows.find((r) => r.id === openId) : undefined
  const recordHref = (id: string) => `/academics/students/${id}`
  const toRecord = (id: string) => void navigate({ to: '/students/$studentId', params: { studentId: id } as never })
  const closeOpen = () => {
    const id = openId
    url.select(undefined)
    if (id) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus())
  }
  const mergeWith = (r: StudentRow) => {
    const other = r.duplicateOf ? data.rows.find((x) => x.id === r.duplicateOf) : undefined
    if (!other || !perms.delete) return undefined
    const pair: [MergeStudent, MergeStudent] = [r.student, other.student]
    return () => setMerging({ students: pair, keep: defaultKeep(pair) })
  }

  const err = data.error
  const offline = !online || (err != null && readApiError(err).status === undefined)
  const denied = !perms.view || !persona || (isRefusal(err) && data.rows.length === 0)
  const total = data.rows.length
  const state: ListStateKind | null = data.loading && total === 0 ? 'loading' : rows.length === 0 && total > 0 ? 'filtered' : null
  const empty = !data.loading && err == null && total === 0
  const myClasses = teacherSections.length
  const count = Math.max(total, data.total ?? 0)
  // The school's figure is its enrolled students (the approved screen, L-15): a student who left is not counted, so it waits for every page.
  const complete = data.total === null || total >= data.total
  const enrolled = complete ? data.rows.filter((r) => statusGroup(r.student.status) === 'active').length : null
  // A list that couldn't load has no count: "0 students" would claim the school has none.
  const failed = err != null && total === 0
  const sub = empty || failed
    ? data.termName ?? undefined
    : data.loading && total === 0
      ? undefined
      : teacher
        ? t('studentsList.teacherSub', { count: myClasses, n: formatNumber(count), classes: formatNumber(myClasses) })
        : enrolled === null
          ? data.termName ?? undefined
          : data.termName
            ? t('studentsList.sub', { count: enrolled, n: formatNumber(enrolled), term: data.termName })
            : t('studentsList.subNoTerm', { count: enrolled, n: formatNumber(enrolled) })

  // The approved frame's error card stands alone: no head actions while the list couldn't load.
  const admit = perms.create && !empty && !denied && !failed
  const selectable = phone && !!sheet.bulk && sheet.bulk.length > 0 && total > 0
  const toImport = () => void navigate({ to: '/students/import' })
  const toAdmit = () => void navigate({ to: '/students/new', search: {} as never })
  // FS-7: the shell's top bar carries Admit (a phone: Admit, or Select; an iPad in the hand: Admit in its head at rest);
  // Import sits beside it only on a desktop, as the approved frame draws it. Where the bar shows them, the head leaves them out.
  const importHere = !phone && !touch
  const barActions: BarAction[] | null = admit
    ? [
        ...(importHere ? [{ label: t('studentsList.import'), icon: Upload, onPress: toImport }] : []),
        { label: t('studentsList.admit'), short: t('studentsList.admitShort'), kind: 'filled', icon: UserPlus, onPress: toAdmit },
      ]
    : selectable
      ? [{ label: selecting ? t('studentsList.done') : t('studentsList.select'), onPress: () => setSelecting(!selecting) }]
      : null
  const actionsInBar = usePageActions(barActions, { ipadAtRest: true })
  const actions = actionsInBar ? null : admit ? (
    <span className="flex items-center gap-2">
      {importHere && (
        <Link to="/students/import" className={cn('inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-tint-ink no-underline hover:bg-tint-soft', focusRing)}>
          <Upload className="h-4 w-4" aria-hidden="true" />
          {t('studentsList.import')}
        </Link>
      )}
      <Link to="/students/new" search={{} as never} className={cn('inline-flex min-h-10 touch:min-h-11 items-center gap-2 rounded-xl bg-tint px-4 text-sm font-semibold text-on-tint no-underline', focusRing)}>
        <UserPlus className="h-4 w-4" aria-hidden="true" />
        {phone ? t('studentsList.admitShort') : t('studentsList.admit')}
      </Link>
    </span>
  ) : selectable ? (
    <Button variant="ghost" onClick={() => setSelecting(!selecting)}>
      {selecting ? t('studentsList.done') : t('studentsList.select')}
    </Button>
  ) : null
  // Figure parity (S3-21): the school's enrolled students, read the same on every width.
  const subLine = sub && !teacher && enrolled !== null && !empty ? <Figure name="students" value={enrolled}>{sub}</Figure> : sub

  // The kit draws the school line under an iPad page's title (the shell draws it on a phone; never on a desktop).
  const SchoolLine = schoolLine()
  const time = data.updatedAt ? new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(data.updatedAt) : ''
  let body
  if (denied) body = <NoAccess level={2} title={t('studentsList.deny.title')} who={t('studentsList.deny.body')} />
  else if (err != null && total === 0)
    body = (
      <StudentsError
        offline={offline}
        title={offline ? t('studentsList.offlineTitle') : t('studentsList.errorTitle')}
        body={offline ? t('studentsList.offlineBody') : t('studentsList.errorBody')}
        retryLabel={t('studentsList.tryAgain')}
        onRetry={data.retry}
      />
    )
  else if (empty)
    body = (
      <StudentsEmpty
        columns={[t('studentsList.col.student'), t('studentsList.col.class'), t('studentsList.col.attendance'), t('studentsList.col.guardian')]}
        title={t('studentsList.emptyTitle')}
        body={t('studentsList.emptyBody')}
        actions={perms.create ? { importLabel: t('studentsList.importSheet'), importHref: '/academics/students/import', admitLabel: t('studentsList.admitOne'), admitHref: '/academics/students/new' } : undefined}
      />
    )
  else
    body = (
      <>
        {(offline || data.stale) && total > 0 && <OfflineLine>{t('studentsList.offlineLine', { time })}</OfflineLine>}
        <TableBeside
          kind="quick"
          side={
            openRow && !phone ? (
              <StudentQuickLook
                row={openRow}
                persona={persona!}
                t={t}
                formatNumber={formatNumber}
                classOf={classNameOf}
                onClose={closeOpen}
                onOpenRecord={() => toRecord(openRow.id)}
                recordHref={recordHref(openRow.id)}
                onMerge={mergeWith(openRow)}
                accountHref={canFinance ? `/finance/accounts/${openRow.id}` : undefined}
              />
            ) : undefined
          }
        >
          <DataTable
            sheet={sheet}
            rows={rows}
            url={url}
            counts={state === 'loading' ? undefined : counts}
            total={total}
            matching={rows.length}
            selection={selection}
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
            onRetry={data.retry}
            sortOnDevice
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
      <MobilePageFrame chrome="root" title={t('studentsList.title')}>
        {(sub || actions) && (
          <div className="-mt-5 flex items-center justify-between gap-3">
            <p className="m-0 text-phone-subhead leading-5 text-text-secondary">{subLine}</p>
            {actions}
          </div>
        )}
        {body}
        {dialogs}
      </MobilePageFrame>
    )

  return (
    <PageShell as="div" variant="dataTable" className="flex flex-col gap-4">
      <PageHeader
        title={t('studentsList.title')}
        description={
          SchoolLine && ipad ? (
            <>
              <span className="block">
                <SchoolLine />
              </span>
              {subLine}
            </>
          ) : (
            subLine
          )
        }
        actions={actions}
      />
      {body}
      {dialogs}
    </PageShell>
  )
}
