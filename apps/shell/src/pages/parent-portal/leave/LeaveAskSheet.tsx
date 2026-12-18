/**
 * Ask for a child's leave (gap 3, screen "student-leave/ask"): kind, days on
 * the child's school calendar, a few words for the class teacher. A side
 * panel on tablet and desktop, a sheet on the phone. The footer names who
 * decides and says the honest rule: approved leave doesn't mark attendance,
 * the class teacher marks the days excused.
 *
 * Offline, the ask is kept on this device and sends itself (save queue). A
 * replay the server already has answers LEAVE_OVERLAPS, which is the same ask.
 */
import { useState } from 'react'
import { CircleAlert } from 'lucide-react'
import { STUDENT_LEAVE_CATEGORIES, type StudentLeaveCategory } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate, localDigits, weekdayName } from '@edforge/date-utils'
import { isCode, readApiError } from '@edforge/api-client/errors'
import { Button, Drawer, InlineAlert, Textarea, focusRingInset } from '@edforge/ui'
import { cn } from '@/lib/utils'
import { askProblem, leaveSpan, monthOf, pickDay, type ClosedDays, type MonthRef } from './leave-days'
import { LeaveRangeCalendar } from './LeaveRangeCalendar'
import { leaveRangeWords, shortDay } from './leave-words'

export interface LeaveAskDraft {
  category: StudentLeaveCategory
  from: string
  to: string
  reason: string
}

export interface LeaveAskSheetProps {
  childFirstName: string
  today: string
  bs: boolean
  schoolDays: readonly number[]
  closed: ClosedDays
  weekStartsOn?: number
  language: string
  online: boolean
  /** The pending send; resolves when the server has it, rejects with its answer. */
  onSend: (draft: LeaveAskDraft) => Promise<void>
  /** Offline: keep the ask on this device to send itself. */
  onQueue: (draft: LeaveAskDraft) => void
  onClose: () => void
  initial?: Partial<LeaveAskDraft>
}

