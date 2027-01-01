/**
 * Classes (/academics/classrooms, design v2 `classes/list`). Leaders and the
 * counselor get one table on the kit grouped by grade: the first grades with
 * one class each together ("Kindergarten to Grade 2"), then each grade heading
 * its sections. A teacher gets a card per class they teach instead.
 *
 * Search, the preset (`today`), the Grade pill (`grade`), the selection and
 * the open quick look (`sel`) live in the address. A phone row opens the class,
 * except a leader's under To fix: there it opens the quick look in a sheet,
 * with the ways to fix the class (`fix-look`).
 */
import { useCallback, useMemo, useState, useEffect, useRef } from 'react'
import { Link, useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { ChevronRight, Plus, WifiOff } from 'lucide-react'
import { useAcadFlag, usePermission } from '@edforge/abac'
import { useFeature } from '@edforge/api-client/features'
import { useRemindAttendance } from '@edforge/api-client/hooks'
import { isUnansweredWrite, readApiError } from '@edforge/api-client/errors'
import { useDockPlace, useFramePage, type DockFind } from '@edforge/config/dock-place'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { formatSchoolDate, localDigits } from '@edforge/date-utils'
import { csvCell } from '@edforge/ui/csv'
import {
  figureAttrs,
  Button,
  DataTable,
  InlineAlert,
  MobilePageFrame,
  PageHero,
  TableBeside,
  cn,
  focusRing,
  listQueryKey,
  useIsPhone,
  useMediaQuery,
  useListSelection,
  useOnlineStatus,
  usePageActions,
  useTableUrlState,
  useTableView,
  type ListSearch,
  type ListStateKind,
} from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useDownloadRosterPdf } from '../../../hooks/useSections'
import { useSchoolDays } from '../../../hooks/useSchoolDays'
import { DAY_IDS } from '../../../lib/classroom-rules'
import { rosterFileName } from '../../../lib/roster'
import { downloadCsv } from '../../../lib/school/classrooms'
import { classGroups, studentsIn, gradeRank, gradeWord, matchesPreset, matchesSearch, type ClassRow, canonicalGrade } from './classes-model'
import { classesSheet } from './classes-sheet'
import { gradeChoices } from './add-section/model'
import { ChooseTeacherDialog } from './ChooseTeacherDialog'
import { ClassQuickLook } from './ClassQuickLook'
import { ClassFixDialog, type ClassFix } from './ClassFixDialog'
import { ClassesEmpty, ClassesError, ClassesLoading, ClassesNoAccess } from './ClassesStates'
import { TeacherClasses, teacherCards, teacherSubtitle } from './TeacherClasses'
import { useClasses, type Classes } from './useClasses'

// The kit's plain small button under a filtered-to-nothing list.
const FILTER_ACT = cn('h-9 rounded-full px-4 text-sm font-semibold leading-[1.3] text-tint hover:underline touch:h-11', focusRing)

const FOOT_LINK = cn('inline-flex min-h-11 items-center rounded-lg text-sm font-semibold leading-5.5 text-[rgb(var(--tint-ink))] no-underline', focusRing)

