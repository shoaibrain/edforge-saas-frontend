/**
 * "Students to follow up" on a leader's Today (#1628 R4B-3): the students
 * marked absent or late today, with the guardian to call. The list holds
 * families' phone numbers, so it is read only when asked for ("Show who"),
 * not with the page: Today's own reads are unchanged. Shown once some of
 * the day is marked.
 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button, GroupedList, GroupedListSkeleton, ListRow, OverviewPanel } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useChildReach } from '@edforge/finance-services'
import { schoolToday } from '@edforge/date-utils'
import { FOLLOW_UPS_PAGE, getFollowUps } from '../../services/home.service'
import { dialable, followUps, type FollowUp } from '../../lib/follow-ups'
import { useSettings } from '../../lib/shell-context'
import { useNum } from '../home/phone/hooks'

const followUpsKey = (schoolId: string, date: string) => ['home', 'follow-ups', schoolId, date] as const

function Contact({ row, schoolId }: { row: FollowUp; schoolId: string }) {
  const { t } = useTranslation('dashboard')
  const k = (key: string, o?: Record<string, unknown>) => t(`todayPage.followUp.${key}`, o)
  const reach = useChildReach(schoolId, row.studentId)
  const c = row.contact
  if (c === undefined) return null
  if (c === null) return <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">{k('noGuardian')}</span>
  const name = c.name ?? k('guardian')
  const may = reach(c)
  const tel = may === 'allowed' ? dialable(c.phone) : null
  return (
    <span className="flex flex-col items-end text-right">
      <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">{c.relationship ? k('named', { name, relationship: c.relationship }) : name}</span>
      {tel ? (
        <a
          href={`tel:${tel}`}
          aria-label={k('call', { name, student: row.name })}
          className="inline-flex min-h-11 items-center text-phone-subhead font-semibold tabular-nums text-[rgb(var(--state-success-fg))] no-underline hover:underline lg:min-h-0"
        >
          {c.phone}
        </a>
      ) : may === 'restricted' || may === 'unchecked' ? (
        <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">{k(may === 'restricted' ? 'restricted' : 'askOffice')}</span>
      ) : may === 'allowed' ? (
        <span className="text-phone-footnote text-[rgb(var(--text-tertiary))]">{k('noPhone')}</span>
      ) : null}
    </span>
  )
}

export function FollowUpSection({ schoolId, absent, phone }: { schoolId: string; absent: number | null; phone: boolean }) {
  const { t } = useTranslation('dashboard')
  const k = (key: string, o?: Record<string, unknown>) => t(`todayPage.followUp.${key}`, o)
  const num = useNum()
  const date = schoolToday(useSettings().timezone)
  const [open, setOpen] = useState(false)
  const read = useQuery({
    queryKey: followUpsKey(schoolId, date),
    queryFn: ({ signal }) => getFollowUps(schoolId, date, signal),
    enabled: open && !!schoolId,
    staleTime: 60 * 1000,
    retry: false,
  })
  const rows = read.data ? followUps(read.data.items ?? []) : null
  const title = k('title')
  const note = absent !== null && absent > 0 ? k('absent', { count: absent, n: num(absent) }) : undefined

  let body
  if (!open) {
    body = (
      <Button variant="secondary" size="sm" aria-expanded={false} onClick={() => setOpen(true)} className="self-start">
        {k('show')}
      </Button>
    )
  } else if (read.isError) {
    body = (
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-phone-subhead text-[rgb(var(--text-secondary))]">{k('failed')}</span>
        <Button variant="secondary" size="sm" onClick={() => void read.refetch()}>{k('retry')}</Button>
      </div>
    )
  } else if (!rows) {
    body = <GroupedListSkeleton label={k('loading')} />
  } else if (rows.length === 0) {
    body = <p className="m-0 text-phone-subhead text-[rgb(var(--text-secondary))]">{k('none')}</p>
  } else {
    body = (
      <div className="flex flex-col gap-2">
        <GroupedList>
          {rows.map((r) => (
            <ListRow
              key={r.studentId}
              title={r.name}
              subtitle={[r.classrooms.join(', '), k(r.status === 'absent' ? 'statusAbsent' : 'statusLate')].filter(Boolean).join(' · ')}
              value={<Contact row={r} schoolId={schoolId} />}
            />
          ))}
        </GroupedList>
        {read.data?.hasMore && <p className="m-0 text-phone-footnote text-[rgb(var(--text-secondary))]">{k('first', { n: num(FOLLOW_UPS_PAGE) })}</p>}
      </div>
    )
  }

  if (phone) {
    return (
      <section aria-label={title} className="mt-6 flex flex-col">
        <h2 className="mb-1.5 px-8 text-phone-footnote font-semibold uppercase text-[rgb(var(--text-secondary))]">
          {title}
          {note && <span className="font-normal normal-case"> · {note}</span>}
        </h2>
        <div className="flex flex-col px-4">{body}</div>
      </section>
    )
  }
  return (
    <OverviewPanel title={title} note={note}>
      <div className="flex flex-col">{body}</div>
    </OverviewPanel>
  )
}
