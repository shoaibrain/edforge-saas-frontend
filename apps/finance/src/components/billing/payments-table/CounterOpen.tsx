/**
 * No payment yet today (F-4b empty): the counter is open, a search for the
 * student at the window, and the bills that fall due today, each one tap
 * from the counter with its amount filled in.
 */
import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Avatar, cn, focusRing } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useInvoices } from '@edforge/finance-services'

export interface CounterOpenProps {
  schoolId: string
  today: string
  money: (amount: number) => string
  onTake: (bill: { studentId: string; invoiceId: string; amount: number }) => void
}

export function CounterOpen({ schoolId, today, money, onTake }: CounterOpenProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`paymentsTable.empty.${key}`, o)
  const due = useInvoices(schoolId, { dueFrom: today, dueTo: today })
  const [q, setQ] = useState('')
  const bills = useMemo(
    () => (due.data?.items ?? []).filter((i) => i.amountDue > 0 && i.status !== 'draft' && i.status !== 'cancelled' && i.status !== 'written_off'),
    [due.data],
  )
  const shown = q.trim() ? bills.filter((i) => `${i.studentName ?? ''} ${i.invoiceNumber}`.toLowerCase().includes(q.trim().toLowerCase())) : bills
  return (
    <section className="mb-6 mt-2 grid items-start gap-7 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div>
        <h2 className="m-0 mb-1.5 text-2xl font-semibold leading-7.5 text-text-primary">{k('title')}</h2>
        <p className="m-0 mb-3 text-text-secondary">{bills.length > 0 ? k('due', { count: bills.length }) : k('body')}</p>
        {bills.length > 0 && (
          <label className="mb-4 mt-1 flex h-10 w-full max-w-105 items-center gap-2 rounded-xl bg-background-tertiary px-3 text-text-secondary focus-within:ring-2 focus-within:ring-border-focus">
            <Search className="h-4 w-4 flex-none" aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={k('find')} aria-label={k('find')} className="min-w-0 flex-1 bg-transparent text-sm text-text-primary outline-none placeholder:text-text-tertiary" />
          </label>
        )}
      </div>
      {bills.length > 0 && (
        <div>
          <h2 className="m-0 mb-2 text-lg font-semibold leading-6 text-text-primary">{k('expected')}</h2>
          <ul className="m-0 list-none overflow-hidden rounded-2xl bg-background-secondary p-0">
            {shown.map((i) => (
              <li key={i.id} className="flex min-h-14 items-center gap-3 border-b border-separator px-4 py-2 last:border-b-0">
                <Avatar name={i.studentName ?? ''} src={i.studentId ? personPicture('student', i.studentId) : undefined} size="md" decorative className="flex-none" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-text-primary" data-clarity-mask="true">
                    {i.studentName}
                  </span>
                  <span className="block truncate text-phone-footnote leading-4.5 text-text-secondary">{k('dueToday', { invoice: i.invoiceNumber })}</span>
                </span>
                <button type="button" onClick={() => onTake({ studentId: i.studentId, invoiceId: i.id, amount: i.amountDue })} className={cn('rounded font-semibold tabular-nums text-tint-ink hover:underline touch:min-h-11', focusRing)}>
                  {k('take', { amount: money(i.amountDue) })}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