export function ClassesPage() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const phone = useIsPhone()
  const c = useClasses()
  const { data, rows, persona, num } = c
  const cards = useMemo(() => (persona === 'teacher' ? teacherCards(c) : []), [persona, c])
  const schoolDays = useSchoolDays(data.schoolId, persona === 'teacher')
  const canViewExams = usePermission('view', 'assessments', data.schoolId || undefined)
  const dayNumbers = useMemo(() => schoolDays.days.map((d) => DAY_IDS.indexOf(d)), [schoolDays.days])

  // A link straight to No classwork yet waits for the classwork read, so it never says "none" first.
  const awaitsClasswork = (useSearch({ strict: false }) as Record<string, unknown>).today === 'nowork' && persona === 'lead' && c.noWorkPending
  const loading = data.loading || (persona === 'teacher' && data.staffLoading) || awaitsClasswork
  const empty = !loading && !data.error && rows.length === 0 && persona !== 'teacher'
  // The one-save page copies a class the school already has; with none, or the switch off, today's form.
  const oneSave = useAcadFlag('acadAddClass')
  const canCopy = useMemo(() => oneSave && gradeChoices(data.sections, data.rows).length > 0, [oneSave, data.sections, data.rows])
  const addSection = () => void navigate({ to: '/classrooms/create', ...(canCopy && { search: { add: 'section' } as never }) })
  const title = persona === 'teacher' ? t('classes.teacherTitle') : t('classes.title')
  const sub = persona === 'teacher' ? teacherSubtitle(cards, t, num) || undefined : (c.termName ?? undefined)
  // The approved frame draws Add a section for the admin and the principal once the list is in: not while loading, on the error card or when empty.
  const adds = persona === 'lead' && c.adds && !loading && !empty && !data.error
  const action = adds ? { label: t('classes.addSection'), short: t('classes.addSectionShort'), kind: 'filled' as const, icon: Plus, onPress: addSection } : null
  // In the hand, Add a section is the dock's job (DK-16); a desktop keeps it in the head.
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const inDock = phone || touch
  // On touch the list is searched from the dock; the table draws the field itself only on desktop.
  const [find, setFind] = useState<DockFind>()
  useDockPlace({
    shape: 'list',
    kind: 'Section (class)',
    // A teacher's cards are not a searched list: the dock's button is plain Search there.
    searchLabel: persona === 'teacher' ? t('common:search') : t('classes.search'),
    find,
    jobs: adds ? { [t('classes.addSection')]: { onPress: addSection, icon: Plus } } : {},
  })
  usePageActions(!inDock && action ? [action] : null)

  const content = loading ? (
    <ClassesLoading phone={phone} />
  ) : data.forbidden ? (
    <ClassesNoAccess />
  ) : data.error ? (
    <ClassesError onRetry={data.retry} />
  ) : persona === 'teacher' ? (
    <TeacherClasses c={c} schoolDays={dayNumbers} />
  ) : empty ? (
    <ClassesEmpty
      columns={[t('classes.col.class'), t('classes.col.teacher'), t('classes.col.students'), t('classes.col.today')]}
      rows={['K', '3', '4'].map((g) => gradeWord(g, t, c.digits))}
      onAdd={c.adds ? addSection : undefined}
      phone={phone}
    />
  ) : (
    <ClassesTable c={c} onFind={setFind} />
  )
  // Settings holds the grading policies for the admin and the principal; a teacher and the vice-principal read them from here.
  const readsPolicies = persona === 'teacher' || (persona === 'lead' && !c.adds)
  const body = loading || data.forbidden || data.error ? content : (
    <>
      {readsPolicies && (persona === 'teacher' || empty) && <PoliciesLink />}
      {content}
      {/* The drawing has no way from here to Exams; the link stays for a teacher until Exams is a place of theirs. */}
      {persona !== 'lead' && canViewExams && (
        <div>
          <Link to="/exams" className={FOOT_LINK}>
            {t('classrooms.examsLink')}
          </Link>
        </div>
      )}
    </>
  )

  if (phone) {
    return (
      <MobilePageFrame title={title} chrome="root" state="ready">
        {sub && <p className="-mt-3 mb-0 text-phone-subhead leading-5.5 text-text-secondary">{sub}</p>}
        {body}
      </MobilePageFrame>
    )
  }
  return (
    <div className="flex flex-col gap-4 pb-24">
      <FrameMargins />
      <PageHero
        variant="page"
        title={title}
        description={sub}
        descriptionBelow
        menu={
          !inDock && action && (
            <Button onClick={addSection} className="rounded-xl font-semibold leading-5.5 shadow-none">
              <Plus className="h-4.5 w-4.5" aria-hidden="true" />
              {action.label}
            </Button>
          )
        }
      />
      {body}
    </div>
  )
}

