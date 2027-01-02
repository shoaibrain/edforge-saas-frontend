/**
 * Student leave on the leader's day (pending/today/needs-you): the first two
 * requests are decided in place, with the same rows as the decisions panel.
 * The drawing also names each child's class, the exams the days fall on and who
 * asked; the inbox sends none of those.
 */
import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useApprovalsInbox } from '@edforge/api-client/hooks'
import { useOnlineStatus } from '@edforge/ui'
import { Item } from './ApprovalsPanel'
import { useDecisions } from './decisions'
import { rowOf, type Row } from './model'

const SHOWN = 2

const namesOf = (names: readonly string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)

/** The requests this person may decide, each drawn as its row on the decisions panel. */
export function useStudentAsks(schoolId: string, today: string, canRead = true) {
  const inbox = useApprovalsInbox(schoolId, { canRead })
  const client = useQueryClient()
  const online = useOnlineStatus()
  const { made, saveOf } = useDecisions()

  const rows = (inbox.data?.items ?? []).flatMap((i): Array<Row & { child: string; coversToday: boolean }> => {
    const row = i.studentLeave && i.approve ? rowOf(i, today) : null
    const leave = i.studentLeave
    return row && leave ? [{ ...row, child: leave.studentId, coversToday: leave.fromDate <= today && today <= leave.toDate }] : []
  })
  const sent = [...made.values()].filter((d) => d.row.group === 'students' && d.saveId && !saveOf(d.row.id)).length
  useEffect(() => {
    if (sent > 0) void client.invalidateQueries({ predicate: (q) => q.queryKey[0] === 'approvals-inbox' })
  }, [sent, client])

  const unread = canRead && (inbox.state === 'failed' || (inbox.state === 'refused' && !!inbox.error) || !!inbox.data?.unavailable?.includes('student_leave'))

  return {
    rows,
    /** Set when the requests couldn't be read: reads them again. Never the same as none waiting. */
    retry: unread ? () => void inbox.refetch() : undefined,
    waiting: rows.filter((r) => !made.get(r.id)?.holding && (!!saveOf(r.id) || !made.has(r.id))).length,
    draw: (row: Row) => <Item row={row} schoolId={schoolId} decision={made.get(row.id)} save={saveOf(row.id)} online={online} href={() => null} formatMoney={String} />,
  }
}

export function StudentAsks({ schoolId, today, all }: { schoolId: string; today: string; all: string }) {
  const { rows, waiting: count, draw } = useStudentAsks(schoolId, today)

  const more = rows.slice(SHOWN)
  return (
    <div data-clarity-mask="true">
      <b className="block text-phone-subhead font-semibold leading-5.25">{count === 1 ? '1 student leave request' : `${count} student leave requests`}</b>
      <span className="mt-px block text-phone-footnote leading-4.5 text-text-secondary">
        {`They hear your answer in the app. Their homeroom teachers can decide them too.${more.length ? ` ${more.length} more: ${namesOf(more.map((r) => r.title))}.` : ''}`}
      </span>
      <ul className="m-0 mt-2.5 list-none divide-y divide-[rgb(var(--separator))] border-y border-[rgb(var(--separator))] p-0">
        {rows.slice(0, SHOWN).map((row) => (
          <li key={row.id} className="py-3">
            {draw(row)}
          </li>
        ))}
      </ul>
      <p className="m-0 mt-2.5 text-phone-footnote leading-4.5 text-text-secondary">Approving doesn’t change attendance. Attendance shows the leave beside the mark.</p>
      {more.length > 0 && <a className="inline-flex min-h-11 items-center text-sm font-medium text-[rgb(var(--tint-ink))]" href={all}>Open student leave</a>}
    </div>
  )
}
