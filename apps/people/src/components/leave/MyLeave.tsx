/**
 * Leave › My leave: the signed-in person's own year. One sentence on where it
 * stands, the days themselves by month, what is ahead and what is over. The
 * school keeps no allowance, so no days left are shown.
 */
import { useState, type MouseEvent, type ReactNode } from 'react'
import { Check, Hourglass, Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolTime, localDigits, schoolDayOf, useSchoolDate } from '@edforge/date-utils'
import { useFeature } from '@edforge/api-client/features'
import { rowPhotoPath, useApiImage } from '@edforge/api-client/photos'
import { useDockPlace } from '@edforge/config/dock-place'
import { Avatar, EmptyState, ErrorState, OfflineLine, QueueListSkeleton, StatusWord, cn, focusRingInset, useHigToast, useIsPhone, useOnlineStatus, useQueueDevice } from '@edforge/ui'
import { usePrincipalName } from '../../hooks/usePeopleData'
import { useAskLeave } from '../../hooks/useAskLeave'
import { useOwnLeave } from '../../hooks/useOwnLeave'
import { calendarKindOf, dayNumber, monthName, schoolMonthOf, type LeaveRow, type OwnDayState, type OwnLeave } from '../../lib/people'
import { usePush } from '../../routes/phone/push'
import { AskForLeave } from './ask/AskForLeave'
import { LeaveFrame, type WhoseChoice } from './LeaveFrame'
import { useLeaveWords } from './leave-words'
import { useConfirm } from '../people-ui/confirm'

const LOOK: Record<OwnDayState, string> = {
  taken: 'bg-[rgb(var(--text-primary))] text-[rgb(var(--background-secondary))]',
  booked: 'shadow-[inset_0_0_0_1.5px_rgb(var(--text-primary))]',
  asked: 'border-[1.5px] border-dashed border-[rgb(var(--text-secondary))] text-[rgb(var(--text-secondary))]',
}
const STATES = ['taken', 'booked', 'asked'] as const
const ROW = 'flex min-h-12 items-center gap-3 bg-[rgb(var(--background-secondary))] px-4 py-2'
const GROUP = 'overflow-hidden rounded-[var(--radius-md)] bg-[rgb(var(--background-secondary))]'

