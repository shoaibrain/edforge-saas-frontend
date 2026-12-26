/** The Leave page's lists: what waits for an answer, who is away today, and a month's leave by week. */
import { useState } from 'react'
import { Hourglass } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useSchoolDate } from '@edforge/date-utils'
import { QueueSection, StatusWord } from '@edforge/ui'
import { MANY_WAITING, type LeaveGroup, type LeaveRow } from '../../lib/people'
import { useLeaveWords } from './leave-words'
import { StaffLeaveRow } from './StaffLeaveRow'

const AWAY_SHOWN = 3

type PhotoOf = (staffId: string) => string | null | undefined

/** The first rows of a long list, and the row that unfolds the rest. */
function useFirst(rows: readonly LeaveRow[], first: number) {
  const { t } = useTranslation('people')
  const { n } = useLeaveWords()
  const [open, setOpen] = useState(false)
  const rest = open ? 0 : Math.max(0, rows.length - first)
  return {
    shown: rest ? rows.slice(0, first) : rows,
    more: rest ? { label: t('leaveBoard.more', { n: n(rest) }), onPress: () => setOpen(true), opens: true } : undefined,
  }
}

export function WaitingList({ rows, decides, daysKnown, photoOf, answered }: {
  /** Oldest ask first. */
  rows: readonly LeaveRow[]
  /** The principal or an organization admin answers; a vice principal reads. */
  decides: boolean
  /** Whether the school's closed days are known for a request's dates; without them its length is left out. */
  daysKnown: (row: LeaveRow) => boolean
  photoOf: PhotoOf
  /** The request just answered, still marked. */
  answered?: string
}) {
  const { t } = useTranslation('people')
  const { n, range, type, asked } = useLeaveWords()
  const { shown, more } = useFirst(rows, MANY_WAITING)
  return (
    <QueueSection
      title={t(decides ? 'leaveBoard.waitingYou' : 'leaveBoard.waitingPrincipal')}
      count={rows.length}
      more={more}
      footnote={decides ? undefined : t('leaveBoard.principalDecides')}
    >
      {rows.length === 0 && (
        <div className="flex min-h-12 items-center px-4 py-2 text-phone-subhead leading-5.5 font-medium">{t(decides ? 'leaveBoard.nothingWaiting' : 'leaveBoard.noneWaitingReads')}</div>
      )}
      {shown.map((r) => (
        <StaffLeaveRow
          key={r.leave.leaveId}
          row={r}
          photoUrl={photoOf(r.leave.staffId)}
          sub={[type(r), range(r), r.days >= 1 && daysKnown(r) && t('leaveBoard.days', { count: r.days, n: n(r.days) })].filter(Boolean).join(' · ')}
          asked={asked(r.leave.createdAt)}
          selected={answered === r.leave.leaveId}
        />
      ))}
    </QueueSection>
  )
}

export function AwayToday({ rows, photoOf }: { rows: readonly LeaveRow[]; photoOf: PhotoOf }) {
  const { t } = useTranslation('people')
  const { type } = useLeaveWords()
  const { shown, more } = useFirst(rows, AWAY_SHOWN)
  if (rows.length === 0) return null
  return (
    <QueueSection heading="group" title={t('leaveBoard.awayToday')} more={more}>
      {shown.map((r) => (
        <StaffLeaveRow key={r.leave.leaveId} small row={r} photoUrl={photoOf(r.leave.staffId)} sub={type(r)} />
      ))}
    </QueueSection>
  )
}

export function LeaveByWeek({ groups, month, photoOf }: {
  groups: readonly LeaveGroup[]
  /** The month's name. */
  month: string
  photoOf: PhotoOf
}) {
  const { t } = useTranslation('people')
  const { format } = useSchoolDate()
  const { range, type } = useLeaveWords()
  return (
    <>
      {groups.map((g) => (
        <QueueSection key={g.from ?? g.group} heading="group" title={t(`leaveBoard.group.${g.group}`, { month, date: g.from && format(g.from, 'monthDay') })}>
          {g.rows.map((r) => (
            <StaffLeaveRow
              key={r.leave.leaveId}
              row={r}
              photoUrl={photoOf(r.leave.staffId)}
              sub={`${range(r)} · ${type(r)}`}
              end={r.state === 'wait' ? <StatusWord className="leading-5.5" tone="warning" label={t('leaveBoard.state.wait')} glyph={<Hourglass aria-hidden="true" />} /> : undefined}
            />
          ))}
        </QueueSection>
      ))}
    </>
  )
}
