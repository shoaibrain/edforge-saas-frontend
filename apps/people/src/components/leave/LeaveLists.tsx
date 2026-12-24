/** The Leave place's lists: what waits for an answer, who is away today, and a month's leave by week. */
import { useState } from 'react'
import { Hourglass } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { EmptyLine, QueueSection, StatusWord } from '@edforge/ui'
import { MANY_WAITING, type LeaveGroup, type LeaveRow } from '../../lib/people'
import { useLeaveWords } from './leave-words'
import { StaffLeaveRow } from './StaffLeaveRow'

const OLDEST = 3

type PhotoOf = (staffId: string) => string | null | undefined

export function WaitingList({ rows, decides, daysKnown, photoOf }: {
  /** Oldest ask first. */
  rows: readonly LeaveRow[]
  /** The principal or an organization admin answers; a vice principal reads. */
  decides: boolean
  /** Whether the school's closed days are known for a request's dates; without them its length is left out. */
  daysKnown: (row: LeaveRow) => boolean
  photoOf: PhotoOf
}) {
  const { t } = useTranslation('people')
  const { n, range, type, asked } = useLeaveWords()
  const [all, setAll] = useState(false)
  if (rows.length === 0) return <EmptyLine className="mb-6">{t(decides ? 'leaveBoard.noneWaiting' : 'leaveBoard.noneWaitingReads')}</EmptyLine>
  const shown = rows.length > MANY_WAITING && !all ? rows.slice(0, OLDEST) : rows
  const rest = rows.length - shown.length
  return (
    <QueueSection
      title={t(decides ? 'leaveBoard.waitingYou' : 'leaveBoard.waitingPrincipal')}
      count={shown.length}
      footnote={decides ? undefined : t('leaveBoard.principalDecides')}
      more={rest > 0 ? { label: t('leaveBoard.more', { n: n(rest) }), onPress: () => setAll(true) } : undefined}
    >
      {shown.map((r) => (
        <StaffLeaveRow
          key={r.leave.leaveId}
          row={r}
          photoUrl={photoOf(r.leave.staffId)}
          sub={[type(r), range(r), r.days >= 1 && daysKnown(r) && t('leaveBoard.days', { count: r.days, n: n(r.days) })].filter(Boolean).join(' · ')}
          asked={asked(r)}
        />
      ))}
    </QueueSection>
  )
}

export function AwayToday({ rows, photoOf }: { rows: readonly LeaveRow[]; photoOf: PhotoOf }) {
  const { t } = useTranslation('people')
  const { type } = useLeaveWords()
  if (rows.length === 0) return null
  return (
    <QueueSection heading="group" title={t('leaveBoard.awayToday')}>
      {rows.map((r) => (
        <StaffLeaveRow key={r.leave.leaveId} small row={r} photoUrl={photoOf(r.leave.staffId)} sub={type(r)} />
      ))}
    </QueueSection>
  )
}

export function LeaveByWeek({ groups, month, photoOf }: {
  groups: ReadonlyArray<{ group: LeaveGroup; rows: readonly LeaveRow[] }>
  /** The month's name. */
  month: string
  photoOf: PhotoOf
}) {
  const { t } = useTranslation('people')
  const { range, type } = useLeaveWords()
  return (
    <>
      {groups.map((g) => (
        <QueueSection key={g.group} heading="group" title={t(`leaveBoard.group.${g.group}`, { month })}>
          {g.rows.map((r) => (
            <StaffLeaveRow
              key={r.leave.leaveId}
              row={r}
              photoUrl={photoOf(r.leave.staffId)}
              sub={`${range(r)} · ${type(r)}`}
              end={r.state === 'wait' ? <StatusWord tone="warning" label={t('leaveBoard.state.wait')} glyph={<Hourglass aria-hidden="true" />} /> : undefined}
            />
          ))}
        </QueueSection>
      ))}
    </>
  )
}
