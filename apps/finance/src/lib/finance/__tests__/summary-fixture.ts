import type { DashboardSummary, PaymentsSummary } from '@edforge/types'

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
    agingReport: [],
    monthlyCollections: [],
    recentPayments: [],
    recentInvoices: [],
    ...over,
  }
}

/** A payments summary in the shape `payments-summary.service.ts` returns, every figure zero. */
export function paymentsSummaryOf(over: Partial<PaymentsSummary> = {}): PaymentsSummary {
  const zero = { count: 0, amount: 0 }
  return {
    schoolId: 's',
    completed: zero,
    partiallyRefunded: { ...zero, refundedAmount: 0, netAmount: 0 },
    refunded: zero,
    voided: zero,
    pending: zero,
    failed: zero,
    netCollected: 0,
    totalRefunded: 0,
    totalCount: 0,
    truncated: false,
    generatedAt: '2026-11-23T06:00:00.000Z',
    ...over,
  }
}
