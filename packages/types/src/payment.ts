/**
 * Payment Domain Types
 *
 * Gateway-agnostic payment types supporting eSewa, Khalti, and future gateways.
 * The frontend NEVER handles gateway credentials — all secrets stay server-side.
 *
 * Payment lifecycle: pending → processing → completed | failed | cancelled → refunded
 *
 * Security:
 * - PaymentGatewayConfig.credentials is NEVER sent to the client
 * - PaymentGatewayPublicConfig is the client-safe projection
 * - All payment initiation goes through EdForge backend, never direct to gateway
 * - Idempotency via paymentSessionId prevents double-charge
 */

import type { DashboardSummary as SharedDashboardSummary, Payment as SharedPayment, PaymentDiscount } from '@aibrains/shared-types'
import type { PaymentTarget } from '@aibrains/shared-types'
import type { ManualPaymentGateway } from '@aibrains/shared-types'

// ============================================================================
// PAYMENT GATEWAY
// ============================================================================

/** Supported payment gateways */
export type PaymentGateway =
  | 'esewa'
  | 'khalti'
  | 'fonepay'
  | 'connectips'
  | 'stripe'
  | 'cash'
  | 'bank_transfer'
  | 'cheque'

/** Manual (offline) payment methods that don't require gateway redirect */
export const OFFLINE_GATEWAYS: ReadonlySet<PaymentGateway> = new Set([
  'cash',
  'bank_transfer',
  'cheque',
])

/**
 * Public-facing gateway config — safe to send to browser.
 * Credentials are NEVER included.
 */
export interface PaymentGatewayPublicConfig {
  id: string
  schoolId: string
  gateway: PaymentGateway
  isEnabled: boolean
  isTestMode: boolean
  displayName: string
  displayOrder: number
}

/**
 * Full gateway config — admin-only, credentials masked after save.
 * The server returns `****` for credential values after initial save.
 */
export interface PaymentGatewayConfig extends PaymentGatewayPublicConfig {
  /** Gateway-specific credential fields. Values masked as `****` in API responses. */
  credentials: Record<string, string>
}

export interface SaveGatewayConfigDto {
  isEnabled: boolean
  isTestMode: boolean
  displayName?: string
  displayOrder?: number
  credentials: Record<string, string>
}

// ============================================================================
// PAYMENT
// ============================================================================

export type PaymentStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'refunded'
  | 'partially_refunded'

/** One allocation target on a recorded payment (response side). */
export type PaymentApplication =
  | { targetType: 'invoice'; invoiceId: string; amount: number }
  /** `studentId` is absent on a payment recorded for one invoice with overflow. */
  | { targetType: 'opening_balance'; amount: number; studentId?: string }

export type { PaymentTarget }

/**
 * A cheque payment's clearance (#1505): `pending` until the bank answers.
 * Absent on other payments and on cheques recorded before finCheques was on.
 */
export type ChequeClearance = NonNullable<SharedPayment['clearance']>

export interface Payment
  extends Pick<SharedPayment, 'createdByName' | 'payerName' | 'clearance' | 'clearanceAt' | 'clearanceBy' | 'bounceReason'> {
  id: string
  /**
   * `null` for multi-target family payments (`applications[]` carries the
   * per-invoice breakdown instead); a string for single-invoice payments.
   */
  invoiceId: string | null
  /** `null` for multi-target family payments, as `invoiceId`. */
  studentAccountId: string | null
  schoolId: string
  amount: number // NPR
  currency: string
  gateway: PaymentGateway
  gatewayTransactionId?: string // Gateway's own reference
  gatewaySessionId?: string // Session from initiate call
  status: PaymentStatus
  paidAt: string | null // ISO datetime
  paidBy: string | null // userId who initiated
  receiptNumber: string | null
  metadata: Record<string, unknown> // Gateway-specific response data
  refunds: Refund[]
  /** The one student a single-student payment is for. */
  studentId?: string | null
  /** One student's name, or a summary when the payment covers several. */
  studentName?: string
  /**
   * The grade of the invoice it paid, as the server snapshots it when the
   * payment is recorded (`paymentSchema.gradeLevel`). A grade, not a section;
   * absent on older payments.
   */
  gradeLevel?: string
  /** The one invoice paid; null when `targets` explains the payment. */
  invoiceNumber?: string | null
  targets?: PaymentTarget[]
  /** Family the payment was applied against (multi-target payments). */
  familyId?: string
  /** Per-target breakdown; present on multi-target family payments. */
  applications?: PaymentApplication[]
  createdAt: string
  updatedAt: string
  /** Counter discounts given with this payment (#1484). `reduction` is what came off the invoice, tax included. */
  discounts?: PaymentDiscount[]
}

