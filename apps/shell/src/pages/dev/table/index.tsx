/**
 * /dev/table (development builds only): the Students fixture through the
 * table kit, so it can be held next to the review's Students table case by
 * case: `?persona=admin|principal|teacher|accountant&state=<one of the 12>`.
 * The rows are the review's; the address keeps search, preset, grade and sort
 * like any list on the kit.
 */
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronLeft, Upload, UserPlus, WifiOff } from 'lucide-react'
import {
  Button,
  DataTable,
  MobilePageFrame,
  TableBeside,
  PageHeader,
  PageShell,
  listQueryKey,
  useIsPhone,
  useListSelection,
  useTableUrlState,
  useTableView,
  type BarAction,
  type ListSearch,
  type ListStateKind,
} from '@edforge/ui'
import { MANY_STUDENTS, STUDENTS, TEACH, studentCounts, studentSheet, type Persona, type StudentRow } from './students-fixture'
import { StudentQuickLook, StudentRecord } from './students-side'

const PERSONAS: Persona[] = ['admin', 'principal', 'teacher', 'accountant']
const STATES = ['default', 'cards', 'quicklook', 'record', 'selection', 'select-all', 'filtered', 'empty', 'loading', 'error', 'offline', 'big'] as const
type FixtureState = (typeof STATES)[number]

