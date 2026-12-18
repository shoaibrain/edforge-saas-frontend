/**
 * Classes (/classrooms, AC-07, sheet S-2). Leads and the counsellor get one
 * table on the kit (FS-13/14) grouped by grade: Pre-primary, then Grade 1 to
 * 10, each heading its sections with a count line. A teacher gets a card per
 * class they teach instead.
 */
import { useCallback, useMemo } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Plus, WifiOff } from 'lucide-react'
import { useAcadFlag, useResourcePermissions } from '@edforge/abac'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { formatSchoolDate, localDigits } from '@edforge/date-utils'
import { csvCell } from '@edforge/ui/csv'
import {
  Button,
  Figure,
  DataTable,
  MobilePageFrame,
  PageHeader,
  PageShell,
  TableBeside,
  listQueryKey,
  useIsPhone,
  useListSelection,
  useOnlineStatus,
  usePageActions,
  useTableUrlState,
  useTableView,
  type ListSearch,
  type ListStateKind,
} from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useAttendanceReminders } from '../../../hooks/useAttendanceReminders'
import { useDownloadRosterPdf } from '../../../hooks/useSections'
import { rosterFileName } from '../../../lib/roster'
import { downloadCsv } from '../../../lib/school/classrooms'
import { classGroups, gradeRank, gradeWord, type ClassRow } from './classes-model'
import { classesSheet, matchesPreset } from './classes-sheet'
import { ClassQuickLook } from './ClassQuickLook'
import { ClassesDenied, ClassesEmpty, ClassesError, ClassesLoading } from './ClassesStates'
import { TeacherClasses, teacherCards, teacherSubtitle } from './TeacherClasses'
import { useClasses, type Classes } from './useClasses'

export function ClassesDeniedPage() {
  const { t } = useAcademicsI18n()
  return (
    <ClassesFrame title={t('classes.title')}>
      <ClassesDenied />
    </ClassesFrame>
  )
}

function ClassesFrame({ title, sub, action, children }: { title: string; sub?: string | null; action?: { label: string; short: string; onPress: () => void }; children: React.ReactNode }) {
  const phone = useIsPhone()
  // FS-7: the shell's top bar carries Add a section where it can; then the head leaves it out.
  const inBar = usePageActions(action ? [{ label: action.label, short: action.short, kind: 'filled', icon: Plus, onPress: action.onPress }] : null)
  const headAction = inBar ? undefined : action
  if (phone)
    return (
      <MobilePageFrame chrome="root" title={title}>
        {(sub || headAction) && (
          <div className="flex items-center justify-between gap-3">
            {sub ? <p className="m-0 text-phone-footnote leading-4.5 text-text-secondary">{sub}</p> : <span />}
            {headAction && (
              <Button size="sm" onClick={headAction.onPress}>
                {headAction.short}
              </Button>
            )}
          </div>
        )}
        {children}
      </MobilePageFrame>
    )
  return (
    <PageShell as="div" variant="dataTable" className="flex flex-col gap-4">
      <PageHeader
        title={title}
        description={sub ?? undefined}
        actions={
          headAction && (
            <Button onClick={headAction.onPress}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {headAction.label}
            </Button>
          )
        }
      />
      {children}
    </PageShell>
  )
}

export function ClassesPage() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const phone = useIsPhone()
  const c = useClasses()
  const { data, rows, persona, num } = c
  const sched = useResourcePermissions('scheduling')
  const cards = useMemo(() => (persona === 'teacher' ? teacherCards(c) : []), [persona, c])

  const loading = data.loading || (persona === 'teacher' && data.staffLoading)
  const empty = !loading && !data.error && rows.length === 0 && persona !== 'teacher'
  const addSection = () => void navigate({ to: '/classrooms/create' })
  const title = persona === 'teacher' ? t('classes.teacherTitle') : t('classes.title')
  const sub = persona === 'teacher' ? teacherSubtitle(cards, t, num) || null : c.termName
  const action = persona === 'lead' && sched.create && !empty && !data.error ? { label: t('classes.addSection'), short: t('classes.addSectionShort'), onPress: addSection } : undefined

  return (
    <ClassesFrame title={title} sub={sub} action={action}>
      {loading ? (
        <ClassesLoading phone={phone} />
      ) : data.error ? (
        <ClassesError onRetry={data.retry} />
      ) : persona === 'teacher' ? (
        <TeacherClasses c={c} />
      ) : empty ? (
        <ClassesEmpty
          columns={[t('classes.col.class'), t('classes.col.teacher'), t('classes.col.students'), t('classes.col.today')]}
          rows={['NUR', '1', '2'].map((g) => gradeWord(g, t, c.digits))}
          onAdd={sched.create ? addSection : undefined}
        />
      ) : (
        <ClassesTable c={c} />
      )}
    </ClassesFrame>
  )
}