export interface Refund {
  id: string
  paymentId: string
  amount: number
  reason: string
  gatewayRefundId?: string
  status: 'pending' | 'completed' | 'failed'
  refundedAt: string | null
  createdAt: string
}

// ============================================================================
// PAYMENT FLOW — API REQUEST / RESPONSE TYPES
// ============================================================================

/** Frontend sends this to initiate a gateway payment */
export interface InitiatePaymentRequest {
  invoiceId: string
  gateway: PaymentGateway
  amount: number // NPR — must match invoice amountDue (server validates)
  currency: string
  returnUrl: string // Frontend callback URL for success/failure
  cancelUrl: string // Frontend cancel URL
}

/** Backend responds with a redirect URL to the gateway's hosted payment page */
export interface InitiatePaymentResponse {
  paymentSessionId: string
  redirectUrl: string // Gateway payment page URL
  expiresAt: string // Session TTL (ISO datetime)
  /** For gateways that require form POST (e.g. eSewa), the hidden form fields */
  formData?: Record<string, string>
  /** 'redirect' = simple URL redirect (Khalti), 'form_post' = hidden form auto-submit (eSewa) */
  method: 'redirect' | 'form_post'
}

/** Frontend calls this on callback to verify payment status */
export interface VerifyPaymentResponse {
  payment: Payment
  invoice: {
    id: string
    invoiceNumber: string
    status: string
    amountDue: number
    grandTotal: number
  }
  receipt: Receipt | null // null if payment failed
  status: 'completed' | 'failed' | 'cancelled'
}

// ============================================================================
// RECORD MANUAL PAYMENT (cash, bank_transfer, cheque; FIT-6: the Nepal wallets, recorded only)
// ============================================================================

export type ManualPaymentApplicationInput =
  | { invoiceId: string; amount: number }
  | { targetType: 'opening_balance'; studentId: string; amount: number }

export interface RecordManualPaymentDto {
  /**
   * Single-target payment. Optional now that family-billing supports a
   * multi-target `applications[]` alternative — exactly one of `invoiceId`
   * or `applications` must be present (server-validated).
   */
  invoiceId?: string
  /**
   * Explicit allocation: each entry pays an invoice or a student's previous
   * (opening) balance, and the amounts must add up to `amount` exactly.
   * Valid lists: two or more invoices, or at least one previous-balance entry
   * with any number of invoices; at most 20 entries, one previous-balance
   * entry per student. Alternative to `invoiceId`; same /manual endpoint.
   * `idempotencyKey` is required when a previous-balance entry is present.
   */
  applications?: ManualPaymentApplicationInput[]
  /** Family the payment is applied against, when using `applications[]`. */
  familyId?: string
  /** `manualPaymentGatewayEnum`: cash, bank_transfer, cheque, esewa, khalti, fonepay, connectips. */
  gateway: ManualPaymentGateway
  /** Free text, 1 to 100 chars: who paid at the counter. Send only with finS5Contracts (edforge#1766). */
  payerName?: string
  amount: number // NPR
  /**
   * Optional — the backend always inherits currency from the referenced
   * invoice(s) and rejects any mismatch (`PAYMENT_CURRENCY_MISMATCH`).
   * Clients should omit it (mirrors `recordManualPaymentSchema`).
   */
  currency?: string
  referenceNumber?: string // Bank ref / cheque number / wallet transaction id
  notes?: string
  paidDate?: string // ISO date, defaults to today on server
  idempotencyKey?: string // UUID to prevent double-record
}

