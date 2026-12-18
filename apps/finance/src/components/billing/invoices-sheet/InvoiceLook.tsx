/**
 * One bill beside the list (F-4a quick look): what it is for, what is left
 * and how late, the family's other open bills, then its lines, the due day,
 * what was paid so far and last, the reminders and the plan. The accountant's
 * filled step is Take; a leader's is Remind, with who issued or voided the bill
 * and Void as a plain danger word for someone who may reverse.
 */
import { Banknote, Send } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, QuickLookCard, QuickLookFacts, Quiet, SideAction, StatusWord } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useFamilyOpenInvoices, useInvoice, usePayerPayments, useStudentAccountsInfinite, useUserDisplayNames } from '@edforge/finance-services'
import type { StudentAccount, Invoice } from '@edforge/types'
import { lateWord, methodName } from '../../../lib/finance-words'
import { billCode, billFor, invoiceDaysLate, lastReminder, type InvoicesPersona } from './invoices-sheet'

export interface InvoiceLookProps {
  invoice: Invoice
  schoolId: string
  persona: InvoicesPersona
  canCreate: boolean
  canReverse: boolean
  today: string
  money: (amount: number) => string
  day: (iso: string) => string
  className: string
  /** The student's account when the late list already has it. */
  account?: StudentAccount
  onClose: () => void
  onTake: () => void
  onRemind: (account: StudentAccount | undefined) => void
  onVoid: () => void
  onOpen: () => void
}

export function InvoiceLook(p: InvoiceLookProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`invoicesSheet.quick.${key}`, o)
  const inv = p.invoice
  const fetched = useStudentAccountsInfinite(p.account ? '' : p.schoolId, { studentId: inv.studentId, include: 'payerContact' })
  const account = p.account ?? (fetched.items as StudentAccount[]).find((a) => a.studentId === inv.studentId)
  const family = useFamilyOpenInvoices(p.schoolId, account?.familyId ?? null).data
  const others = (family?.openInvoices ?? []).filter((o) => o.invoiceId !== inv.id)
  const lastPaid = usePayerPayments(p.schoolId, { studentId: inv.studentId }, { limit: 1 }).data?.[0]
  const leader = p.persona === 'leader'
  const detail = useInvoice(leader ? p.schoolId : '', inv.id).data
  const history = detail?.statusHistory ?? inv.statusHistory ?? []
  const issued = history.find((h) => h.to === 'issued')
  const voided = history.find((h) => h.to === 'cancelled')
  const names = useUserDisplayNames([issued?.changedBy, voided?.changedBy])
  const who = (h: { changedBy?: string; changedAt: string } | undefined) => h && k('byOn', { name: (h.changedBy && names[h.changedBy]) || k('someone'), date: p.day(h.changedAt) })

  const days = invoiceDaysLate(inv, p.today)
  const word = lateWord(days, t)
  const guardian = account?.payerContact?.name
  const open = inv.status !== 'draft' && inv.status !== 'cancelled' && inv.amountDue > 0
  const facts = [
    ...(inv.lineItems ?? []).map((l) => ({ term: l.description, value: <span className="tabular-nums">{p.money(l.total)}</span> })),
    { term: k('paidSoFar'), value: <span className="tabular-nums">{p.money(inv.amountPaid)}</span> },
    { term: k('due'), value: p.day(inv.dueDate) },
    {
      term: k('lastPaid'),
      value: lastPaid ? k('lastPaidValue', { amount: p.money(lastPaid.amount), date: p.day(lastPaid.paidAt ?? lastPaid.createdAt), method: methodName(lastPaid.gateway, t) }) : <Quiet>{k('neverPaid')}</Quiet>,
    },
    ...(account ? [{ term: k('reminders'), value: lastReminder({ lastNotice: account.lastNotice, promise: undefined }, p.day, t) }] : []),
    ...(account?.promise?.state === 'pending' ? [{ term: k('plan'), value: k('planValue', { amount: p.money(account.promise.amount), date: p.day(account.promise.promisedDate) }) }] : []),
    ...(leader && issued ? [{ term: k('issuedBy'), value: who(issued) }] : []),
    ...(leader && voided ? [{ term: k('voidedBy'), value: who(voided) }] : []),
  ]

  const actions =
    p.persona === 'accountant' ? (
      p.canCreate && open ? (
        <>
          <Button onClick={p.onTake}>
            <Banknote className="h-4 w-4" aria-hidden="true" />
            {k('take', { amount: p.money(inv.amountDue) })}
          </Button>
          <SideAction icon={<Send className="h-4 w-4" aria-hidden="true" />} onPress={() => p.onRemind(account)}>
            {k('remind')}
          </SideAction>
        </>
      ) : null
    ) : (
      <>
        {open && (
          <Button onClick={() => p.onRemind(account)}>
            <Send className="h-4 w-4" aria-hidden="true" />
            {guardian ? k('remindWho', { name: guardian }) : k('remind')}
          </Button>
        )}
        {p.canReverse && inv.status !== 'cancelled' && inv.amountPaid <= 0 && (
          <button type="button" onClick={p.onVoid} className="min-h-10 rounded-xl px-3 text-sm font-semibold text-state-danger-fg hover:bg-state-danger-bg touch:min-h-11">
            {k('void')}
          </button>
        )}
      </>
    )

  return (
    <QuickLookCard
      recordId={inv.id}
      label={k('label', { name: inv.studentName })}
      face={<Avatar name={inv.studentName} src={personPicture('student', inv.studentId)} size="md" className="flex-none" aria-hidden />}
      title={inv.studentName}
      sub={[p.className, guardian].filter(Boolean).join(' · ')}
      closeLabel={k('close')}
      onClose={p.onClose}
      record={{ label: k('open'), href: `/finance/invoices/${inv.id}`, onOpen: p.onOpen }}
      actions={actions}
    >
      <p className="m-0 truncate text-phone-footnote leading-4.5 text-text-secondary">{`${billCode(inv)} · ${billFor(inv)}`}</p>
      <p className="m-0 mt-1 font-display text-phone-title2 font-bold leading-8 tabular-nums text-text-primary">{p.money(inv.status === 'draft' ? inv.grandTotal : inv.amountDue)}</p>
      <p className="m-0 text-sm leading-5">
        <StatusWord form="word" tone={word.tone} label={word.label} glyph={null} className={days > 0 ? undefined : 'font-normal'} />
      </p>
      {others.length > 0 && (
        <div className="mt-4">
          <p className="m-0 mb-2 text-phone-footnote leading-4.5 text-text-secondary">{k('family')}</p>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {others.map((o) => (
              <li key={o.invoiceId} className="flex items-center gap-3 text-sm">
                <Avatar name={o.studentName} src={personPicture('student', o.studentId)} size="sm" className="flex-none" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-text-primary" data-clarity-mask="true">{o.studentName}</span>
                  <small className="block truncate text-phone-footnote text-text-secondary">{`${o.invoiceNumber} · ${p.day(o.dueDate)}`}</small>
                </span>
                <span className="tabular-nums text-text-primary">{p.money(o.amountDue)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-4">
        <QuickLookFacts facts={facts} />
      </div>
    </QuickLookCard>
  )
}
