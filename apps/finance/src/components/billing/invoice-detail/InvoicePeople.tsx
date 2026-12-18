/**
 * The invoice's people (review screen "An invoice", group "Student"): the
 * student with their grade and what the whole account owes, and the guardian
 * who pays with their relation and number. Both rows read the student's
 * account; without it the student row stands alone.
 */
import { useNavigate } from '@tanstack/react-router'
import { Phone } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { carryName } from '@edforge/config/carried-name'
import { Avatar, GroupedList, ListRow } from '@edforge/ui'
import { avatarUrl } from '@edforge/ui/avatar'
import type { Invoice } from '@edforge/types'
import { RecordHeading } from '../records'

export interface InvoiceAccountFacts {
  gradeLevel?: string | null
  balance?: number | null
  payer?: { name: string; relationship?: string | null; phone?: string | null } | null
}

export function InvoicePeople({ invoice, account, money }: { invoice: Invoice; account: InvoiceAccountFacts | null; money: (n: number) => string }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`invoiceDetail.people.${key}`, o)
  const navigate = useNavigate()
  const grade = account?.gradeLevel ? k('grade', { grade: account.gradeLevel }) : null
  const owes =
    account?.balance == null ? null : account.balance > 0 ? k('owes', { amount: money(account.balance) }) : account.balance < 0 ? k('credit', { amount: money(-account.balance) }) : k('settled')
  const payer = account?.payer
  const phone = payer?.phone?.trim() || null

  return (
    <>
    <RecordHeading>{k('student')}</RecordHeading>
    <GroupedList aria-label={k('student')}>
      <ListRow
        leading={<Avatar name={invoice.studentName} src={avatarUrl('student', invoice.studentId)} size="md" decorative />}
        title={<span data-clarity-mask="true">{invoice.studentName}</span>}
        subtitle={[grade, owes].filter(Boolean).join(' · ') || undefined}
        href={`/finance/accounts/${invoice.studentId}`}
        onPress={() => void navigate({ to: '/accounts/$studentId', params: { studentId: invoice.studentId }, search: {} as never, state: carryName(invoice.studentName) as never })}
      />
      {payer && (
        <ListRow
          leading={
            <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]">
              <Phone className="h-4 w-4" />
            </span>
          }
          title={<span data-clarity-mask="true">{payer.name}</span>}
          subtitle={[payer.relationship, phone].filter(Boolean).join(' · ') || undefined}
          href={phone ? `tel:${phone.replace(/\s+/g, '')}` : undefined}
          accessory={phone ? 'chevron' : 'none'}
        />
      )}
    </GroupedList>
    </>
  )
}
