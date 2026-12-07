import { useStudentAccounts, useStudentPayables } from '@edforge/finance-services'
import { lateInvoices } from '../../../lib/school/families'
import { useActiveSchoolId } from '../../../stores/app.store'

export interface FeesDue {
  loading: boolean
  /** No fee account: nothing to show as owed, and never a 0. */
  hasAccount: boolean
  owed: number
  /** The oldest open invoice past its due date, when anything is owed. */
  late: { count: number; days: number } | null
}

/**
 * What the student owes today, from the student's account and, only when
 * something is owed, its open invoices. Mount it only for billing:view
 * (the account read has no off switch).
 */
export function useFeesDue(studentId: string, today: string): FeesDue {
  const schoolId = useActiveSchoolId() || ''
  const accounts = useStudentAccounts(schoolId, { studentId })
  const account = accounts.data?.find((a) => a.studentId === studentId)
  const owed = account?.balance ?? 0
  const payables = useStudentPayables(schoolId, owed > 0 ? studentId : null)
  const late = payables.data ? lateInvoices(payables.data.openInvoices.filter((i) => !!i.dueDate) as { dueDate: string }[], today) : null
  return { loading: !!accounts.isLoading, hasAccount: !!account, owed, late }
}