// ============================================================================
// VOID / REFUND
// ============================================================================

export interface VoidPaymentDto {
  reason: string
}

/** The bank's answer on a cheque. `bounced` reverses the payment, as a void does, and needs a reason. */
export type { SetChequeClearanceDto } from '@aibrains/shared-types'

/**
 * What a refund does to the charge (FIN-5.7). `return_money` (the default when
 * omitted): the charge stands and the amount is due again. `price_reduced`:
 * the charge is lowered by the amount; nothing becomes due.
 */
export type RefundMode = 'return_money' | 'price_reduced'

export interface CreateRefundDto {
  amount: number
  reason: string
  /** One per refund request; a retry of the same request reuses it (FIN-3.6). */
  idempotencyKey?: string
  /** Sent only for `price_reduced`; omitted means `return_money`. */
  mode?: RefundMode
  /** The bills the money comes back from; needs `returnMethod` and the school's money rules. */
  bills?: { invoiceId: string; amount: number }[]
  /** Taken only under the school's money rules. */
  returnMethod?: 'cash' | 'bank_transfer' | 'original_method'
}

// ============================================================================
// PAYMENT FILTER
// ============================================================================

export interface PaymentFilterDto {
  status?: PaymentStatus | PaymentStatus[]
  gateway?: PaymentGateway
  invoiceId?: string
  studentId?: string
  dateFrom?: string
  dateTo?: string
}

// ============================================================================
// DASHBOARD SUMMARY
// ============================================================================

