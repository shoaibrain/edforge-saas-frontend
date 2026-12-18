/**
 * One request, decided (gap 3, screen "student-leave/queue", the panel): who
 * asked, the days on one week of the school calendar, the reason, then Turn
 * down or Approve N days. Turning down asks for a note the family reads. A
 * stale version (409) shows the latest with nothing to press; a refused
 * decision (403) says who decides. Approving writes no attendance.
 */
import { useState } from 'react'
import { Check, Lock } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { addIsoDays, formatSchoolDate, formatSchoolTime, localDigits } from '@edforge/date-utils'
import { isCode } from '@edforge/api-client/errors'
import type { StudentLeave } from '@edforge/api-client/school-life'
import { Avatar, Button, Drawer, InlineAlert, StatusWord, Textarea } from '@edforge/ui'
import { cn } from '@/lib/utils'
import { closedOn, leaveSpan, type ClosedDays } from '../parent-portal/leave/leave-days'
import { leaveRangeWords } from '../parent-portal/leave/leave-words'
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

const NE_WD = ['आइत', 'सोम', 'मङ्गल', 'बुध', 'बिही', 'शुक्र', 'शनि']
const weekdayShort = (iso: string, language: string) => {
  const d = new Date(`${iso}T00:00:00Z`)
  return language.startsWith('ne') ? NE_WD[d.getUTCDay()] : new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(d)
}
const dayNumber = (iso: string, language: string) => formatSchoolDate(iso, 'monthDay', { language }).split(' ').find((w) => /^[\d०-९]+$/.test(w)) ?? ''

