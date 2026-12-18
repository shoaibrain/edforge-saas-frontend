/**
 * One leave, opened: the days on the calendar, who decided and their note in
 * their own words, the family's reason, and the one next step. A waiting or
 * approved leave can be cancelled (asks first, danger text); a turned-down
 * one offers to ask again.
 */
import { useState } from 'react'
import { Info } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate, formatSchoolTime, localDigits } from '@edforge/date-utils'
import { isCode } from '@edforge/api-client/errors'
import type { StudentLeave } from '@edforge/api-client/school-life'
import { Button, Drawer, InlineAlert, StatusWord, useConfirm } from '@edforge/ui'
import { leaveSpan, monthOf, type ClosedDays } from './leave-days'
import { LeaveRangeCalendar } from './LeaveRangeCalendar'
import { leaveRangeWords, leaveStatusWord, shortDay } from './leave-words'

export interface LeaveDetailSheetProps {
  leave: StudentLeave
  childFirstName: string
  today: string
  bs: boolean
  schoolDays: readonly number[]
  closed: ClosedDays
  weekStartsOn?: number
  language: string
  onCancel: (leave: StudentLeave) => Promise<void>
  onAskAgain: () => void
  onClose: () => void
}

export function LeaveDetailSheet({ leave, childFirstName, today, bs, schoolDays, closed, weekStartsOn, language, onCancel, onAskAgain, onClose }: LeaveDetailSheetProps) {
  const { t } = useTranslation('portal')
  const { confirm, sheet } = useConfirm()
  const [month, setMonth] = useState(() => monthOf(leave.fromDate, bs))
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const span = leaveSpan(leave.fromDate, leave.toDate, schoolDays, closed)
  const n = (v: number) => localDigits(String(v), language)
  const day = (iso: string, style: 'long' | 'weekday' = 'long') => (style === 'long' ? formatSchoolDate(iso, 'long', { language, secondary: true }) : shortDay(iso, language))
  const range = leave.fromDate === leave.toDate ? day(leave.fromDate) : t('leave.range', { from: day(leave.fromDate, 'weekday'), to: day(leave.toDate) })
  const words = leaveRangeWords(leave.fromDate, leave.toDate, { bs, language, join: (from, to) => t('leave.range', { from, to }) })
  const word = leaveStatusWord(leave, t)
  const ended = leave.toDate < today
  const canCancel = (leave.status === 'pending' || leave.status === 'approved') && !ended
  const when = leave.decidedAt ? `${formatSchoolDate(leave.decidedAt, 'weekday', { language })}, ${formatSchoolTime(leave.decidedAt, { language })}` : null

  const cancel = async () => {
    const ok = await confirm({
      tier: 2,
      title: t('leave.cancelTitle', { name: childFirstName }),
      body: t('leave.cancelBody', { range, name: childFirstName }),
      confirmLabel: t('leave.cancelConfirm'),
      cancelLabel: t('leave.keep'),
    })
    if (!ok) return
    setBusy(true)
    setFailure(null)
    try {
      await onCancel(leave)
    } catch (err) {
      setFailure(isCode(err, 'LEAVE_CHANGED') ? t('leave.errors.changed') : isCode(err, 'LEAVE_ALREADY_TAKEN') ? t('leave.errors.taken') : t('leave.errors.cancel'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={t('leave.detailTitle', { name: childFirstName })}
      presentation="auto"
      closeDisabled={busy}
      footer={
        leave.status === 'rejected' ? (
          <Button className="min-h-12 w-full text-base font-semibold" onClick={onAskAgain}>
            {t('leave.askAgain')}
          </Button>
        ) : canCancel ? (
          <Button variant="ghost" className="min-h-11 w-full text-[rgb(var(--state-danger-fg))]" onClick={() => void cancel()} isLoading={busy}>
            {t('leave.cancelLeave')}
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4" data-clarity-mask="true">
        {failure && <InlineAlert variant="danger">{failure}</InlineAlert>}
        <div className="flex flex-col gap-1">
          <StatusWord tone={word.tone} label={word.label} className="self-start" />
          <p className="m-0 mt-1 text-phone-subhead font-bold text-[rgb(var(--text-primary))]">
            {t('leave.detailHead', { kind: t(`leave.kinds.${leave.category}`), count: span.schoolDays, n: n(span.schoolDays) })}
          </p>
          <p className="m-0 text-phone-subhead font-semibold text-[rgb(var(--text-primary))]">
            {words.primary}
            {words.secondary && <span className="font-normal text-[rgb(var(--text-tertiary))]"> · {words.secondary}</span>}
          </p>
        </div>
        <LeaveRangeCalendar
          month={month}
          onMonthChange={setMonth}
          range={{ from: leave.fromDate, to: leave.toDate }}
          today={today}
          bs={bs}
          schoolDays={schoolDays}
          closed={closed}
          weekStartsOn={weekStartsOn}
          language={language}
        />
        {(leave.status === 'approved' || leave.status === 'rejected') && (
          <p className="m-0 flex flex-col text-phone-subhead text-[rgb(var(--text-primary))]">
            {/* The frame puts the decider's face and name here; the leave read carries only their id (gap, #2200). */}
            <b className="font-semibold">{leave.status === 'approved' ? t('leave.approvedBy') : t('leave.rejectedBy')}</b>
            {when && <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">{when}</span>}
          </p>
        )}
        {leave.decisionNote && (
          <blockquote className="m-0 rounded-xl bg-[rgb(var(--background-tertiary))] px-3 py-2.5 text-phone-subhead text-[rgb(var(--text-primary))]">“{leave.decisionNote}”</blockquote>
        )}
        {leave.status === 'approved' && <Honest>{t('leave.honestApproved', { name: childFirstName })}</Honest>}
        {leave.status === 'rejected' && <Honest>{t('leave.honestRejected', { name: childFirstName })}</Honest>}
        {leave.status === 'pending' && <Honest>{t('leave.honestPending', { name: childFirstName })}</Honest>}
        {leave.reason && (
          <div className="flex flex-col gap-1">
            <h3 className="m-0 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{t('leave.yourReason')}</h3>
            <p className="m-0 text-phone-subhead text-[rgb(var(--text-primary))]">“{leave.reason}”</p>
          </div>
        )}
      </div>
      {sheet}
    </Drawer>
  )
}

function Honest({ children }: { children: React.ReactNode }) {
  return (
    <p className="m-0 flex items-start gap-2 text-sm text-[rgb(var(--text-secondary))]">
      <Info className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}
