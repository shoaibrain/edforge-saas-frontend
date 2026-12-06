/**
 * Everything one student can be paid for: their open invoices and what is
 * left of their previous (opening) balance.
 *
 * The invoice list is read to its end. A payment screen that showed only the
 * first page would hide an older unpaid invoice behind newer ones, and the
 * operator would allocate against a partial picture.
 */

import { useQueries, useQuery } from '@tanstack/react-query'
import type { Invoice, StudentAccount } from '@edforge/types'
import { getInvoices, getStudentAccounts } from '../services/invoices.service'
import { drainPages } from '../utils/drain-pages'
import { paymentKeys } from './usePayments'

export const PAYABLE_INVOICE_STATUSES = ['issued', 'partially_paid', 'overdue'] as const

const INVOICE_PAGE_SIZE = 100
const MAX_INVOICE_PAGES = 20

export interface StudentPayables {
  /** Payable invoices with an amount due, oldest due date first. */
  openInvoices: Invoice[]
  /** 0 when the student has no previous balance or no billing account yet. */
  previousBalanceRemaining: number
  /**
   * Every fee structure already on one of the student's invoices, whatever
   * its status: the server refuses a second one-time fee in the same
   * academic year on the same basis.
   */
  billedFees: BilledFee[]
  /**
   * The student's billing account from the same read, or null before one
   * exists. Its `lastPaymentDate` tells the counter a payment came in today
   * (S3-11), so the counter reads no payment list.
   */
  account: StudentAccount | null
  /**
   * Every invoice of the student, whatever its status, from the same read:
   * Bill students checks one child's drafts, repeats and billed months on
   * these instead of reading the school's year of invoices (S4-07).
   */
  invoices: Invoice[]
}

export interface BilledFee {
  feeStructureId: string
  invoiceId: string
  invoiceNumber: string
  academicYear: string
  billingPeriod?: string
  status: string
}

export async function loadStudentPayables(
  schoolId: string,
  studentId: string,
): Promise<StudentPayables> {
  const [invoices, accounts] = await Promise.all([
    drainPages(
      (cursor) => getInvoices(schoolId, { studentId, limit: INVOICE_PAGE_SIZE, cursor }),
      { maxPages: MAX_INVOICE_PAGES, keyOf: (invoice: Invoice) => invoice.id },
    ),
    getStudentAccounts(schoolId, { studentId }),
  ])

  const openInvoices = invoices
    .filter(
      (invoice) =>
        (PAYABLE_INVOICE_STATUSES as readonly string[]).includes(invoice.status)
        && invoice.amountDue > 0,
    )
    .sort((a, b) =>
      a.dueDate === b.dueDate
        ? a.invoiceNumber.localeCompare(b.invoiceNumber)
        : (a.dueDate ?? '').localeCompare(b.dueDate ?? ''),
    )

  const billedFees: BilledFee[] = invoices.flatMap((invoice) =>
    (invoice.lineItems ?? [])
      .filter((line) => !!line.feeStructureId)
      .map((line) => ({
        feeStructureId: line.feeStructureId,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        academicYear: invoice.academicYear,
        billingPeriod: invoice.billingPeriod,
        status: invoice.status,
      })),
  )

  const account = accounts.items.find((a) => a.studentId === studentId)
  return {
    openInvoices,
    previousBalanceRemaining: Math.max(0, account?.openingBalanceRemaining ?? 0),
    billedFees,
    account: account ?? null,
    invoices,
  }
}

export function useStudentPayables(schoolId: string, studentId: string | null) {
  return useQuery({
    queryKey: paymentKeys.studentPayables(schoolId, studentId ?? ''),
    queryFn: () => loadStudentPayables(schoolId, studentId!),
    enabled: !!schoolId && !!studentId,
    staleTime: 30 * 1000,
  })
}

/** Several students' payables at once (brothers and sisters paying together), sharing each student's cache entry. */
export function useStudentsPayables(schoolId: string, studentIds: readonly string[]) {
  return useQueries({
    queries: studentIds.map((studentId) => ({
      queryKey: paymentKeys.studentPayables(schoolId, studentId),
      queryFn: () => loadStudentPayables(schoolId, studentId),
      enabled: !!schoolId && !!studentId,
      staleTime: 30 * 1000,
    })),
  })
}