export function LeaveDecisionSheet({ leave, name, classLine, today, bs, schoolDays, closed, language, online, onDecide, onQueue, onClose }: LeaveDecisionSheetProps) {
  const { t } = useTranslation('academics')
  const [declining, setDeclining] = useState(false)
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<'stale' | 'denied' | 'failed' | null>(null)
  const span = leaveSpan(leave.fromDate, leave.toDate, schoolDays, closed)
  const n = (v: number) => localDigits(String(v), language)
  const canDecide = mayDecide(leave) && problem !== 'stale' && problem !== 'denied'
  const first = name.split(' ')[0]
  const dates = leaveRangeWords(leave.fromDate, leave.toDate, { bs, language, join: (from, to) => t('leaveQueue.range', { from, to }) })
  const askedDay = leave.requestedAt.slice(0, 10)
  const asked =
    askedDay === today
      ? t('leaveQueue.todayAt', { time: formatSchoolTime(leave.requestedAt, { language }) })
      : `${formatSchoolDate(leave.requestedAt, 'weekday', { language })}, ${formatSchoolTime(leave.requestedAt, { language })}`
  const start = addIsoDays(leave.fromDate, -new Date(`${leave.fromDate}T00:00:00Z`).getUTCDay())
  const week = Array.from({ length: 7 }, (_, i) => addIsoDays(start, i))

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

  const sum = <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('leaveQueue.sumApprove', { name: first })}</p>
  let footer: React.ReactNode
  if (canDecide) {
    footer = (
      <div className="flex flex-col gap-3">
        {!online && <p className="m-0 text-sm font-semibold text-[rgb(var(--text-primary))]">{t('leaveQueue.offline')}</p>}
        {declining ? (
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('leaveQueue.sumReject')}</p>
        ) : (
          sum
        )}
        <div className="flex gap-2">
          {declining ? (
            <>
              <Button variant="secondary" size="lg" className="flex-1" onClick={() => setDeclining(false)} disabled={busy}>
                {t('leaveQueue.back2')}
              </Button>
              <Button size="lg" className="flex-[2]" onClick={() => void send('reject')} isLoading={busy}>
                {t('leaveQueue.rejectSend')}
              </Button>
            </>
          ) : (
            <>
              <Button variant="secondary" size="lg" className="flex-1" onClick={() => setDeclining(true)} disabled={busy}>
                {t('leaveQueue.reject')}
              </Button>
              <Button size="lg" className="flex-[2]" onClick={() => void send('approve')} isLoading={busy}>
                <Check className="h-4.5 w-4.5" aria-hidden="true" />
                {t('leaveQueue.approve', { count: span.schoolDays, n: n(span.schoolDays) })}
              </Button>
            </>
          )}
        </div>
      </div>
    )
  } else if (leave.status === 'pending' && problem !== 'stale') {
    footer = <p className="m-0 text-sm text-[rgb(var(--text-secondary))]"><b className="font-semibold text-[rgb(var(--text-primary))]">{t('leaveQueue.whoDecides')}</b></p>
  }

  return (
    <Drawer open onClose={onClose} title={declining ? t('leaveQueue.sheetTitleReject') : t('leaveQueue.sheetTitle')} presentation="auto" closeDisabled={busy} footer={footer}>
      <div className="flex flex-col" data-clarity-mask="true">
        {problem === 'stale' && <InlineAlert variant="warning" className="mb-4">{t('leaveQueue.stale')}</InlineAlert>}
        {problem === 'denied' && <InlineAlert variant="warning" className="mb-4">{t('leaveQueue.denied')}</InlineAlert>}
        {problem === 'failed' && <InlineAlert variant="danger" className="mb-4">{t('leaveQueue.failed')}</InlineAlert>}
        {leave.status !== 'pending' && (
          <StatusWord
            tone={leave.status === 'approved' ? 'success' : 'neutral'}
            label={t(`leaveQueue.status.${leave.status}`)}
            className="mb-3 self-start"
          />
        )}
        {/* The frame names the guardian ("Asked by Rina Tamang, her mother") and the admission number; the leave read carries only who asked by id (gap, listed in the PR). */}
        <div className="mb-3.5 flex items-center gap-3.5">
          <Avatar name={name} personId={leave.studentId} personKind="student" size="lg" decorative />
          <div className="min-w-0">
            <p className="m-0 text-lg font-semibold leading-6 text-[rgb(var(--text-primary))]">{name}</p>
            {classLine && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{classLine}</p>}
            <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{leave.requestedVia === 'school' ? t('leaveQueue.askedBySchool', { when: asked }) : t('leaveQueue.askedByFamily', { when: asked })}</p>
          </div>
        </div>
        <p className="ef-display m-0 text-lg font-semibold leading-6.5 text-[rgb(var(--text-primary))]">
          {t('leaveQueue.ptitle', { kind: t(`leaveQueue.kinds.${leave.category}`), days: t('leaveQueue.days', { count: span.schoolDays, n: n(span.schoolDays) }) })}
        </p>
        <p className="m-0 mb-2.5 mt-0.5 text-phone-subhead leading-5.5 text-[rgb(var(--text-primary))]">
          {dates.primary}
          {dates.secondary && <span className="text-[rgb(var(--text-tertiary))]"> · {dates.secondary}</span>}
        </p>
        <div className="mb-3 grid grid-cols-7 gap-1" role="group" aria-label={t('leaveQueue.weekLabel')}>
          {week.map((d) => {
            const inRange = d >= leave.fromDate && d <= leave.toDate
            const shut = closedOn(d, schoolDays, closed)
            return (
              <span key={d} className={cn('flex min-h-16 flex-col items-center gap-px rounded-[10px] py-1.5', inRange && 'bg-tint-soft')}>
                <small className={cn('text-2xs leading-3.5', inRange ? 'text-tint-ink' : 'text-[rgb(var(--text-secondary))]')}>{weekdayShort(d, language)}</small>
                <b
                  className={cn(
                    'text-base leading-5.5 tabular-nums',
                    inRange ? 'font-semibold text-tint-ink' : shut ? 'font-normal text-[rgb(var(--text-secondary))]' : 'font-medium text-[rgb(var(--text-primary))]',
                    d === today && 'underline decoration-2 underline-offset-[3px]',
                  )}
                >
                  {dayNumber(d, language)}
                </b>
                <em className={cn('px-0.5 text-center text-2xs not-italic leading-3.5', inRange ? 'text-tint-ink' : 'text-[rgb(var(--text-secondary))]')}>
                  {shut ? t('leaveQueue.closed') : inRange ? t('leaveQueue.away') : ''}
                </em>
              </span>
            )
          })}
        </div>
        {typeof leave.reason === 'string' && leave.reason ? (
          <>
            <blockquote className="m-0 rounded-xl bg-[rgb(var(--background-tertiary))] px-3.5 py-3 text-phone-subhead leading-5.5 text-[rgb(var(--text-primary))]">“{leave.reason}”</blockquote>
            <p className="m-0 mx-0.5 mt-1.5 text-xs text-[rgb(var(--text-tertiary))]">{t('leaveQueue.reasonFine')}</p>
          </>
        ) : (
          <p className="m-0 mt-3 flex items-start gap-2 text-sm text-[rgb(var(--text-secondary))]">
            <Lock className="mt-px h-4.5 w-4.5 flex-none" aria-hidden="true" />
            <span>{t('leaveQueue.reasonHidden', { name: first })}</span>
          </p>
        )}
        {/* The frame adds "No exams or tests on those days" and the term's attendance strip; neither has a read for one student yet (gap, listed in the PR). */}
        {leave.decisionNote && <p className="m-0 mt-3 rounded-xl bg-[rgb(var(--background-tertiary))] px-3 py-2.5 text-phone-subhead text-[rgb(var(--text-primary))]">“{leave.decisionNote}”</p>}
        {declining && canDecide && (
          <div className="mt-4 flex flex-col gap-1.5">
            <label htmlFor="leave-note" className="text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
              {t('leaveQueue.noteLabel')} <span className="font-normal">{t('leaveQueue.noteWho')}</span>
            </label>
            <Textarea id="leave-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={500} size="md" invalid={tried && !note.trim()} autoFocus data-clarity-mask="true" />
            {tried && !note.trim() && <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">{t('leaveQueue.noteRequired')}</p>}
          </div>
        )}
      </div>
    </Drawer>
  )
}
