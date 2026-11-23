import type { DashboardSummary } from '@edforge/types'

/** A dashboard summary in the shape the finance service returns (`dashboard.service.ts`), every figure zero. */
export function summaryOf(over: Partial<DashboardSummary> = {}): DashboardSummary {
  return {
    totalInvoiced: 0,
    totalCollected: 0,
    previousBalanceCollected: 0,
    outstanding: 0,
    outstandingSource: 'invoices',
    truncated: false,
    overdue: 0,
    collectionRate: 0,
    invoicesByStatus: { draft: 0, issued: 0, partially_paid: 0, paid: 0, overdue: 0, cancelled: 0 },
    pastDuePartiallyPaid: { count: 0, amount: 0 },
    draftTotals: { count: 0, amount: 0 },
    agreementCoverage: { studentsCovered: 0, activeAgreements: 0, invoicedViaAgreement: { count: 0, amount: 0 } },
    paymentsByGateway: {},
    byGradeLevel: [],
    byFeeType: [],
    agingReport: [
      { label: 'Current', minDays: 0, maxDays: 0, count: 0, amount: 0 },
      { label: '1-30 days', minDays: 1, maxDays: 30, count: 0, amount: 0 },
      { label: '31-60 days', minDays: 31, maxDays: 60, count: 0, amount: 0 },
      { label: '61-90 days', minDays: 61, maxDays: 90, count: 0, amount: 0 },
      { label: '90+ days', minDays: 91, maxDays: null, count: 0, amount: 0 },
    ],
    monthlyCollections: [],
    recentPayments: [],
    recentInvoices: [],
    ...over,
  }
}