export default function TableDevPage() {
  const raw = useSearch({ strict: false }) as Record<string, unknown>
  const navigate = useNavigate()
  const phone = useIsPhone()
  const persona: Persona = PERSONAS.includes(raw.persona as Persona) ? (raw.persona as Persona) : 'admin'
  const state: FixtureState = STATES.includes(raw.state as FixtureState) ? (raw.state as FixtureState) : 'default'
  const acct = persona === 'accountant'
  const teacher = persona === 'teacher'
  const sheet = useMemo(() => studentSheet(persona), [persona])

  const go = useCallback(
    (next: ListSearch) => void navigate({ to: '/dev/table', search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true }),
    [navigate],
  )
  const url = useTableUrlState(raw, go, sheet)

  // A state that starts narrowed puts its words in the address once.
  const seeded = useRef(false)
  useEffect(() => {
    if (seeded.current) return
    seeded.current = true
    if (state === 'filtered' && !raw.q) go({ q: 'aar' })
    if (state === 'selection' && !acct && !raw.status) go({ status: 'absent' })
  }, [state, acct, raw.q, raw.status, go])

  const { counts, total } = studentCounts(persona, state === 'big')
  const rows = useMemo<StudentRow[]>(() => {
    if (state === 'empty') return []
    // The review draws twelve absent students for the Absent preset.
    if (state === 'selection' && !acct) return STUDENTS.slice(2, 14).map((r) => ({ ...r, status: 'absent' }))
    const q = url.query.q?.toLowerCase()
    const grade = url.filter('grade')
    return (state === 'big' ? MANY_STUDENTS : STUDENTS)
      .filter((r) => !teacher || TEACH.includes(r.cls))
      .filter((r) => !q || r.name.toLowerCase().startsWith(q) || r.sr.includes(q) || r.guardian.toLowerCase().includes(q))
      .filter((r) => !grade || (teacher ? r.cls === grade : r.cls.split(' ')[0] === grade))
      .filter((r) => (acct ? !url.filter('fees') || r.fee.kind === url.filter('fees') : !url.filter('status') || r.status === url.filter('status')))
  }, [state, acct, teacher, url])

  const matching = state === 'selection' && !acct ? counts.absent : url.narrowed ? rows.length : total
  const selecting = phone && (raw.selecting === '1' || state === 'selection' || state === 'select-all')
  const setSelecting = (on: boolean) => go({ selecting: on ? '1' : undefined } as ListSearch)
  const selection = useListSelection({ pageIds: rows.map(sheet.rowId), total: matching, phone: selecting, resetKey: JSON.stringify(listQueryKey(url.query)) })
  const picked = useRef(false)
  useEffect(() => {
    if (picked.current || rows.length === 0 || !selection.enabled) return
    // Wait for the Absent preset to reach the URL: a new filter starts the selection afresh.
    if (state === 'selection' && !acct && !raw.status) return
    if (state === 'selection') {
      picked.current = true
      for (const id of ['3', '4', '6']) selection.toggle(id, true)
    } else if (state === 'select-all') {
      picked.current = true
      selection.selectAll()
      selection.toggle('10', false)
    }
  }, [state, acct, raw.status, rows.length, phone, selection])

  const tableState: ListStateKind | null =
    state === 'loading' ? 'loading' : state === 'error' ? 'error' : state === 'empty' ? 'empty' : rows.length === 0 ? 'filtered' : null
  const [view, keepView] = useTableView('dev.students', raw.view === 'cards' || state === 'cards' ? 'cards' : raw.view === 'list' ? 'list' : undefined)
  // The open row: `?open=` (a row tap), or the review's quick-look and record cases open Aarav.
  // A phone has no quick look: a row tap pushes the record (DT-5).
  const pane = state === 'record' || raw.side === 'pane' || (phone && typeof raw.open === 'string')
  const openId = typeof raw.open === 'string' ? raw.open : state === 'record' || (state === 'quicklook' && !phone) ? '0' : undefined
  const openRow = openId !== undefined ? MANY_STUDENTS.find((r) => String(r.i) === openId) : undefined
  const setOpen = (row: StudentRow | undefined) => go({ open: row && String(row.i) !== openId ? String(row.i) : undefined } as ListSearch)
  const closeOpen = () => {
    const id = openId
    go({ open: undefined, state: state === 'quicklook' || state === 'record' ? undefined : raw.state } as ListSearch)
    if (id !== undefined) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus())
  }
  const admit = persona === 'admin' || persona === 'principal'
  // A phone selecting titles the screen by the ticks (the review's "3 selected").
  const picks = selecting ? selection.count : 0
  const sub = teacher ? 'Your 4 classes · 7 B, 8 A, 9 A and 10 A' : state === 'empty' ? 'Second term · no students yet' : `Second term · ${total.toLocaleString('en-IN')} students`
  const pickedSub = state === 'select-all' ? `All ${total.toLocaleString('en-IN')} except Rohan Magar` : state === 'selection' && !acct ? `Absent today · ${counts.absent} students` : sub

  if (openRow && pane && phone)
    return (
      <PageShell as="div" className="flex flex-col gap-2">
        <button type="button" onClick={closeOpen} className="-ms-1 inline-flex min-h-11 items-center gap-0.5 self-start text-base text-tint-ink">
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          Students
        </button>
        <StudentRecord row={openRow} persona={persona} />
      </PageShell>
    )

  const actions = admit ? (
    <span className="flex gap-2">
      <Button variant="ghost"><Upload className="h-4 w-4" aria-hidden="true" />Import a spreadsheet</Button>
      <Button><UserPlus className="h-4 w-4" aria-hidden="true" />Admit a student</Button>
    </span>
  ) : undefined
  // A phone hands its action to the shell's bar in a short word; Import stays on wider screens (the review's phone bar has Admit alone).
  const barActions: BarAction[] | undefined = selecting
    ? undefined
    : admit
    ? [{ label: 'Admit a student', short: 'Admit', kind: 'filled', icon: UserPlus, onPress: () => undefined }]
    : [{ label: selecting ? 'Done' : 'Select', onPress: () => setSelecting(!selecting) }]
  const body = (
    <>
      {state === 'offline' && (
        <div role="status" className="flex items-center gap-2 rounded-xl bg-state-warning-bg px-4 py-2 text-sm font-semibold text-state-warning-fg">
          <WifiOff className="h-4 w-4" aria-hidden="true" />
          No internet. Showing what was here at 10:40 AM. Changes wait on this device and send by themselves.
        </div>
      )}
      <TableBeside
        kind={pane ? 'pane' : 'quick'}
        side={
          openRow ? (
            pane ? (
              <StudentRecord row={openRow} persona={persona} />
            ) : (
              <StudentQuickLook row={openRow} persona={persona} onClose={closeOpen} onOpenRecord={() => go({ side: 'pane' } as ListSearch)} />
            )
          ) : undefined
        }
      >
      <DataTable
        sheet={sheet}
        rows={rows}
        url={url}
        counts={counts}
        total={total}
        matching={matching}
        selection={selection}
        openId={openId}
        onOpen={(row) => (row ? setOpen(row) : closeOpen())}
        selecting={selecting}
        onSelecting={setSelecting}
        view={view}
        onView={(v) => {
          keepView(v)
          go({ view: undefined, state: state === 'cards' ? undefined : raw.state } as ListSearch)
        }}
        state={tableState}
        onRetry={() => undefined}
        bulkNote={() =>
          state === 'selection' && !acct ? <span className="whitespace-nowrap text-sm font-medium text-tint-ink">Select all 26 absent</span> : state === 'select-all' ? <span className="whitespace-nowrap text-phone-footnote text-text-secondary">Rohan Magar is left out</span> : null
        }
        foot={`${total.toLocaleString('en-IN')} students. Rows draw as you scroll${state === 'big' ? ': 2,412 scroll like 40.' : '.'}`}
      />
      </TableBeside>
    </>
  )

  // Phone: a root screen, so the shell's bar carries the title once it scrolls under it and the toolbar sticks right below that bar.
  if (phone)
    return (
      <MobilePageFrame chrome="root" title={picks > 0 ? `${picks.toLocaleString('en-IN')} selected` : 'Students'} barActions={barActions}>
        <p className="m-0 text-phone-footnote leading-4.5 text-text-secondary">{picks > 0 ? pickedSub : sub}</p>
        {body}
      </MobilePageFrame>
    )

  return (
    <PageShell as="div" className="flex flex-col gap-4">
      <PageHeader title="Students" description={sub} actions={actions} />
      {body}
    </PageShell>
  )
}