export interface DashboardSummary extends Pick<SharedDashboardSummary, 'collectedPaymentCount' | 'dailyCollections' | 'chequesNotCleared'> {
  totalInvoiced: number
  /**
   * Money received in the period by payment date (school day), net of
   * completed refunds, voided out, previous-balance money included — once
   * edforge#1766 is deployed. Older servers send invoice `amountPaid` instead;
   * `collectedPaymentCount` is present only on the newer figure.
   */
  totalCollected: number
  /**
   * Per school-calendar month (BS on a BS school) of the year, from edforge#1768;
   * only when the request carries `academicYearId` / `month`. Absent on older servers.
   */
  months?: Array<{
    month: string
    startDate: string
    endDate: string
    billed: number
    paidOnBills: number
    moneyIn: number
    payments: number
    byMethod: { cash: number; bank: number; cheque: number; wallet: number }
  }>
  /** Discounts given in the period (edforge#1768). */
  discounts?: number
  /**
   * Money collected against previous (opening) balances in the period. It is
   * cash received but not invoice revenue, so it is NOT part of
   * `totalCollected` or `collectionRate`. Absent on older servers.
   */
  previousBalanceCollected?: number
  /** FIN-2: previous dues (opening balances) still owed; shown next to `outstanding`, never added into it. Absent on older servers. */
  previousBalanceOutstanding?: number
  /** FIN-2: how many students still owe a previous balance. Absent on older servers. */
  previousBalanceAccounts?: number
  /** Σ amountDue of issued invoices; excludes previous dues (FIN-8.10). */
  outstanding: number
  /** FIN-8.10: what `outstanding` sums. Absent on older servers. */
  outstandingSource?: 'invoices'
  /** FIN-8.10: a read stopped at the server's row ceiling; every figure is partial. */
  truncated?: boolean
  overdue: number
  collectionRate: number // 0-100
  /** Counts by stored status; a past-due partly paid invoice counts under both `overdue` and `partially_paid`. */
  invoicesByStatus: Record<string, number>
  /** The overlap in `invoicesByStatus`: past-due partly paid invoices and what they still owe. */
  pastDuePartiallyPaid: { count: number; amount: number }
  /** Drafts among the filtered invoices: how many and their grand total, whatever `excludeDrafts` says. */
  draftTotals: { count: number; amount: number }
  /** A number of completed payments per gateway, not money. */
  paymentsByGateway: Record<string, number>
  /**
   * Today's collections in the school's timezone, whatever the filters:
   * completed and partly refunded payments, net of refunds. `byMethod` is
   * money per gateway key. The server has sent it since edforge #1552; the
   * shared schema doesn't list it, so it stays optional here.
   */
  cashToday?: {
    /** The school's today, YYYY-MM-DD. */
    date: string
    total: number
    paymentCount: number
    byMethod: Record<string, number>
    lastPaymentAt: string | null
  }
  /**
   * Money of the same completed payments, under the same gateway keys as
   * `paymentsByGateway`. Covers the summary's filtered period, not today.
   * Absent on older servers.
   */
  paymentsByGatewayAmount?: Record<string, number>
  byFeeType: Array<{
    feeType: string
    invoiceCount: number
    totalAmount: number
    collectedAmount: number
  }>
  agingReport: Array<{
    label: string
    minDays: number
    maxDays: number | null
    /** Invoices in the bucket. */
    count: number
    amount: number
    /** Distinct student accounts in the bucket. Absent on older servers. */
    accountCount?: number
    /** "Current" bucket only: not yet due, and due today (school day). They add up to the bucket. Absent on older servers. */
    notDue?: { count: number; amount: number }
    dueToday?: { count: number; amount: number }
  }>
  /**
   * Open invoices due from today through six days ahead (school timezone)
   * that are not yet overdue. Sits beside `agingReport`, not inside it.
   * Absent on older servers.
   */
  agingDueNext7Days?: {
    from: string
    to: string
    count: number
    accountCount: number
    amount: number
  }
  /**
   * Distinct student accounts with an open invoice more than 30 days past
   * due as of `asOf` (the school's today). The date filters don't narrow it;
   * previous dues are not counted. Absent on older servers.
   */
  overdueAccounts?: { over30: number; asOf: string }
  /**
   * By month. A server that counts by school month (R4B-5) sends `month` as
   * `YYYY-MM` in the school's calendar with the month's first and last AD day
   * (`startDate`/`endDate`); an older one sends the UTC Gregorian month alone.
   */
  monthlyCollections: Array<{
    month: string
    collected: number
    invoiced: number
    paymentCount: number
    startDate?: string
    endDate?: string
  }>
  byGradeLevel: Array<{
    gradeLevel: string
    invoiceCount: number
    totalInvoiced: number
    totalCollected: number
    outstanding: number
  }>
  recentPayments: Array<{
    id: string
    amount: number
    gateway: string
    status: string
    receiptNumber?: string
    paidAt?: string
    createdAt: string
    /** Optional: present once the server resolves payment targets here too. */
    studentName?: string
    targets?: PaymentTarget[]
    /** The grade snapshotted on the payment; older payments don't have it. */
    gradeLevel?: string
    /** Staff member who took it (edforge#1766). */
    createdByName?: string
  }>
  recentInvoices: Array<{
    id: string
    invoiceNumber: string
    studentName: string
    grandTotal: number
    amountDue: number
    status: string
    issuedDate: string
    createdAt: string
  }>
  /**
   * Agreements in force today and the children they cover, whatever the
   * period; `invoicedViaAgreement` counts the filtered invoices priced by one.
   */
  agreementCoverage: {
    studentsCovered: number
    activeAgreements: number
    invoicedViaAgreement: {
      count: number
      amount: number
    }
  }
}

// ============================================================================
// PAYMENTS SUMMARY (FIN-8.9)
// ============================================================================

export interface PaymentsSummaryBucket {
  count: number
  amount: number
}

/**
 * `GET /finance/schools/:schoolId/payments/summary?from=&to=` — every payment
 * at the school, counted once under its current status. Bounds are inclusive
 * school days. Mirrors `PaymentsSummary` in @aibrains/shared-types 0.94.0.
 */
