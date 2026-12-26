/**
 * One account at a glance: what the child owes by age, the open invoices
 * oldest first, the family, and Take a payment or Open account. The child's
 * open invoices are read when the quick look opens (`useStudentPayables`,
 * the read Take a payment makes), never for the whole list (S4-07).
 */
import { Link } from '@tanstack/react-router'
import { personPicture } from '@edforge/ui/avatar'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, QuickLookPanel, StackBar } from '@edforge/ui'
import { useStudentFamily, useStudentPayables } from '@edforge/finance-services'
import { FollowUpActions, FollowUpCell } from '../follow-up/FollowUpCell'
import { ageBuckets, daysPastDue, dayLabel, type CalendarKind } from '../../../lib/finance'
import type { AccountRow } from './accounts-view'
import { PayerPhone } from './PayerPhone'
import { ReadFailed } from '../../shared/ReadFailed'

export function AccountQuickLook({ row, schoolId, today, calendar, lang, money, gradeLabel, onClose, returnFocus, onPay, onOpen, onRemind, onPromise }: {
  row: AccountRow
  schoolId: string
  today: string
  calendar: CalendarKind
  lang: 'en' | 'ne'
  money: (n: number) => string
  gradeLabel: (g: string) => string
  onClose: () => void
  returnFocus: () => void
  /** Absent for someone who takes no payments. */
  onPay?: () => void
  onOpen: () => void
  /** With the server's follow-up ranking: the reasons, a message and a promise. */
  onRemind?: () => void
  onPromise?: () => void
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountsList.${key}`, o)
  const familyRead = useStudentFamily(schoolId, row.account.studentId)
  const family = familyRead.data
  const payables = useStudentPayables(schoolId, row.account.studentId)
  const open = payables.data?.openInvoices ?? []
  const a = ageBuckets(open, today, row.previous)
  const siblings = (family?.siblings ?? []).filter((s) => s.studentId !== row.account.studentId)
  return (
    <QuickLookPanel
      label={k('quick.label')}
      title={<span className="truncate font-semibold text-[rgb(var(--text-primary))]">{row.name}</span>}
      onClose={onClose}
      closeLabel={k('quick.close')}
      returnFocus={returnFocus}
      top={
        <>
          <span className="flex items-center gap-3">
            <Avatar decorative name={row.name || '?'} size="md" src={personPicture('student', row.account.studentId)} />
            <span className="min-w-0 text-sm text-[rgb(var(--text-secondary))]">
              {row.grade ? gradeLabel(row.grade) : ''}
            </span>
          </span>
          <span className="flex items-baseline gap-2">
            <b className="text-2xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{money(row.owed)}</b>
            {payables.isSuccess && <span className="text-sm text-[rgb(var(--text-secondary))]">{a.oldestDaysLate > 0 ? k('quick.late', { count: a.oldestDaysLate, amount: money(a.late) }) : k('quick.owed')}</span>}
          </span>
          {a.total > 0 && (
            <StackBar
              label={k('table.ageBar', { notDue: money(a.notDue), late: money(a.late) })}
              parts={[{ value: a.notDue, tone: 'rest' }, { value: a.d1_30 + a.d31_60, tone: 'part' }, { value: a.d60plus, tone: 'red' }, { value: a.previousDues, tone: 'violet' }]}
            />
          )}
        </>
      }
      actions={
        <div className="flex flex-wrap gap-2">
          {row.owed > 0 && onPay && <Button onClick={onPay} className="flex-1">{k('quick.pay')}</Button>}
          <Button variant="secondary" onClick={onOpen}>{k('quick.open')}</Button>
          {onPromise && <FollowUpActions name={row.name} t={t} onRemind={onRemind} onPromise={onPromise} />}
        </div>
      }
    >
      <ReadFailed reads={[payables]} title={t('loadFailed.bills')} />
      <ReadFailed reads={[familyRead]} title={t('loadFailed.family')} />
      {row.contact && (
        <p className="text-sm text-[rgb(var(--text-primary))]" data-clarity-mask="true">
          {row.contact.name}
          {row.contact.phone && (
            <>
              {' · '}
              <PayerPhone contact={row.contact} studentId={row.account.studentId} className="tabular-nums text-tint hover:underline" />
            </>
          )}
        </p>
      )}
      {onPromise && <FollowUpCell account={row.account} t={t} dayLabel={(iso) => dayLabel(iso, calendar, lang)} />}
      <div>
        <p className="mb-1.5 text-sm font-semibold text-[rgb(var(--text-secondary))]">{k('quick.oldest')}</p>
        <ul className="flex flex-col gap-1.5 text-sm">
          {row.previous > 0 && (
            <li className="flex justify-between gap-3"><span className="text-[rgb(var(--text-primary))]">{k('quick.previous')}</span><span className="tabular-nums">{money(row.previous)}</span></li>
          )}
          {open.slice(0, 6).map((inv) => {
            const late = daysPastDue(inv.dueDate, today)
            return (
              <li key={inv.id} className="flex justify-between gap-3">
                <span className="min-w-0">
                  <Link to="/invoices/$invoiceId" params={{ invoiceId: inv.id }} className="block truncate font-mono text-xs font-semibold text-[rgb(var(--tint-ink))] hover:underline">{inv.invoiceNumber}</Link>
                  <span className="block truncate text-xs text-[rgb(var(--text-tertiary))]">
                    {[inv.billingPeriod, late > 0 ? k('table.daysLate', { count: late }) : k('quick.due', { date: dayLabel(inv.dueDate, calendar, lang) })].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="tabular-nums">{money(inv.amountDue)}</span>
              </li>
            )
          })}
          {payables.isSuccess && open.length === 0 && row.previous === 0 && <li className="text-[rgb(var(--text-tertiary))]">{k('quick.nothing')}</li>}
        </ul>
      </div>
      {family?.family && (
        <div>
          <p className="mb-1.5 text-sm font-semibold text-[rgb(var(--text-secondary))]">{k('quick.family', { name: family.family.name })}</p>
          <ul className="flex flex-col gap-1 text-sm">
            {siblings.length === 0 && <li className="text-[rgb(var(--text-tertiary))]">{k('quick.onlyChild')}</li>}
            {siblings.map((s) => (
              <li key={s.studentId}>
                <Link to="/accounts/$studentId" params={{ studentId: s.studentId }} className="text-[rgb(var(--tint-ink))] hover:underline">{s.studentName}</Link>
                {s.gradeLevel && <span className="text-xs text-[rgb(var(--text-tertiary))]"> · {gradeLabel(s.gradeLevel)}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </QuickLookPanel>
  )
}