function ClassesTable({ c }: { c: Classes }) {
  const { t, formatDate, i18n } = useAcademicsI18n()
  const language = i18n.language
  const navigate = useNavigate()
  const phone = useIsPhone()
  const online = useOnlineStatus()
  const raw = useSearch({ strict: false }) as Record<string, unknown>
  const { data, rows, persona, num, digits } = c
  const counselor = persona === 'counselor'
  const sched = useResourcePermissions('scheduling')
  const remindOn = useAcadFlag('acadStaffReminders') && persona === 'lead'
  const reminders = useAttendanceReminders(data.schoolId)
  const rosterPdf = useDownloadRosterPdf()

  const asOf = data.dayReadAt ? localDigits(formatDate(new Date(data.dayReadAt), { hour: 'numeric', minute: '2-digit' }), language) : null

  const remind = useCallback(
    (targets: readonly ClassRow[]) => {
      if (targets.length === 0) return
      reminders.mutate(
        { sectionIds: targets.map((r) => r.id), date: data.today, text: { subject: t('school.classrooms.remind.subject'), body: t('school.classrooms.remind.body') } },
        {
          onSuccess: (r) => {
            if (r.sent > 0) toast.success(t('school.classrooms.remind.sent', { count: r.sent }))
            if (r.limited > 0) toast.info(t('school.classrooms.remind.limited', { count: r.limited }))
            if (r.forbidden) toast.error(t('school.classrooms.remind.leaderOnly'))
            if (r.failed > 0) toast.error(t('school.classrooms.remind.failed', { count: r.failed }))
          },
        },
      )
    },
    [reminders, data.today, t],
  )
  const print = useCallback(
    async (targets: readonly ClassRow[]) => {
      const calendar = getSchoolContext().resolvedSettings?.calendarSystem
      const fileDay = calendar === 'bikram_sambat' ? formatSchoolDate(data.today, 'numeric', { calendar }) : data.today
      let failed = 0
      for (const r of targets) {
        try {
          await rosterPdf.mutateAsync({ sectionId: r.id, schoolId: data.schoolId, fileName: rosterFileName(r.name, fileDay), query: { include: ['studentId', 'grade'], order: 'name', printedOn: data.today } })
        } catch {
          failed += 1
        }
      }
      if (failed > 0) toast.error(t('school.classrooms.rosterPdfsFailed', { count: failed, total: targets.length }))
    },
    [rosterPdf, data.schoolId, data.today, t],
  )
  const exportRows = useCallback(
    (targets: readonly ClassRow[]) => {
      const head = [t('classes.csv.class'), t('classes.csv.teacher'), t('classes.csv.students'), t('classes.csv.capacity'), t('classes.csv.room'), ...(counselor ? [] : [t('classes.csv.today')])]
      const today = (r: ClassRow) => (r.today === 'notTaken' ? t('classes.notMarked') : r.today === 'taken' ? (r.present !== undefined ? `${r.present}/${r.students}` : t('classes.marked')) : '')
      const lines = [head, ...targets.map((r) => [r.name, r.teacherName ?? t('classes.noTeacher'), r.students, r.capacity ?? '', r.room ?? '', ...(counselor ? [] : [today(r)])])]
      downloadCsv(lines.map((l) => l.map(csvCell).join(',')).join('\r\n') + '\r\n', `${t('classes.csv.file')}-${data.today}.csv`)
    },
    [t, counselor, data.today],
  )

  const grades = useMemo(() => {
    const codes = [...new Set(rows.map((r) => r.grade).filter(Boolean))].sort((a, b) => gradeRank(a) - gradeRank(b))
    return codes.map((g) => ({ value: g, label: gradeWord(g, t, digits) }))
  }, [rows, t, digits])
  const noTeacher = rows.filter((r) => !r.teacherName).length
  const dayKnown = data.dayKnown && data.schoolDay
  const sheet = useMemo(
    () => classesSheet({ t, num, counselor, grades, noTeacher, dayKnown, canRemind: remindOn, onRemind: remind, onPrint: (r) => void print(r), onExport: exportRows }),
    [t, num, counselor, grades, noTeacher, dayKnown, remindOn, remind, print, exportRows],
  )

  const go = useCallback((next: ListSearch) => void navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true }), [navigate])
  const url = useTableUrlState(raw, go, sheet)
  const q = url.query.q?.trim().toLowerCase()
  const grade = url.filter('grade')
  const narrowed = useMemo(
    () => rows.filter((r) => (!grade || r.grade === grade) && (!q || r.code.toLowerCase().includes(q) || r.name.toLowerCase().includes(q) || (r.teacherName ?? '').toLowerCase().includes(q))),
    [rows, grade, q],
  )
  const shown = useMemo(() => narrowed.filter((r) => matchesPreset(r, url.preset)), [narrowed, url.preset])
  const counts = useMemo(
    () => ({ '': narrowed.length, marked: narrowed.filter((r) => matchesPreset(r, 'marked')).length, not: narrowed.filter((r) => matchesPreset(r, 'not')).length, noteacher: narrowed.filter((r) => matchesPreset(r, 'noteacher')).length }),
    [narrowed],
  )
  const groups = useMemo(() => classGroups(shown, rows, t, num, digits, !counselor), [shown, rows, t, num, digits, counselor])

  const selection = useListSelection({ pageIds: shown.map(sheet.rowId), total: shown.length, resetKey: JSON.stringify(listQueryKey(url.query)) })
  const [view, keepView] = useTableView('academics.classes', raw.view === 'cards' ? 'cards' : undefined)
  const openId = typeof raw.open === 'string' ? raw.open : undefined
  const openRow = openId ? rows.find((r) => r.id === openId) : undefined
  const openClass = (r: ClassRow) => void navigate({ to: '/classrooms/$sectionId', params: { sectionId: r.id } })
  const close = () => {
    go({ open: undefined } as ListSearch)
    if (openId) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${openId}"]`)?.focus())
  }
  const state: ListStateKind | null = shown.length === 0 ? 'filtered' : null

  const notMarked = rows.filter((r) => r.today === 'notTaken').length
  const due = rows.filter((r) => r.today !== null).length
  // Enrolled students, as Students counts them: a classroom's enrolment can still hold a leaver.
  const students = data.enrolled
  const gradeCount = new Set(rows.filter((r) => r.grade).map((r) => r.grade)).size
  const n = (count: number) => <b className="font-semibold text-text-primary">{num(count)}</b>

  return (
    <>
      {!online && (
        <div role="status" className="flex items-center gap-3 rounded-xl bg-background-tertiary px-4 py-3 text-sm leading-5 text-text-primary">
          <WifiOff className="h-4 w-4 flex-none" aria-hidden="true" />
          {asOf ? t('classes.offline', { time: asOf }) : t('classes.offlineNoTime')}
        </div>
      )}
      <p className="m-0 text-sm leading-5.5 tabular-nums text-text-secondary">
        {n(gradeCount)} {t('classes.facts.grades', { count: gradeCount })} · {n(rows.length)} {t('classes.facts.sections', { count: rows.length })}
        {students !== null && (
          <>
            {' · '}
            <Figure name="students" value={students}>
              {n(students)} {t('classes.facts.students', { count: students })}
            </Figure>
          </>
        )}
        {!counselor && dayKnown && (
          <>
            {' · '}
            <Figure name="classesMarked" value={`${due - notMarked}/${due}`}>
              {n(notMarked)} {t('classes.facts.notMarked')}
            </Figure>
            {asOf && <span className="text-phone-footnote leading-4.5"> · {t('classes.facts.asOf', { time: asOf })}</span>}
          </>
        )}
      </p>
      <TableBeside
        kind="quick"
        side={
          openRow && !phone ? (
            <ClassQuickLook
              row={openRow}
              classrooms={data.rows.filter((r) => openRow.classroomIds.includes(r.id))}
              schoolId={data.schoolId}
              today={data.today}
              weekday={data.weekday}
              num={num}
              asOf={asOf}
              counselor={counselor}
              canRemind={remindOn}
              onChoose={sched.edit ? () => void navigate({ to: '/classrooms/$sectionId/edit', params: { sectionId: openRow.id } }) : undefined}
              onRemind={() => remind([openRow])}
              onOpenClass={() => openClass(openRow)}
              onClose={close}
            />
          ) : undefined
        }
      >
        <DataTable
          sheet={sheet}
          rows={shown}
          url={url}
          counts={counts}
          total={rows.length}
          matching={shown.length}
          selection={selection}
          groups={groups}
          openId={openId}
          onOpen={(r) => {
            if (!r) return close()
            if (phone) return openClass(r)
            go({ open: r.id === openId ? undefined : r.id } as ListSearch)
          }}
          view={view}
          onView={(v) => {
            keepView(v)
            go({ view: undefined } as ListSearch)
          }}
          state={state}
          sortOnDevice={false}
        />
      </TableBeside>
    </>
  )
}