/** The year so far as days that can be counted, under their months. */
function YearDays({ own }: { own: OwnLeave }) {
  const { t, i18n } = useTranslation('people')
  const { calendar } = useSchoolDate()
  const { n } = useLeaveWords()
  const kind = calendarKindOf(calendar)
  const locale = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const months = new Map<string, { name: string; days: OwnLeave['days'] }>()
  for (const d of own.days) {
    const month = schoolMonthOf(d.day, kind)
    const held = months.get(month.from) ?? { name: monthName(month, locale), days: [] }
    held.days.push(d)
    months.set(month.from, held)
  }
  return (
    <section className="mb-6">
      <div role="img" aria-label={t('leaveBoard.my.year', { count: own.taken, taken: n(own.taken), booked: n(own.booked), asked: n(own.asked) })} className={cn(GROUP, 'px-4.5 py-4')}>
        <ul className="m-0 flex list-none flex-wrap gap-x-7 gap-y-3.5 p-0">
          {[...months].map(([key, month]) => (
            <li key={key} className="flex flex-col gap-2">
              <span className="text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{month.name}</span>
              <span className="flex flex-wrap gap-1 md:gap-1.25">
                {month.days.map((d) => (
                  <span key={d.day} className={cn('inline-flex h-5.5 w-5.5 items-center justify-center rounded-[6px] text-2xs font-semibold tabular-nums md:h-7.5 md:w-7.5 md:rounded-lg md:text-xs md:leading-5.5', LOOK[d.state])}>
                    {n(dayNumber(d.day, kind))}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <p className="m-0 mx-0.5 mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-phone-footnote leading-5.5 text-[rgb(var(--text-secondary))]">
        {STATES.map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <i aria-hidden="true" className={cn('inline-block h-3 w-3 rounded-[3px]', LOOK[s])} />
            {t(`leaveBoard.my.${s}`)}
          </span>
        ))}
      </p>
    </section>
  )
}

function Rows({ title, footnote, rows, sub, end, action, opens }: {
  title: string
  footnote?: string
  rows: readonly LeaveRow[]
  sub?: (row: LeaveRow) => string
  end: (row: LeaveRow) => ReactNode
  /** A quiet action under a row, outside the row's own link. */
  action?: (row: LeaveRow) => ReactNode
  /** The rows open the person's own leave. */
  opens?: boolean
}) {
  const { type, range } = useLeaveWords()
  const push = usePush()
  if (rows.length === 0) return null
  return (
    <section aria-label={title} className="mb-6">
      <h2 className="ef-display m-0 mx-1 mb-2 text-lg leading-6.5 font-semibold">{title}</h2>
      <ul role="list" className={cn('m-0 list-none p-0', GROUP)}>
        {rows.map((r) => {
          const body = (
            <>
              <span className="min-w-0 flex-1">
                <span className="block text-phone-subhead leading-5.5 font-medium">{`${type(r)} · ${range(r)}`}</span>
                {sub && <span className="block text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{sub(r)}</span>}
              </span>
              {end(r)}
            </>
          )
          if (!opens) return <li key={r.leave.leaveId} className={ROW}>{body}</li>
          const { href, onPress } = push({ to: '/staff/$staffId', params: { staffId: r.leave.staffId }, search: { tab: 'leave' } })
          const click = (e: MouseEvent) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
            e.preventDefault()
            onPress()
          }
          return (
            <li key={r.leave.leaveId}>
              <a href={href} onClick={click} className={cn(ROW, 'text-inherit no-underline hover:bg-[rgb(var(--background-tertiary)/0.5)]', focusRingInset)}>{body}</a>
              {action?.(r)}
            </li>
          )
        })}
      </ul>
      {footnote && <p className="m-0 mx-4 mt-1.5 text-xs leading-4 text-[rgb(var(--text-tertiary))]">{footnote}</p>}
    </section>
  )
}

export function MyLeave({ schoolId, whose }: { schoolId: string; whose: WhoseChoice }) {
  const { t, i18n } = useTranslation('people')
  const { today, format } = useSchoolDate()
  const phone = useIsPhone()
  const device = useQueueDevice()
  const online = useOnlineStatus()
  const { n, asked, type, range } = useLeaveWords()
  const read = useOwnLeave(schoolId, today)
  const principal = usePrincipalName(schoolId) ?? t('leaveBoard.my.principal')
  const { own, account, staffId, isError, isLoading } = read
  const [asking, setAsking] = useState(false)
  const photo = useApiImage(account?.avatarUrl ? rowPhotoPath(account.avatarUrl) : null)
  // Leave is asked for on a staff record; a login without one has nothing to ask on.
  // The school's switch alone: asking is for any school that has it on.
  const canAsk = useFeature('acadStaffSelfLeave')
  const asks = canAsk && !!staffId
  const nothing = !isError && !isLoading && own.ahead.length + own.past.length === 0
  const action = asks && !nothing
  const offDock = device === 'desktop' || isError
  const ask = () => setAsking(true)
  const { takeBack } = useAskLeave(staffId ?? '')
  const { ask: confirm, sheet: confirmSheet } = useConfirm()
  const toast = useHigToast()
  const [taking, setTaking] = useState(false)
  const withdraw = async (r: LeaveRow) => {
    const sure = await confirm({
      title: t('leaveBoard.my.takeBackTitle'),
      body: `${type(r)} · ${range(r)}`,
      confirmLabel: t('leaveBoard.my.takeItBack'),
      cancelLabel: t('leaveBoard.my.keep'),
      tone: 'danger',
    })
    if (!sure) return
    setTaking(true)
    try {
      await takeBack(r.leave.leaveId, t('leaveBoard.ask.undoReason'))
      toast({ message: t('leaveBoard.ask.undone', { name: principal }) })
    } catch {
      toast({ message: t('leaveBoard.ask.undoFailed', { name: principal }) })
    } finally {
      setTaking(false)
    }
  }
  useDockPlace({ shape: 'list', kind: 'Leave', self: true, asks: isError || nothing, jobs: action && !offDock ? { 'Ask for leave': { onPress: ask, icon: Plus } } : {} })

  const takeBackButton = (r: LeaveRow) =>
    r.state === 'wait' ? (
      <button type="button" className="ef-btn plain mx-2" disabled={!online || taking} onClick={() => void withdraw(r)}>
        {t('leaveBoard.my.takeItBack')}
      </button>
    ) : null

  const askButton = (className: string) => (
    <button type="button" className={cn('ef-btn', className)} onClick={ask}>
      <Plus aria-hidden="true" />
      {t('leaveBoard.my.ask')}
    </button>
  )

  const lead = () => {
    const count = (key: string, v: number) => t(`leaveBoard.my.${key}`, { count: v, n: n(v), name: principal })
    const more = own.taken > 0 ? 'more' : 'approvedDays'
    const parts = [own.booked > 0 && count(more, own.booked), own.asked > 0 && count(own.booked > 0 ? 'waiting' : 'waitingDays', own.asked)].filter(Boolean)
    const rest = parts.length === 2 ? t('leaveBoard.my.both', { first: parts[0], second: parts[1] }) : parts[0] && t('leaveBoard.my.one', { first: parts[0] })
    return [own.taken > 0 ? count('away', own.taken) : t('leaveBoard.my.notAway'), rest].filter(Boolean).join(' ')
  }
  const length = (r: LeaveRow) => t('leaveBoard.student.days', { count: r.days, n: n(r.days) })
  const aheadLine = (r: LeaveRow) => {
    if (r.state === 'wait') return [asked(r.leave.createdAt), length(r), t('leaveBoard.my.goesTo', { name: principal })].filter(Boolean).join(' · ')
    const day = schoolDayOf(r.leave.approvedAt)
    return [length(r), day && t('leaveBoard.my.approvedOn', { date: format(day, 'monthDay') })].filter(Boolean).join(' · ')
  }

  const body = () => {
    if (isError) return <ErrorState title={t('leaveBoard.my.error')} onRetry={read.refetch} />
    if (isLoading) {
      return (
        <div aria-busy="true">
          <span role="status" className="sr-only">{t('leaveBoard.my.loading')}</span>
          <QueueListSkeleton />
        </div>
      )
    }
    const offline = !online && !asking && read.asOf && (
      <OfflineLine offline savesHere={false} note={t('leaveBoard.offline')} className="mb-3" asOf={formatSchoolTime(new Date(read.asOf), { language: i18n.language })} />
    )
    if (nothing) {
      const name = [account?.firstName, account?.lastName].filter(Boolean).join(' ')
      return (
        <>
          {offline}
          <EmptyState
            face={<Avatar decorative name={name} photoUrl={photo} className="mb-1.5 h-18 w-18 text-2xl" />}
            title={t('leaveBoard.my.emptyTitle')}
            description={t('leaveBoard.my.empty')}
            action={asks && askButton('filled')}
          />
        </>
      )
    }
    return (
      <>
        {offline}
        <div className="grid items-start md:grid-cols-[7fr_5fr] md:gap-6">
          <div>
            <h2 className="ef-display m-0 mb-5.5 md:mt-1 max-w-[32ch] text-phone-title3 leading-7 tracking-[-.01em] md:text-phone-title2 md:leading-8">{lead()}</h2>
            <YearDays own={own} />
          </div>
          <div>
            <Rows
              title={t('leaveBoard.my.ahead')}
              rows={own.ahead}
              opens
              sub={aheadLine}
              action={asks ? takeBackButton : undefined}
              end={(r) =>
                r.state === 'wait' ? (
                  <StatusWord tone="warning" label={t('leaveBoard.state.wait')} glyph={<Hourglass aria-hidden="true" />} />
                ) : (
                  <StatusWord tone="success" label={t('leaveBoard.state.ok')} glyph={<Check aria-hidden="true" />} />
                )
              }
              footnote={asks ? t('leaveBoard.my.takeBack') : undefined}
            />
            <Rows
              title={t('leaveBoard.my.past')}
              rows={own.past}
              end={(r) => <span className="flex-none text-phone-footnote leading-4.5 whitespace-nowrap tabular-nums text-[rgb(var(--text-secondary))]">{t('leaveBoard.days', { count: r.days, n: n(r.days) })}</span>}
            />
          </div>
        </div>
      </>
    )
  }

  const header = asks && !phone && (offDock || asking) && !nothing && askButton(cn('mt-3 touch:text-base touch:leading-5.5', isError || asking ? 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]' : 'filled'))
  return (
    <LeaveFrame sub={read.yearName && t('leaveBoard.my.yearName', { name: localDigits(read.yearName, i18n.language) })} action={header} whose={whose}>
      {body()}
      {asking && !online && <span data-page-offline="" hidden />}
      {asks && <AskForLeave open={asking} onClose={() => setAsking(false)} schoolId={schoolId} staffId={staffId} principal={principal} />}
      {confirmSheet}
    </LeaveFrame>
  )
}
