/**
 * The approvals inbox (shell/today/approvals): every decision that waits for a
 * leader, decided where it is read. A sheet on phones, a 400px panel wider.
 */
import { useEffect, useId, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CircleAlert, CircleCheck, FileText, Undo2, Wallet, Check, ChevronRight, RefreshCw } from 'lucide-react'
import { useApprovalsInbox, useStudentRecord } from '@edforge/api-client/hooks'
import { retrySave, discardSave } from '@edforge/api-client/save-queue'
import { Avatar, Button, Drawer, Skeleton, WaitingNote, useOnlineStatus } from '@edforge/ui'
import { Textarea } from '@edforge/ui/forms'
import { decide, forgetSent, undo, useDecisions, type Decision } from './decisions'
import { GROUPS, rowsOf, uncounted, type Row } from './model'

export interface ApprovalsPanelProps {
  open: boolean
  onClose: () => void
  schoolId: string
  /** The time on the school's clock, said on the empty panel. */
  asOf: string
  today: string
  /** The principal and the admin see the money group. */
  money: boolean
  /** Where a row that is decided elsewhere opens; null while nothing opens it. */
  href: (to: string, params?: Readonly<Record<string, string>>) => string | null
  formatMoney: (amount: number) => string
}

const tile = 'grid h-10 w-10 flex-none place-items-center rounded-[10px]'
const line = 'flex items-center gap-2 text-sm leading-5'

