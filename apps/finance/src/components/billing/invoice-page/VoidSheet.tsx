/** The invoice page's void sheet: it names who could pay the bill until now. */
import type { ComponentProps } from 'react'
import { useStudentAccountsInfinite } from '@edforge/finance-services'
import { CancelInvoiceDialog } from '../invoice-detail'

export function VoidSheet({ schoolId, studentId, ...sheet }: Omit<ComponentProps<typeof CancelInvoiceDialog>, 'payer'> & { schoolId: string; studentId: string }) {
  const account = useStudentAccountsInfinite(schoolId, { studentId, include: 'payerContact' }).items[0]
  return <CancelInvoiceDialog {...sheet} payer={account?.payerContact?.name} />
}