function PoliciesLink() {
  const { t } = useAcademicsI18n()
  return (
    <p className="-mt-1 mb-0">
      <Link to="/classrooms" search={{ tab: 'policies' } as never} className="ef-btn plain px-0! max-lg:min-h-11">
        {t('school.tabs.policies')}
        <ChevronRight className="h-4.5 w-4.5" aria-hidden="true" />
      </Link>
    </p>
  )
}

function ClassesTable({ c, onFind }: { c: Classes; onFind: (find: DockFind | undefined) => void }) {
  const { t, formatDate, i18n } = useAcademicsI18n()
  const language = i18n.language
  const navigate = useNavigate()
  const phone = useIsPhone()
  const online = useOnlineStatus()
  const raw = useSearch({ strict: false }) as Record<string, unknown>
  const { data, rows, persona, num, digits, mismatches, noWork, noWorkRooms } = c
  const counselor = persona === 'counselor'
  // edforge #2465 (PR 1611): one nudge per class, each answering for itself.
  const remindOn = useFeature('acadAttendanceNudge') && persona === 'lead'
  const reminders = useRemindAttendance(data.schoolId)
  const router = useRouter()
  const [remindedAt, setRemindedAt] = useState<ReadonlyMap<string, string>>(new Map())
  const rosterPdf = useDownloadRosterPdf()

  const asOf = data.dayReadAt ? localDigits(formatDate(new Date(data.dayReadAt), { hour: 'numeric', minute: '2-digit' }), language) : null
  const mismatched = useMemo(() => new Set(mismatches.map((m) => m.classId)), [mismatches])

  const remind = useCallback(
    (targets: readonly ClassRow[]) => {
      if (targets.length === 0) return
      reminders.mutate(
        { sectionIds: targets.map((r) => r.id), date: data.today },
        {
          onSuccess: ({ results }) => {
            const time = localDigits(formatDate(new Date(), { hour: 'numeric', minute: '2-digit' }), language)
            const sent = results.filter((r) => r.status === 'queued')
            const already = results.filter((r) => r.status === 'duplicate')
            const failed = results.length - sent.length - already.length
            setRemindedAt((prev) => {
              const next = new Map(prev)
              for (const r of [...sent, ...already]) if (!next.has(r.sectionId)) next.set(r.sectionId, time)
              return next
            })
            // One class says it in its own row; several at once are also counted.
            if (sent.length > 1) toast.success(t('school.classrooms.remind.sent', { count: sent.length }))
            if (already.length > 0) toast.info(t('school.classrooms.remind.limited', { count: already.length }))
            if (failed > 0) toast.error(t('school.classrooms.remind.failed', { count: failed }))
          },
          onError: (e) => {
            if (readApiError(e).status === 403) toast.error(t('school.classrooms.remind.leaderOnly'))
            else toast.error(isUnansweredWrite(e) ? t('common:unanswered') : t('school.classrooms.remind.failed', { count: targets.length }))
          },
        },
      )
    },
    [reminders, data.today, t, formatDate, language],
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
      const head = [t('classes.csv.class'), t('classes.csv.grade'), t('classes.csv.teacher'), t('classes.csv.room'), t('classes.csv.students'), t('classes.csv.capacity'), ...(counselor ? [] : [t('classes.csv.today')])]
      const today = (r: ClassRow) => (r.today === 'notTaken' ? t('classes.notMarked') : r.today === 'taken' ? (r.present !== undefined ? t('classes.present', { present: r.present, total: r.students }) : t('classes.marked')) : r.noneDue ? t('classes.noneToday') : '')
      const lines = [
        head,
        ...targets.map((r) => [r.name, r.grade ? gradeWord(r.grade, t, String) : '', r.teacherName ?? t('classes.noTeacher'), r.room ?? '', r.students, r.capacity ?? '', ...(counselor ? [] : [today(r)])]),
      ]
      downloadCsv(lines.map((l) => l.map(csvCell).join(',')).join('\r\n') + '\r\n', `${t('classes.csv.file')}.csv`)
    },
    [t, counselor],
  )

  const grades = useMemo(() => {
    const codes = [...new Set(rows.map((r) => r.grade).filter(Boolean))].sort((a, b) => gradeRank(a) - gradeRank(b))
    return codes.map((g) => ({ value: g, label: gradeWord(g, t, digits) }))
  }, [rows, t, digits])
  const dayKnown = data.dayKnown && data.schoolDay

  const go = useCallback((next: ListSearch) => void navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true }), [navigate])
  const preset = typeof raw.today === 'string' ? raw.today : undefined
  const mismatchOf = useCallback((r: ClassRow) => (preset === 'tofix' ? mismatches.find((m) => m.classId === r.id) : undefined), [preset, mismatches])
  // Under To fix a tap on a leader's phone row opens the look in a sheet; the row stays a link, as drawn.
  const fixesInSheet = phone && persona === 'lead' && preset === 'tofix'
  const viewingNoWork = preset === 'nowork' && persona === 'lead' && !c.noWorkFailed
  const sheet = useMemo(
    () =>
      classesSheet({
        t,
        num,
        counselor,
        grades,
        dayKnown,
        early: c.early,
        noWork: noWork.size,
        noWorkIn: viewingNoWork ? (r: ClassRow) => noWork.get(r.id) ?? [] : undefined,
        canRemind: remindOn,
        href: (r: ClassRow) => router.buildLocation({ to: '/classrooms/$sectionId', params: { sectionId: r.id } } as never).publicHref,
        remindedAt: (r: ClassRow) => remindedAt.get(r.id),
        mismatchLine: (r) => {
          const m = mismatchOf(r)
          return m ? t('classes.mismatchLine', { name: m.name, grade: gradeWord(m.enrolledGrade, t, digits) }) : undefined
        },
        onRemind: remind,
        onPrint: (r) => void print(r),
        onExport: exportRows,
      }),
    [t, num, counselor, grades, dayKnown, c.early, noWork, viewingNoWork, remindOn, remindedAt, mismatchOf, digits, remind, print, exportRows, router],
  )

  const url = useTableUrlState(raw, go, sheet)
  const grade = url.filter('grade')
  const narrowed = useMemo(() => rows.filter((r) => (!grade || r.grade === grade) && matchesSearch(r, url.query.q, r.grade ? gradeWord(r.grade, t, digits) : '')), [rows, grade, url.query.q, t, digits])
  // A link to No classwork yet shows every class to a role without the preset, or when its read failed.
  const applied = url.preset === 'nowork' && (persona !== 'lead' || c.noWorkFailed) ? undefined : url.preset
  const shown = useMemo(() => narrowed.filter((r) => matchesPreset(r, applied, mismatched, noWork)), [narrowed, applied, mismatched, noWork])
  // Counts don't change while searching (C-3): they count the whole list.
  const counts = useMemo(
    () => ({ '': rows.length, marked: rows.filter((r) => matchesPreset(r, 'marked', mismatched)).length, not: rows.filter((r) => matchesPreset(r, 'not', mismatched)).length, tofix: rows.filter((r) => matchesPreset(r, 'tofix', mismatched)).length, nowork: noWork.size }),
    [rows, mismatched, noWork],
  )
  const groups = useMemo(() => classGroups(shown, rows, t, num, digits, !counselor, data.byGrade), [shown, rows, t, num, digits, counselor, data.byGrade])

  const selection = useListSelection({ pageIds: shown.map(sheet.rowId), allIds: shown.map(sheet.rowId), resetKey: JSON.stringify(listQueryKey(url.query)) })
  const [view, keepView] = useTableView('academics.classes', raw.view === 'cards' ? 'cards' : undefined)
  const openRow = url.query.sel ? rows.find((r) => r.id === url.query.sel) : undefined
  // The phone's sheet: its class stays while the sheet slides away.
  const [look, setLook] = useState<{ id: string; open: boolean }>()
  const lookRow = fixesInSheet && look ? rows.find((r) => r.id === look.id) : undefined
  const closeLook = () => setLook((l) => l && { ...l, open: false })
  const [fix, setFix] = useState<ClassFix | null>(null)
  const [choosing, setChoosing] = useState<ClassRow | null>(null)
  const fixOn = useAcadFlag('acadClassFix')
  const editsEnrollment = usePermission('edit', 'enrollment', data.schoolId || undefined)
  const canFix = fixOn && editsEnrollment && !!data.yearId
  const moveTargets = (m: ClassFix['mismatch']) => rows.filter((r) => canonicalGrade(r.grade) === canonicalGrade(m.enrolledGrade))
  const openClass = (r: ClassRow, replace = false) => void navigate({ to: '/classrooms/$sectionId', params: { sectionId: r.id }, ...(replace && { replace }) })
  const close = () => {
    const id = url.query.sel
    url.select(undefined)
    if (id) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus())
  }

  // What the look shows and does, the same in the card and in the phone's sheet. A question takes the sheet's place.
  const lookProps = (row: ClassRow) => {
    const mismatch = mismatchOf(row)
    const ask = (then: () => void) => () => {
      closeLook()
      then()
    }
    return {
      row,
      schoolId: data.schoolId,
      today: data.today,
      weekday: data.weekday,
      num,
      digits,
      asOf,
      counselor,
      canRemind: remindOn,
      remindedAt: remindedAt.get(row.id),
      mismatch,
      onFixGrade: canFix && mismatch ? ask(() => setFix({ kind: 'grade', row, mismatch })) : undefined,
      onMoveGrade: canFix && mismatch && moveTargets(mismatch).length > 0 ? ask(() => setFix({ kind: 'move', row, mismatch })) : undefined,
      onChoose: c.adds ? ask(() => setChoosing(row)) : undefined,
      onRemind: () => remind([row]),
      onOpenClass: (replace: boolean) => openClass(row, replace),
    }
  }

  const q = url.query.q
  // Told to the page only when what it shows changes; the handlers are read at the time of the tap.
  const latest = useRef(url)
  useEffect(() => {
    latest.current = url
  })
  const narrowedBy = url.preset
  useEffect(() => {
    onFind({
      placeholder: t('classes.search'),
      value: q ?? '',
      onChange: (next) => latest.current.set({ q: next || undefined }),
      matches: shown.length,
      wider: narrowedBy ? { label: t('classes.presets.all'), onPress: () => latest.current.setPreset(undefined) } : undefined,
    })
  }, [onFind, q, shown.length, narrowedBy, t])
  useEffect(() => () => onFind(undefined), [onFind])
  const state: ListStateKind | null = shown.length === 0 ? 'filtered' : null
  const stateView =
    state === 'filtered' ? (
      <div role="status" className="flex flex-wrap items-center gap-3 px-4 py-5 text-sm leading-5 text-text-secondary">
        {q ? (
          <>
            {t('classes.filtered.match', { q })}
            <button type="button" className={FILTER_ACT} onClick={() => url.set({ q: undefined })}>
              {t('classes.filtered.clear')}
            </button>
          </>
        ) : grade ? (
          <>
            {t('classes.filtered.grade')}
            <button type="button" className={FILTER_ACT} onClick={() => url.set({ grade: undefined } as ListSearch)}>
              {t('classes.filtered.allGrades')}
            </button>
          </>
        ) : (
          <>
            {t('classes.filtered.none')}
            <button type="button" className={FILTER_ACT} onClick={url.clear}>
              {t('classes.filtered.showAll')}
            </button>
          </>
        )}
      </div>
    ) : undefined

  const notMarked = rows.filter((r) => r.today === 'notTaken').length
  const taken = rows.filter((r) => r.today === 'taken').length
  const students = studentsIn(rows, data.enrolled)
  const gradeCount = new Set(rows.filter((r) => r.grade).map((r) => r.grade)).size
  const n = (count: number) => <b className="font-semibold text-text-primary">{num(count)}</b>
  // A sentence with its number bold, wherever the language puts it.
  const counted = (key: string, count: number) => {
    const [before, ...after] = t(key, { count, value: num(count) }).split(num(count))
    return (
      <>
        {before}
        {n(count)}
        {after.join(num(count))}
      </>
    )
  }

  return (
    <div className={phone ? 'flex flex-col gap-3' : 'flex flex-col gap-4'}>
      {!online && (
        <InlineAlert variant="neutral" icon={<WifiOff aria-hidden="true" />}>
          {asOf ? t('classes.offline', { time: asOf }) : t('classes.offlineNoTime')}
        </InlineAlert>
      )}
      <p {...(!counselor && dayKnown && figureAttrs('classroomsTaken', `${taken}/${taken + notMarked}`))} className="m-0 text-sm leading-5.5 tabular-nums text-text-secondary">
        {n(gradeCount)} {t('classes.facts.grades', { count: gradeCount })} · {n(rows.length)} {t('classes.facts.classes', { count: rows.length })}
        {students !== undefined && (
          <>
            {' · '}
            {n(students)} {t('classes.facts.students', { count: students })}
          </>
        )}
        {!counselor && dayKnown && !c.early && (
          <>
            {' · '}
            {n(notMarked)} {t('classes.facts.notMarked')}
            {asOf && <span className="text-phone-footnote leading-4.5"> · {t('classes.facts.asOf', { time: asOf })}</span>}
          </>
        )}
      </p>
      {persona === 'lead' && !c.adds && <PoliciesLink />}
      {applied === 'nowork' && noWorkRooms > 0 && (
        <p className="m-0 text-sm leading-5.5 tabular-nums text-text-secondary">
          {counted('classes.noWork.classrooms', noWorkRooms)} · {counted('classes.noWork.classes', noWork.size)}
        </p>
      )}
      <TableBeside
        kind="quick"
        side={openRow && !phone ? <ClassQuickLook {...lookProps(openRow)} onClose={close} /> : undefined}
      >
        <DataTable
          sheet={sheet}
          rows={shown}
          url={url}
          counts={counselor ? undefined : counts}
          total={rows.length}
          matching={shown.length}
          selection={selection}
          groups={groups}
          openId={openRow?.id}
          onOpen={(r) => {
            if (!r) return close()
            if (fixesInSheet) return setLook({ id: r.id, open: true })
            if (phone) return openClass(r)
            url.toggle(r.id)
          }}
          view={view}
          onView={(v) => {
            keepView(v)
            go({ view: undefined } as ListSearch)
          }}
          state={state}
          stateView={stateView}
          sortOnDevice={false}
        />
      </TableBeside>
      {lookRow && <ClassQuickLook {...lookProps(lookRow)} onClose={closeLook} sheet={{ open: look!.open }} />}
      {choosing && (
        <ChooseTeacherDialog
          className={choosing.name}
          classrooms={data.rows.filter((r) => choosing.classroomIds.includes(r.id))}
          schoolId={data.schoolId}
          onClose={() => setChoosing(null)}
          onDone={() => {
            setChoosing(null)
            close()
          }}
        />
      )}
      {fix && (
        <ClassFixDialog
          fix={fix}
          targets={moveTargets(fix.mismatch)}
          schoolId={data.schoolId}
          yearId={data.yearId}
          num={num}
          digits={digits}
          onClose={() => setFix(null)}
          onDone={() => {
            setFix(null)
            close()
          }}
        />
      )}
    </div>
  )
}

/** iPad and desktop take the kit's page margins from the frame; the phone's page frame draws its own. */
function FrameMargins() {
  useFramePage({ wide: true })
  return null
}