export function LeaveAskSheet({
  childFirstName,
  today,
  bs,
  schoolDays,
  closed,
  weekStartsOn,
  language,
  online,
  onSend,
  onQueue,
  onClose,
  initial,
}: LeaveAskSheetProps) {
  const { t } = useTranslation('portal')
  const [category, setCategory] = useState<StudentLeaveCategory | null>(initial?.category ?? null)
  const [range, setRange] = useState<{ from: string; to: string } | null>(initial?.from ? { from: initial.from, to: initial.to ?? initial.from } : null)
  const [picking, setPicking] = useState<'from' | 'to'>(initial?.from ? 'from' : 'from')
  const [month, setMonth] = useState<MonthRef>(() => monthOf(initial?.from ?? today, bs))
  const [reason, setReason] = useState(initial?.reason ?? '')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const n = (v: number) => localDigits(String(v), language)
  const day = (iso: string, style: 'long' | 'weekday' = 'long') => (style === 'long' ? formatSchoolDate(iso, 'long', { language, secondary: true }) : shortDay(iso, language))

  // A closed day named inside the asked range: "Friday 10", its month already said above.
  const dayInRange = (iso: string) => `${weekdayName(new Date(`${iso}T00:00:00Z`).getUTCDay(), language)} ${formatSchoolDate(iso, 'monthDay', { language }).split(' ').find((w) => /^[\d०-९]+$/.test(w)) ?? ''}`.trim()
  const words = range ? leaveRangeWords(range.from, range.to, { bs, language, join: (from, to) => t('leave.range', { from, to }) }) : null
  const span = range ? leaveSpan(range.from, range.to, schoolDays, closed) : null
  const problem = range ? askProblem(range.from, range.to, today, schoolDays, closed) : null
  const missing = { category: !category, range: !range, reason: !reason.trim() }
  const ready = !missing.category && !missing.range && !missing.reason && !problem

  const pick = (d: string) => {
    const next = pickDay(range, d, picking)
    setRange(next.range)
    setPicking(next.next)
    setFailure(null)
  }

  const send = async () => {
    setTried(true)
    if (!ready || !category || !range) return
    const draft = { category, from: range.from, to: range.to, reason: reason.trim() }
    if (!online) {
      onQueue(draft)
      return
    }
    setBusy(true)
    setFailure(null)
    try {
      await onSend(draft)
    } catch (err) {
      if (isCode(err, 'LEAVE_OVERLAPS')) setFailure(t('leave.errors.overlaps'))
      else if (isCode(err, 'LEAVE_TOO_LONG', 'LEAVE_DATES_OUT_OF_RANGE')) setFailure(t('leave.errors.dates'))
      else setFailure(readApiError(err).status === 403 ? t('leave.errors.notAllowed') : t('leave.errors.send'))
    } finally {
      setBusy(false)
    }
  }

  const closedWords = span?.closed.length
    ? span.closed
        .map((c) => (c.name ? t('leave.closedNamed', { day: dayInRange(c.day), name: c.name }) : t('leave.closedWeekly', { day: dayInRange(c.day) })))
        .join(t('leave.and'))
    : null
  const count = span?.schoolDays ?? 0
  const label = !range || problem ? t('leave.askButton') : t('leave.askDays', { count, n: n(count) })

  return (
    <Drawer
      open
      onClose={onClose}
      title={t('leave.askTitle')}
      presentation="auto"
      closeDisabled={busy}
      footer={
        <div className="flex flex-col gap-3">
          {/* The frame shows the class teacher's face and name here ("Prakash Rai, Aarav's class teacher, decides"); the parent's student read has no class teacher yet (gap, #2200). */}
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
            <b className="font-semibold text-[rgb(var(--text-primary))]">{t('leave.decides', { name: childFirstName })}</b> {t('leave.answerHere')}
          </p>
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
            {online ? t('leave.honest', { name: childFirstName }) : <b className="font-semibold text-[rgb(var(--text-primary))]">{t('leave.offline')}</b>}
          </p>
          <Button className="min-h-12 w-full text-base font-semibold" onClick={() => void send()} isLoading={busy} aria-disabled={tried && !ready ? true : undefined}>
            {label}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {failure && <InlineAlert variant="danger">{failure}</InlineAlert>}

        <div role="radiogroup" aria-label={t('leave.kind')} className="flex flex-col gap-2">
          <span aria-hidden="true" className="text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
            {t('leave.kind')}
          </span>
          <div className="flex flex-wrap gap-2">
            {STUDENT_LEAVE_CATEGORIES.map((kind) => {
              const on = category === kind
              return (
                <button
                  key={kind}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setCategory(kind)}
                  className={cn(
                    'inline-flex min-h-11 items-center rounded-full px-3.5 text-sm font-medium',
                    focusRingInset,
                    on ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]',
                  )}
                >
                  {t(`leave.kinds.${kind}`)}
                </button>
              )
            })}
          </div>
          {tried && missing.category && <FieldError>{t('leave.errors.kind')}</FieldError>}
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{t('leave.days')}</span>
          <p className="m-0 text-phone-subhead font-semibold leading-snug text-[rgb(var(--text-primary))]" aria-live="polite">
            {words ? (
              <>
                {words.primary}
                {words.secondary && <span className="font-normal text-[rgb(var(--text-tertiary))]"> · {words.secondary}</span>}
              </>
            ) : (
              <span className="font-normal text-[rgb(var(--text-secondary))]">{t('leave.pickDays')}</span>
            )}
          </p>
          {problem && (
            <FieldError>
              {problem.key === 'tooLong'
                ? t('leave.errors.tooLong', { days: n(problem.days), last: day(problem.lastDay, 'weekday') })
                : problem.key === 'tooEarly'
                  ? t('leave.errors.tooEarly', { first: day(problem.firstDay, 'weekday') })
                  : problem.key === 'tooLate'
                    ? t('leave.errors.tooLate', { last: day(problem.lastDay, 'weekday') })
                    : t('leave.errors.noSchoolDays')}
            </FieldError>
          )}
          <LeaveRangeCalendar
            month={month}
            onMonthChange={setMonth}
            range={range}
            onPick={pick}
            today={today}
            bs={bs}
            schoolDays={schoolDays}
            closed={closed}
            weekStartsOn={weekStartsOn}
            language={language}
            lastAllowed={problem?.key === 'tooLong' ? problem.lastDay : undefined}
          />
          {span && !problem && (
            <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
              <b className="font-semibold text-[rgb(var(--text-primary))]">{t('leave.schoolDays', { count, n: n(count) })}</b>
              {closedWords && ` ${t('leave.notCountedLine', { days: closedWords })}`}
            </p>
          )}
          {tried && missing.range && <FieldError>{t('leave.errors.days')}</FieldError>}
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="leave-reason" className="text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
            {t('leave.reason')}
          </label>
          <Textarea
            id="leave-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            maxLength={1000}
            size="md"
            invalid={tried && missing.reason}
            data-clarity-mask="true"
            aria-invalid={tried && missing.reason ? true : undefined}
          />
          <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">{t('leave.reasonWho')}</span>
          {tried && missing.reason && <FieldError>{t('leave.errors.reason')}</FieldError>}
        </div>
      </div>
    </Drawer>
  )
}

function FieldError({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="m-0 flex items-start gap-1.5 text-sm text-[rgb(var(--state-danger-fg))]">
      <CircleAlert className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}
