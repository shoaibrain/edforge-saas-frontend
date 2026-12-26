/**
 * The credit note beside the list: what is left of what was granted, for
 * whom and why, when it is in effect, which invoices it went to, and the
 * ways to apply it, open the student's account or cancel it.
 */
import { Link } from '@tanstack/react-router'
import { personPicture } from '@edforge/ui/avatar'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, QuickLookBlock, QuickLookLine, QuickLookPanel, StackBar, cn } from '@edforge/ui'
import { formatSchoolDate, type SchoolDateOptions } from '@edforge/date-utils'
import type { CreditNote } from '@edforge/types'
import { STATE_PILL, appliedOf, appliesToInvoices, isEnded, stateOf } from './credit-note-view'
import { SchoolDay } from './SchoolDay'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

export interface CreditNoteQuickLookProps {
  note: CreditNote
  studentName?: string
  approverName?: string
  /** Numbers of the invoices it went to, by invoice id; an unknown one reads "Open invoice". */
  invoiceNumbers?: Record<string, string | undefined>
  today: string
  dates: SchoolDateOptions
  money: (n: number) => string
  onClose: () => void
  returnFocus?: () => void
  /** Absent when it cannot be applied now, or the user may not. */
  onApply?: () => void
  /** Absent when it cannot be cancelled, or the user may not. */
  onCancel?: () => void
}

export function CreditNoteQuickLook({ note, studentName, approverName, invoiceNumbers = {}, today, dates, money, onClose, returnFocus, onApply, onCancel }: CreditNoteQuickLookProps) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`creditNotes.${key}`, vals(o))
  const state = stateOf(note, today)
  const applied = appliedOf(note)
  const day = (iso: string) => formatSchoolDate(iso, 'medium', dates)
  const warn = !appliesToInvoices(note)
    ? k('quick.notApplicable', { type: k(`types.${note.type}`) })
    : state === 'upcoming'
      ? k('quick.upcoming', { date: day(note.effectiveDate) })
      : state === 'expired'
        ? k('quick.expired', { date: day(note.expiryDate ?? '') })
        : null
  const applications = note.appliedToInvoices ?? []

  return (
    <QuickLookPanel
      label={k('quick.label')}
      title={<span className="truncate font-sans font-semibold">{k(`types.${note.type}`)}</span>}
      status={<span className={cn('inline-flex h-6 items-center rounded-full px-2.5 text-xs font-bold', STATE_PILL[state])}>{k(`state.${state}`)}</span>}
      onClose={onClose}
      closeLabel={k('quick.close')}
      returnFocus={returnFocus}
      top={
        <>
          <span className="flex items-center gap-3">
            <Avatar decorative name={studentName || '?'} size="md" src={personPicture('student', note.studentId)} />
            <span className="min-w-0">
              <b className="block truncate text-[rgb(var(--text-primary))]">{studentName ?? k('table.unnamed')}</b>
              <span className="block truncate text-xs text-[rgb(var(--text-secondary))]">{note.description}</span>
            </span>
          </span>
          <span className="flex items-baseline gap-2">
            <b className="text-2xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{money(note.remainingAmount)}</b>
            <span className="text-sm text-[rgb(var(--text-secondary))]">{k(isEnded(state) ? 'quick.notUsedOf' : 'quick.leftOf', { amount: money(note.amount) })}</span>
          </span>
          {!isEnded(state) && <StackBar label={k('quick.bar', { applied: money(applied), left: money(note.remainingAmount) })} parts={[{ value: applied, tone: 'done' }, { value: note.remainingAmount, tone: 'part' }]} />}
        </>
      }
      actions={
        onApply || onCancel ? (
          <div className="flex flex-wrap gap-2">
            {onApply && <Button onClick={onApply} className="flex-1">{k('quick.apply')}</Button>}
            {onCancel && <Button variant="outline" onClick={onCancel}>{k('quick.cancel')}</Button>}
          </div>
        ) : undefined
      }
      footer={
        <Link to="/accounts/$studentId" params={{ studentId: note.studentId }} className="text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline">
          {k('quick.account')}
        </Link>
      }
    >
      {warn && (
        <div role="note" className="rounded-xl bg-[rgb(var(--state-warning-bg))] px-3 py-2.5 text-sm text-[rgb(var(--state-warning-fg))]">{warn}</div>
      )}
      <QuickLookBlock title={k('quick.details')}>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-[rgb(var(--text-secondary))]">{k('quick.from')}</dt>
          <dd className="text-right text-[rgb(var(--text-primary))]"><SchoolDay value={note.effectiveDate} options={dates} /></dd>
          <dt className="text-[rgb(var(--text-secondary))]">{k('quick.until')}</dt>
          <dd className="text-right text-[rgb(var(--text-primary))]">{note.expiryDate ? <SchoolDay value={note.expiryDate} options={dates} /> : k('table.noEnd')}</dd>
          {note.fundingSource && (
            <>
              <dt className="text-[rgb(var(--text-secondary))]">{k('quick.funding')}</dt>
              <dd className="text-right text-[rgb(var(--text-primary))]">{note.fundingSource}</dd>
            </>
          )}
          <dt className="text-[rgb(var(--text-secondary))]">{k('quick.approved')}</dt>
          <dd className="text-right text-[rgb(var(--text-primary))]">{[approverName, day(note.createdAt)].filter(Boolean).join(' · ')}</dd>
        </dl>
      </QuickLookBlock>
      <QuickLookBlock title={k('quick.applications')}>
        {applications.length === 0 ? (
          <p className="text-sm text-[rgb(var(--text-secondary))]">{k('quick.noApplications')}</p>
        ) : (
          applications.map((a, i) => (
            <QuickLookLine
              key={`${a.invoiceId}-${i}`}
              label={
                <Link to="/invoices/$invoiceId" params={{ invoiceId: a.invoiceId }} search={{}} className="font-semibold text-[rgb(var(--tint-ink))] hover:underline">
                  {invoiceNumbers[a.invoiceId] ?? k('quick.openInvoice')}
                </Link>
              }
              sub={day(a.appliedAt)}
              value={money(a.amount)}
            />
          ))
        )}
      </QuickLookBlock>
    </QuickLookPanel>
  )
}
