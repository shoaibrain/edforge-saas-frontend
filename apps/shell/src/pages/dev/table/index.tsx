/**
 * /dev/table (development builds only): the Students fixture through the
 * table kit, so it can be held next to the review's Students table case by
 * case: `?persona=admin|principal|teacher|accountant&state=<one of the 12>`.
 * The rows are the review's; the address keeps search, preset, grade and sort
 * like any list on the kit.
 */
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Upload, UserPlus, WifiOff } from 'lucide-react'
import {
  Button,
  DataTable,
  PageHeader,
  PageShell,
  listQueryKey,
  useIsPhone,
  useListSelection,
  useTableUrlState,
  type ListSearch,
  type ListStateKind,
  type TableView,
} from '@edforge/ui'
import { STUDENTS, TEACH, studentCounts, studentSheet, type Persona, type StudentRow } from './students-fixture'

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
    return STUDENTS.filter((r) => !teacher || TEACH.includes(r.cls))
      .filter((r) => !q || r.name.toLowerCase().startsWith(q) || r.sr.includes(q) || r.guardian.toLowerCase().includes(q))
      .filter((r) => !grade || (teacher ? r.cls === grade : r.cls.split(' ')[0] === grade))
      .filter((r) => (acct ? !url.filter('fees') || r.fee.kind === url.filter('fees') : !url.filter('status') || r.status === url.filter('status')))
  }, [state, acct, teacher, url])

  const matching = state === 'selection' && !acct ? counts.absent : url.narrowed ? rows.length : total
  const selection = useListSelection({ pageIds: rows.map(sheet.rowId), total: matching, resetKey: JSON.stringify(listQueryKey(url.query)) })
  const picked = useRef(false)
  useEffect(() => {
    if (picked.current || rows.length === 0 || phone) return
    if (state === 'selection') {
      picked.current = true
      for (const id of ['3', '4', '6']) selection.toggle(id, true)
    } else if (state === 'select-all') {
      picked.current = true
      selection.selectAll()
      selection.toggle('10', false)
    }
  }, [state, rows.length, phone, selection])

  const tableState: ListStateKind | null =
    state === 'loading' ? 'loading' : state === 'error' ? 'error' : state === 'empty' ? 'empty' : rows.length === 0 ? 'filtered' : null
  const view: TableView = raw.view === 'cards' || state === 'cards' ? 'cards' : 'list'
  const admit = persona === 'admin' || persona === 'principal'
  const sub = teacher ? 'Your 4 classes · 7 B, 8 A, 9 A and 10 A' : state === 'empty' ? 'Second term · no students yet' : `Second term · ${total.toLocaleString('en-IN')} students`

  return (
    <PageShell as="div" variant="dataTable" className="flex flex-col gap-4">
      <PageHeader
        title="Students"
        description={sub}
        actions={
          admit ? (
            <span className="flex gap-2">
              <Button variant="ghost"><Upload className="h-4 w-4" aria-hidden="true" />Import a spreadsheet</Button>
              <Button><UserPlus className="h-4 w-4" aria-hidden="true" />Admit a student</Button>
            </span>
          ) : undefined
        }
      />
      {state === 'offline' && (
        <div role="status" className="flex items-center gap-2 rounded-xl bg-state-warning-bg px-4 py-2 text-sm font-semibold text-state-warning-fg">
          <WifiOff className="h-4 w-4" aria-hidden="true" />
          No internet. Showing what was here at 10:40 AM. Changes wait on this device and send by themselves.
        </div>
      )}
      <DataTable
        sheet={sheet}
        rows={rows}
        url={url}
        counts={counts}
        total={total}
        matching={matching}
        selection={selection}
        openId={state === 'quicklook' || state === 'record' ? '0' : undefined}
        onOpen={() => undefined}
        view={view}
        onView={(v) => go({ view: v === 'cards' ? 'cards' : undefined })}
        state={tableState}
        onRetry={() => undefined}
        bulkNote={() =>
          state === 'selection' && !acct ? <span className="whitespace-nowrap text-sm font-medium text-tint-ink">Select all 26 absent</span> : state === 'select-all' ? <span className="whitespace-nowrap text-phone-footnote text-text-secondary">Rohan Magar is left out</span> : null
        }
        foot={`${total.toLocaleString('en-IN')} students. Rows draw as you scroll${state === 'big' ? ': 2,412 scroll like 40.' : '.'}`}
      />
    </PageShell>
  )
}
