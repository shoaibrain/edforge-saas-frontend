/**
 * One request, decided (gap 3, screen "student-leave/queue"): the days on the
 * school calendar, who asked and why, then Approve N school days or Not
 * approve with a note the family reads. A stale version (409) shows the
 * latest with nothing to press; a refused decision (403) says who decides.
 * Approving writes no attendance: the class teacher marks the days excused.
 */
import { useState } from 'react'
import { Info } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate, formatSchoolTime, localDigits } from '@edforge/date-utils'
import { isCode } from '@edforge/api-client/errors'
import type { StudentLeave } from '@edforge/api-client/school-life'
import { Button, Drawer, InlineAlert, StatusWord, Textarea } from '@edforge/ui'
import { leaveSpan, monthOf, type ClosedDays } from '../parent-portal/leave/leave-days'
import { LeaveRangeCalendar } from '../parent-portal/leave/LeaveRangeCalendar'
import { shortDay } from '../parent-portal/leave/leave-words'
import { mayDecide } from './queue-model'

export interface LeaveDecisionSheetProps {
  leave: StudentLeave
  name: string
  classLine: string
  today: string
  bs: boolean
  schoolDays: readonly number[]
  closed: ClosedDays
  language: string
  online: boolean
  onDecide: (leave: StudentLeave, body: { action: 'approve' | 'reject'; note?: string }) => Promise<void>
  onQueue: (leave: StudentLeave, body: { action: 'approve' | 'reject'; note?: string }) => void
  onClose: () => void
}

export function LeaveDecisionSheet({ leave, name, classLine, today, bs, schoolDays, closed, language, online, onDecide, onQueue, onClose }: LeaveDecisionSheetProps) {
  const { t } = useTranslation('academics')
  const [month, setMonth] = useState(() => monthOf(leave.fromDate, bs))
  const [declining, setDeclining] = useState(false)
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<'stale' | 'denied' | 'failed' | null>(null)
  const span = leaveSpan(leave.fromDate, leave.toDate, schoolDays, closed)
  const n = (v: number) => localDigits(String(v), language)
  const range = leave.fromDate === leave.toDate ? shortDay(leave.fromDate, language) : t('leaveQueue.range', { from: shortDay(leave.fromDate, language), to: shortDay(leave.toDate, language) })
  const canDecide = mayDecide(leave) && problem !== 'stale' && problem !== 'denied'
  const first = name.split(' ')[0]
  const asked = `${formatSchoolDate(leave.requestedAt, 'weekday', { language })}, ${formatSchoolTime(leave.requestedAt, { language })}`
  const word =
    leave.status === 'pending'
      ? { tone: 'warning' as const, label: t('leaveQueue.status.pending') }
      : leave.status === 'approved'
        ? { tone: 'success' as const, label: t('leaveQueue.status.approved') }
        : { tone: 'neutral' as const, label: t(`leaveQueue.status.${leave.status}`) }

  const send = async (action: 'approve' | 'reject') => {
    setTried(true)
    const body = action === 'reject' ? { action, note: note.trim() } : { action }
    if (action === 'reject' && !note.trim()) return
    if (!online) return onQueue(leave, body)
    setBusy(true)
    setProblem(null)
    try {
      await onDecide(leave, body)
    } catch (err) {
      setProblem(isCode(err, 'LEAVE_CHANGED', 'LEAVE_STATUS_CONFLICT') ? 'stale' : isCode(err, 'LEAVE_DECISION_NOT_ALLOWED') ? 'denied' : 'failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={t('leaveQueue.sheetTitle', { name: first })}
      presentation="auto"
      closeDisabled={busy}
      footer={
        canDecide ? (
          <div className="flex flex-col gap-3">
            {!online && <p className="m-0 text-sm font-semibold text-[rgb(var(--text-primary))]">{t('leaveQueue.offline')}</p>}
            {declining ? (
              <>
                <Button className="min-h-11 w-full" onClick={() => void send('reject')} isLoading={busy}>
                  {t('leaveQueue.rejectSend', { name: first })}
                </Button>
                <Button variant="ghost" className="min-h-11 w-full" onClick={() => setDeclining(false)} disabled={busy}>
                  {t('leaveQueue.back2')}
                </Button>
              </>
            ) : (
              <>
                <Button className="min-h-11 w-full" onClick={() => void send('approve')} isLoading={busy}>
                  {t('leaveQueue.approve', { count: span.schoolDays, n: n(span.schoolDays) })}
                </Button>
                <Button variant="ghost" className="min-h-11 w-full" onClick={() => setDeclining(true)} disabled={busy}>
                  {t('leaveQueue.reject')}
                </Button>
              </>
            )}
          </div>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4" data-clarity-mask="true">
        {problem === 'stale' && <InlineAlert variant="warning">{t('leaveQueue.stale')}</InlineAlert>}
        {problem === 'denied' && <InlineAlert variant="warning">{t('leaveQueue.denied')}</InlineAlert>}
        {problem === 'failed' && <InlineAlert variant="danger">{t('leaveQueue.failed')}</InlineAlert>}
        <div className="flex flex-col gap-1">
          <StatusWord tone={word.tone} label={word.label} className="self-start" />
          <p className="ef-display m-0 text-xl text-[rgb(var(--text-primary))]">{name}</p>
          <p className="m-0 text-base text-[rgb(var(--text-secondary))]">
            {[classLine, `${t(`leaveQueue.kinds.${leave.category}`)} · ${range}`].filter(Boolean).join(' · ')}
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
          language={language}
        />
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
          <b className="font-semibold text-[rgb(var(--text-primary))]">{t('leaveQueue.schoolDays', { count: span.schoolDays, n: n(span.schoolDays) })}</b>{' '}
          {leave.requestedVia === 'school' ? t('leaveQueue.askedBySchool', { when: asked }) : t('leaveQueue.askedByFamily', { when: asked })}
        </p>
        {typeof leave.reason === 'string' ? (
          <div className="flex flex-col gap-1">
            <h3 className="m-0 text-sm font-semibold text-[rgb(var(--text-secondary))]">{t('leaveQueue.reason')}</h3>
            <p className="m-0 text-base text-[rgb(var(--text-primary))]">“{leave.reason}”</p>
          </div>
        ) : (
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('leaveQueue.reasonHidden', { name: first })}</p>
        )}
        {leave.decisionNote && <blockquote className="m-0 border-s-2 border-[rgb(var(--border-primary))] ps-3 text-base text-[rgb(var(--text-primary))]">“{leave.decisionNote}”</blockquote>}
        {declining && canDecide && (
          <div className="flex flex-col gap-2">
            <label htmlFor="leave-note" className="text-sm font-medium text-[rgb(var(--text-secondary))]">
              {t('leaveQueue.noteLabel')}
            </label>
            <Textarea id="leave-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={500} size="md" invalid={tried && !note.trim()} data-clarity-mask="true" />
            <span className="text-sm text-[rgb(var(--text-secondary))]">{t('leaveQueue.noteWho', { name: first })}</span>
            {tried && !note.trim() && <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">{t('leaveQueue.noteRequired')}</p>}
          </div>
        )}
        {(leave.status === 'approved' || canDecide) && (
          <p className="m-0 flex items-start gap-2 text-sm text-[rgb(var(--text-secondary))]">
            <Info className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
            <span>{t('leaveQueue.honest', { name: first })}</span>
          </p>
        )}
        {!mayDecide(leave) && leave.status === 'pending' && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('leaveQueue.whoDecides')}</p>}
      </div>
    </Drawer>
  )
}