export interface PaymentsSummary {
  schoolId: string
  from?: string
  to?: string
  completed: PaymentsSummaryBucket
  partiallyRefunded: PaymentsSummaryBucket & { refundedAmount: number; netAmount: number }
  /** `amount` is the money refunded. */
  refunded: PaymentsSummaryBucket
  voided: PaymentsSummaryBucket
  pending: PaymentsSummaryBucket
  failed: PaymentsSummaryBucket
  /** completed.amount + partiallyRefunded.netAmount */
  netCollected: number
  /** refunded.amount + partiallyRefunded.refundedAmount */
  totalRefunded: number
  totalCount: number
  generatedAt: string
  /** The server stopped reading before the last payment; every figure is partial. */
  truncated?: boolean
}

// ============================================================================
// RECEIPT
// ============================================================================

/**
 * Receipt is a read-only snapshot generated after successful payment.
 * Includes all data needed for print/PDF without additional API calls.
 */
export interface Receipt {
  receiptNumber: string
  paymentId: string
  invoiceNumber: string
  transactionId: string // Gateway transaction ID
  studentName: string
  studentId: string
  studentNumber?: string // School's operator-facing roll number — primary on-receipt identifier
  emisStudentId?: string // CEHRD/IEMIS government identifier — secondary, for official reconciliation
  schoolName: string
  schoolAddress?: string
  schoolPhone?: string
  paidDate: string // ISO date
  amount: number
  currency: string
  gateway: PaymentGateway
  gatewayDisplayName: string
  lineItems: Array<{
    description: string
    amount: number
    taxAmount: number
    total: number
    /** Discount on the line, counter discounts included. */
    discount?: number
  }>
  /** Counter discounts given with the payment: shown as "not money received". */
  discounts?: PaymentDiscount[]
  subtotal: number
  taxTotal: number
  discountTotal: number
  grandTotal: number
  taxBreakdown: {
    panNumber?: string // School's PAN
    vatNumber?: string // School's VAT
    taxableAmount: number
    taxAmount: number
  }
  paidBy: string // Name of person who paid
  notes?: string
  /**
   * Sprint 11 Phase 2: voided (`cancelled`) and refunded payments keep a
   * receipt that shows their state. Absent on an API that issues receipts
   * for completed payments only. Kept here until @aibrains/shared-types
   * publishes the receipt state fields.
   */
  status?: PaymentStatus
  voidedAt?: string | null
  voidReason?: string | null
  /** Sum of the payment's non-failed refunds. */
  refundedAmount?: number
}


/**
 * A payment's `targets`, or null when the response has none usable (the
 * server could not resolve a referenced row, or a shape this client does not
 * know); callers then fall back to `studentName` / `invoiceNumber`.
 */
export function readPaymentTargets(payment: { targets?: unknown }): PaymentTarget[] | null {
  const raw = payment.targets
  if (!Array.isArray(raw) || raw.length === 0) return null
  const targets: PaymentTarget[] = []
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') return null
    const t = entry as Record<string, unknown>
    const kind = t.kind
    const amount = typeof t.amount === 'number' ? t.amount : null
    const studentId = typeof t.studentId === 'string' ? t.studentId : ''
    const studentName = typeof t.studentName === 'string' ? t.studentName : ''
    if (amount === null) return null
    if (kind === 'invoice' && typeof t.invoiceId === 'string') {
      targets.push({
        kind: 'invoice',
        invoiceId: t.invoiceId,
        invoiceNumber: typeof t.invoiceNumber === 'string' ? t.invoiceNumber : '',
        studentId,
        studentName,
        amount,
      })
    } else if (kind === 'previous_balance') {
      targets.push({
        kind: 'previous_balance',
        studentId,
        studentName,
        ...(typeof t.asOf === 'string' && t.asOf ? { asOf: t.asOf } : {}),
        amount,
      })
    } else {
      return null
    }
  }
  return targets
}