export function ApprovalsPanel({ open, onClose, schoolId, asOf, today, money, href, formatMoney }: ApprovalsPanelProps) {
  const inbox = useApprovalsInbox(schoolId, { canRead: open })
  const client = useQueryClient()
  const online = useOnlineStatus()
  const { made, saveOf } = useDecisions()

  const rows = inbox.data ? rowsOf(inbox.data.items, today, money) : []
  // A decided item leaves the read once the server has it; its folded line stays while the panel is open.
  const listed = new Set(rows.map((r) => r.id))
  const all: Row[] = [...rows, ...[...made.values()].filter((d) => !listed.has(d.row.id)).map((d) => d.row)]
  // A decision still waits until the server has it. Only the few seconds of Undo take it off the count early.
  const waiting = rows.filter((r) => !made.get(r.id)?.holding && (!!saveOf(r.id) || !made.has(r.id))).length

  const sent = [...made.values()].filter((d) => d.saveId && !saveOf(d.row.id)).length
  useEffect(() => {
    if (sent > 0) void client.invalidateQueries({ predicate: (q) => q.queryKey[0] === 'approvals-inbox' || q.queryKey[0] === 'staff-leave' })
  }, [sent, client])

  const unread = GROUPS.filter((g) => (money || g.key !== 'money') && inbox.data?.unavailable?.includes(g.kind))
  const failedRead = !inbox.data && inbox.state !== 'loading'
  const unreachable = !inbox.data && !online
  const loading = !inbox.data && !failedRead && online
  // An old empty answer, kept because reading again failed or the connection is gone, is not "nothing waits".
  const nothing = !!inbox.data && !inbox.stale && online && all.length === 0 && unread.length === 0
  const unsure = !!inbox.data && all.length === 0 && unread.length === 0 && !nothing

  // Never a zero while a group is unread.
  const title = !inbox.data ? 'Decisions' : waiting > 0 ? `${waiting} ${waiting === 1 ? 'decision waits' : 'decisions wait'} for you` : unread.length || unsure ? 'Decisions' : 'Nothing waits for you'
  const description = unreachable ? 'No internet' : !inbox.data ? undefined
    : nothing ? `Checked at ${asOf}`
    : unread.length ? uncounted(unread.map((g) => g.unread))
    : !online ? 'No internet · your decisions send when you’re back online'
    : 'Decided here, in order of what’s due first'

  const leave = href('leave/leave')
  const close = () => {
    forgetSent()
    onClose()
  }

  return (
    <Drawer
      open={open}
      onClose={close}
      presentation="auto"
      closeLabel="Close"
      title={title}
      description={description}
      footer={leave && !loading && !unreachable && !nothing ? <a className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-[rgb(var(--tint-ink))]" href={leave}>Open Leave for the month <ChevronRight className="h-4 w-4" aria-hidden="true" /></a> : undefined}
    >
      {unreachable ? (
        <p role="status" className={`${line} text-text-secondary`}><CircleAlert className="h-4 w-4 flex-none" aria-hidden="true" />No internet. What waits for you shows when you’re back online.</p>
      ) : loading ? (
        <div className="space-y-6">
          <p role="status" className="sr-only">Loading what waits for you…</p>
          {[0, 1, 2, 3].map((i) => <div key={i} className="flex gap-3"><Skeleton className="h-10 w-10 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-3/5" /><Skeleton className="h-3 w-4/5" /></div></div>)}
        </div>
      ) : unsure && !online ? (
        <p role="status" className={`${line} text-text-secondary`}><CircleAlert className="h-4 w-4 flex-none" aria-hidden="true" />No internet. What waits for you shows when you’re back online.</p>
      ) : failedRead || unsure ? (
        <Unread what="what waits for you" retry={() => void inbox.refetch()} />
      ) : nothing ? (
        <p className={`${line} text-text-secondary`}><CircleCheck className="h-4 w-4 flex-none" aria-hidden="true" />Nothing waits for you. Leave, money and results show up here when someone asks.</p>
      ) : (
        GROUPS.map((g) => {
          const mine = all.filter((r) => r.group === g.key)
          const failed = unread.some((u) => u.key === g.key)
          if (mine.length === 0 && !failed) return null
          return (
            <Group key={g.key} title={g.title}>
              {failed && <li className="py-3"><Unread what={g.unread} retry={() => void inbox.refetch()} /></li>}
              {mine.map((row) => (
                <li key={row.id} className="py-3">
                  <Item row={row} schoolId={schoolId} decision={made.get(row.id)} save={saveOf(row.id)} online={online} href={href} formatMoney={formatMoney} />
                </li>
              ))}
            </Group>
          )
        })
      )}
    </Drawer>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="mb-4">
      <h3 id={id} className="m-0 border-b border-[rgb(var(--border-subtle))] pb-2 pt-2 text-sm font-semibold">{title}</h3>
      <ul className="divide-y divide-[rgb(var(--border-subtle))]">{children}</ul>
    </section>
  )
}

function Unread({ what, retry }: { what: string; retry: () => void }) {
  return (
    <div className={`${line} text-text-secondary`}>
      <CircleAlert className="h-4 w-4 flex-none" aria-hidden="true" />
      <span className="flex-1">Couldn’t check {what} just now.</span>
      <Button variant="plain" onClick={retry}><RefreshCw aria-hidden="true" />Try again</Button>
    </div>
  )
}

interface ItemProps {
  row: Row
  schoolId: string
  decision?: Decision
  save: ReturnType<ReturnType<typeof useDecisions>['saveOf']>
  online: boolean
  href: ApprovalsPanelProps['href']
  formatMoney: (amount: number) => string
}

export function Item({ row, schoolId, decision, save, online, href, formatMoney }: ItemProps) {
  const [declining, setDeclining] = useState(false)
  const [note, setNote] = useState('')
  const noteId = useId()
  // Money is never approved for a student the panel can't name.
  const record = useStudentRecord(schoolId, row.studentId, { canRead: !!row.studentId })
  const student = record.data ? `${record.data.firstName} ${record.data.lastName}` : undefined
  const title = student ? `${row.title}, ${student}` : row.title
  const named = !row.studentId || !!student

  if (save?.status === 'parked') {
    return (
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <WaitingNote save={save} onRetry={() => void retrySave(save.id)} onDiscard={() => discardSave(save.id)} />
      </div>
    )
  }
  if (decision || save) {
    // Queued and not yet confirmed: offline, or the send is failing and will be tried again.
    const kept = !!save && !decision?.holding
    const later = online ? 'Not sent yet' : 'Sends when online'
    const said = !decision ? `${title}: decided on this device · ${later.toLowerCase()}`
      : kept ? `${decision.verb === 'approve' ? 'Approved' : 'Declined'} on this device · ${later.toLowerCase()}`
      : decision.done
    return (
      <div className={line}>
        {kept ? null : <CircleCheck className="h-4 w-4 flex-none" aria-hidden="true" />}
        <span className="flex-1" role="status">{kept ? <><span className="font-semibold">{title}. </span>{said}</> : said}</span>
        {decision?.holding && <Button variant="plain" onClick={() => undo(row.id)}><Undo2 aria-hidden="true" />Undo</Button>}
      </div>
    )
  }

  const to = row.link ? href(row.link.to, row.link.params) : null
  return (
    <div>
      <div className="flex flex-wrap items-start gap-3">
        {row.person ? <Avatar name={row.person.name} personKind={row.person.kind} />
          : <span className={`${tile} ${row.group === 'results' ? 'bg-area-academics-soft text-area-academics-ink' : 'bg-area-finance-soft text-area-finance-ink'}`} aria-hidden="true">{row.group === 'results' ? <FileText className="h-5 w-5" /> : <Wallet className="h-5 w-5" />}</span>}
        <div className="min-w-0 flex-1 basis-40 wrap-break-word">
          <p className="text-sm font-semibold">{title}</p>
          {row.sub && <p className="text-sm text-text-secondary">{row.sub}</p>}
        </div>
        {row.amount && <span className="text-sm font-semibold tabular-nums">{formatMoney(row.amount.value)}</span>}
      </div>
      {row.link ? (
        to && <a className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-[rgb(var(--tint-ink))]" href={to}>{row.link.label} <ChevronRight className="h-4 w-4" aria-hidden="true" /></a>
      ) : declining && row.decline ? (
        <form
          className="mt-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!note.trim() || !row.decline) return
            decide(schoolId, row, 'decline', row.decline.send(note.trim()), row.decline.done)
          }}
        >
          <label className="block text-sm font-medium" htmlFor={noteId}>Why, for {row.decline.reader}</label>
          <Textarea id={noteId} autoFocus required maxLength={500} rows={3} className="mt-1" value={note} onChange={(e) => setNote(e.target.value)} />
          <p className="mt-1 text-xs text-text-secondary">{row.decline.reader === 'whoever asked' ? 'Whoever asked' : row.decline.reader === 'the family' ? 'The family' : row.decline.reader} reads this note. A decline can’t be sent without one.</p>
          <div className="mt-2 flex gap-2">
            <Button type="submit" variant="gray" disabled={!note.trim()}>Decline with this note</Button>
            <Button type="button" variant="plain" onClick={() => setDeclining(false)}>Cancel</Button>
          </div>
        </form>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          {row.approve && named && (
            <Button variant="gray" onClick={() => row.approve && decide(schoolId, row, 'approve', row.approve.send, row.approve.done)}><Check aria-hidden="true" />{row.approve.label}</Button>
          )}
          {row.decline && named && <Button variant="plain" onClick={() => setDeclining(true)}>Decline</Button>}
          {!named && <p className="text-sm text-text-secondary">{record.error ? 'The student couldn’t be read, so this can’t be decided here.' : 'Reading the student…'}</p>}
        </div>
      )}
    </div>
  )
}
