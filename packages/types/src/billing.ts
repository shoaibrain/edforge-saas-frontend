/**
 * Billing Domain Types
 *
 * Ed-Fi aligned billing types for the school fee collection system.
 * Covers fee structures, student accounts, invoices, and line items.
 *
 * Design principles:
 * - NPR currency with paisa precision (2 decimal places)
 * - Multi-tenant: every entity scoped to schoolId + tenantId
 * - Invoice lifecycle: draft → issued → partially_paid → paid → overdue → cancelled → written_off
 * - Line-item-level tax & discount for Nepal PAN/VAT compliance
 */

import type {
  AgreementAuditAction,
  BillingAgreement,
  BillingAgreementListCounts,
  FeeAssignmentMode,
  Invoice as SharedInvoice,
  LedgerEntryType,
  StatementLine,
} from '@aibrains/shared-types'

export type {
  AgreementAuditAction,
  AgreementDateRefusalCode,
  BulkStudentFeeAssignmentDto,
  BulkStudentFeeAssignmentResult,
  FeeAssignmentMode,
  InvoiceBlocker,
  InvoiceBlockerCode,
  InvoiceNotice,
  StudentFeeAssignment,
  StudentFeeAssignmentFailureCode,
  StudentFeeAssignmentStatus,
} from '@aibrains/shared-types'

// ============================================================================
// FEE STRUCTURE
// ============================================================================

/** Fee categories aligned with Nepal school fee taxonomy */
export type FeeType =
  | 'tuition'
  | 'admission'
  | 'exam'
  | 'transport'
  | 'library'
  | 'lab'
  | 'hostel'
  | 'uniform'
  | 'miscellaneous'
  | 'custom'

/** How often the fee is charged */
export type FeeFrequency = 'one_time' | 'monthly' | 'quarterly' | 'annual'

/** Nepal tax registration types */
export type TaxType = 'PAN' | 'VAT' | 'none'

/**
 * Fee structure defines a billable item a school charges.
 * Admin configures these; the system generates invoices from them.
 */
export interface FeeStructure {
  id: string
  schoolId: string
  name: string
  description?: string
  academicYear: string
  academicYearId: string
  feeType: FeeType
  amount: number // NPR, 2 decimal precision
  currency: string
  taxRate: number // Percentage (e.g. 13 for 13% VAT). 0 if exempt.
  taxType: TaxType
  frequency: FeeFrequency
  gradeLevels: string[] // Which grades this applies to (empty = all)
  isActive: boolean
  autoApplyOnEnrollment?: boolean
  proRateOnMidTermEntry?: boolean
  effectiveFrom: string // ISO date
  effectiveTo?: string // ISO date, null = indefinite
  version?: number
  /** The first version's id; every later version of this fee carries it. */
  versionParentId?: string
  /** Who this fee is for (empty = everyone). */
  enrollmentTypes?: Array<'new_admission' | 'transfer' | 'returning' | 're_enrollment'>
  /** `grade` bills every student in the grades; `opt_in` only the students assigned to it. Absent means `grade`. */
  assignmentMode?: FeeAssignmentMode
  createdAt: string
  updatedAt: string
}

export interface CreateFeeStructureDto {
  name: string
  description?: string
  academicYear: string
  academicYearId: string
  feeType: FeeType
  amount: number
  currency: string
  taxRate?: number
  taxType?: TaxType
  frequency: FeeFrequency
  gradeLevels?: string[]
  autoApplyOnEnrollment?: boolean
  proRateOnMidTermEntry?: boolean
  effectiveFrom: string
  effectiveTo?: string
  /** Who the fee is for (empty = everyone). */
  enrollmentTypes?: Array<'new_admission' | 'transfer' | 'returning' | 're_enrollment'>
  assignmentMode?: FeeAssignmentMode
}

export interface UpdateFeeStructureDto {
  name?: string
  description?: string
  amount?: number
  taxRate?: number
  taxType?: TaxType
  frequency?: FeeFrequency
  gradeLevels?: string[]
  isActive?: boolean
  autoApplyOnEnrollment?: boolean
  proRateOnMidTermEntry?: boolean
  effectiveFrom?: string
  effectiveTo?: string
  enrollmentTypes?: Array<'new_admission' | 'transfer' | 'returning' | 're_enrollment'>
  assignmentMode?: FeeAssignmentMode
  /** Why a fee was retired or repriced; kept in the audit trail. */
  reason?: string
}

// ============================================================================
// STUDENT ACCOUNT
// ============================================================================

/**
 * Tracks a student's financial ledger within a school.
 * One account per student per school.
 */
export interface StudentAccount {
  id: string
  studentId: string
  schoolId: string
  studentName: string
  balance: number // Current outstanding balance (positive = owes money)
  totalPaid: number // Lifetime total paid
  lastPaymentDate: string | null
  createdAt: string
  updatedAt: string
  // Pilot Onboarding Hardening PD.1.1 + PD.1.6 — opening-balance fields.
  // Present only when the operator has set a previous-dues / opening balance.
  openingBalance?: number
  openingBalanceAsOf?: string // YYYY-MM-DD
  openingBalanceNote?: string
  // Server-computed: openingBalance − Σ(payment allocations against opening).
  openingBalanceRemaining?: number
  // PD.1.6 mapper exposes "last set" attribution for the revision UX.
  openingBalanceLastSetAt?: string
  openingBalanceLastSetBy?: string
  // Read-time enrichment from academics — NOT stored on the account row.
  // `studentName` above is a snapshot written as `firstName + ' ' + lastName`
  // at account creation, so it drops middle names and never follows a later
  // edit of the student record. These two are resolved per request and are
  // therefore current, but sparse: both are absent when academics is
  // unreachable, so always fall back to `studentName` / render grade as "—".
  studentFullName?: string
  gradeLevel?: string
  /** The student's academics status (`active`, `graduated`, `withdrawn`, …); list only, absent when the roster lacks the student. */
  studentStatus?: string
  // List only, read-time from the school's open invoices (edforge#1612).
  // `overdueAmount`: the part of the open invoices past due today (school
  // timezone); `openInvoiceCount`: invoices that still owe money. Previous
  // dues stay in `openingBalanceRemaining`. Absent from an older server and
  // when the server could not read the invoices: never read absent as 0.
  overdueAmount?: number
  /** edforge#1768 (list view path): absent on older servers. */
  overdue?: boolean
  oldestDaysLate?: number
  nextDueDate?: string
  studentNumber?: string
  familyId?: string
  familyName?: string
  openInvoiceCount?: number
  /** Earliest due date among the open invoices, and the days from it to today (school day); absent with `overdueAmount`. */
  oldestDueDate?: string
  daysLate?: number
  /**
   * `include=payerContact` only (R4B-5): who to call about the account. Null
   * when no guardian can be contacted; absent when it could not be read.
   */
  payerContact?: PayerContact | null
  /** Who to follow up first (edforge#1875, backend release 4); absent on an older server. */
  followUp?: FollowUp
  lastNotice?: { sentAt: string; channel: CollectionChannel }
  promise?: CollectionPromise
  instalmentPlan?: InstalmentPlan
  reminder?: ReminderSuggestion
}

export type FollowUpPriority = 'high' | 'medium' | 'low' | 'none'
export type FollowUpReasonCode =
  | 'DAYS_LATE'
  | 'NEVER_PAID'
  | 'NO_RECENT_PAYMENT'
  | 'PREVIOUS_DUES'
  | 'HIGH_BALANCE'
  | 'ON_AGREEMENT'
  | 'PROMISE_BROKEN'
  | 'PROMISE_PENDING'
  | 'PLAN_BROKEN'
  | 'ON_PLAN'
  | 'REMINDED_RECENTLY'
export interface FollowUpReason {
  code: FollowUpReasonCode
  points: number
  value?: number
}
/** The ranking the server computed; `score` is for ordering only and is never shown. */
export interface FollowUp {
  priority: FollowUpPriority
  score: number
  reasons: FollowUpReason[]
}
export type CollectionChannel = 'whatsapp' | 'in_app' | 'push' | 'phone' | 'visit' | 'other'
export type PromiseState = 'pending' | 'kept' | 'broken' | 'cancelled' | 'superseded'
export interface CollectionPromise {
  id: string
  amount: number
  promisedDate: string
  state: PromiseState
}
export type InstalmentState = 'kept' | 'upcoming' | 'due' | 'late'
export type InstalmentPlanState = 'active' | 'completed' | 'broken' | 'cancelled' | 'superseded'
/** edforge#1875: a dated promise to pay a balance in parts. Dates are AD school days. */
export interface InstalmentPlan {
  id: string
  studentId: string
  state: InstalmentPlanState
  instalments: Array<{ seq: number; dueDate: string; amount: number; state?: InstalmentState; owed?: number }>
  totalPaidAtPlan: number
  balanceAtPlan: number
  remaining?: number
  note?: string
  createdAt: string
  cancelledAt?: string
}
export interface InstalmentPlanInput {
  studentId: string
  instalments: Array<{ dueDate: string; amount: number }>
  note?: string
}
/** The reminder the server offers for an account; the screen words it and a person sends it. */
export interface ReminderSuggestion {
  kind: 'INSTALMENT_LATE' | 'PROMISE_BROKEN' | 'INSTALMENT_DUE' | 'OVERDUE'
  amount: number
  dueDate?: string
}
export type CollectionNoteInput =
  | { kind: 'notice'; studentId: string; channel: CollectionChannel; text: string }
  | { kind: 'promise'; studentId: string; amount: number; promisedDate: string; text?: string }
  | { kind: 'promise_cancelled'; studentId: string; promiseId: string }
export interface CollectionNote {
  id: string
  kind: 'notice' | 'promise' | 'promise_cancelled'
  studentId: string
  createdAt: string
  createdBy?: string
  createdByName?: string
  channel?: CollectionChannel
  text?: string
  amount?: number
  promisedDate?: string
  promiseState?: PromiseState
}

/** Who to call about an account: the student's primary guardian, else the first one without a contact restriction. */
export interface PayerContact {
  name: string
  relationship?: string
  phone?: string
  source: 'contact' | 'guardian'
}

/**
 * School-wide account aggregates for the Student Accounts header.
 *
 * The list endpoint is cursor-paginated with no count, so counting loaded
 * rows only ever describes the pages fetched so far — which is why the
 * header reads "50+ students" and climbs as the operator pages. These come
 * from `GET /finance/schools/:schoolId/student-accounts/summary` and cover
 * the whole school.
 *
 * `totalOutstanding` includes opening balances (previous dues), so it is
 * deliberately NOT the finance dashboard's invoice-derived `outstanding`.
 */
export type { StudentAccountSummary } from '@aibrains/shared-types'

/**
 * Request body for `PUT /finance/schools/:schoolId/student-accounts/:accountId/opening-balance`.
 * Mirrors `setOpeningBalanceSchema` in @aibrains/shared-types 0.86.0+.
 */
export interface SetOpeningBalanceDto {
  amount: number // ≥ 0
  asOf: string // YYYY-MM-DD, ≤ today
  note?: string // ≤ 500 chars
  /**
   * FIN-6.3: the operator confirmed the account already has invoices or
   * payments in EdForge (sent after a 409 OPENING_BALANCE_HAS_HISTORY, with a note).
   */
  confirmExistingHistory?: boolean
}

export interface SetOpeningBalanceResponse {
  account: StudentAccount
  ledgerEntryId: string | null
  isRevision: boolean
}

// ============================================================================
// INVOICE
// ============================================================================

export type InvoiceStatus =
  | 'draft'
  | 'issued'
  | 'partially_paid'
  | 'paid'
  | 'overdue'
  | 'cancelled'
  | 'written_off'

export interface InvoiceLineItem {
  id: string
  feeStructureId: string
  description: string
  amount: number // Unit price NPR
  quantity: number
  discount: number // Flat discount NPR
  discountReason?: string
  taxRate: number // Percentage
  taxAmount: number // Computed: (amount * quantity - discount) * taxRate / 100
  total: number // Computed: amount * quantity - discount + taxAmount
  // Family-billing (FB) — agreement provenance on a per-line basis. Set when
  // the line was billed via an active agreement rather than the fee catalog.
  agreementId?: string
  /** Fee-structure ids this agreement line suppressed (catalog overrides). */
  suppressedFeeStructureIds?: string[]
  /** Discount-rule id that produced this line's discount, when rule-driven. */
  discountRuleId?: string
  /** A one-off line typed in at billing, not from the fee catalog. */
  isCustom?: boolean
}

/**
 * One status transition on an invoice, recorded server-side. `from` is null
 * for the creation entry on older rows; `changedBy` is a display name or
 * user id depending on backend resolution.
 */
export interface InvoiceStatusHistoryEntry {
  from: InvoiceStatus | null
  to: InvoiceStatus
  changedAt: string // ISO datetime
  changedBy?: string
  reason?: string
}

/**
 * Invoice represents a bill sent to a student/parent.
 * Contains line items, supports partial payments, and tracks status.
 */
/** What lowered an issued charge (FIN-5.5). */
export type InvoiceAdjustmentSource = 'charge_adjustment' | 'refund' | 'credit_note'

export interface InvoiceAdjustment {
  id: string
  amount: number
  reason: string
  source: InvoiceAdjustmentSource
  /** The refund or credit note that lowered it. */
  refId?: string
  createdAt: string
  createdBy: string
}

/** Lower an issued charge by `amount` (at most what is still due). */
export interface CreateChargeAdjustmentDto {
  amount: number
  reason: string
  idempotencyKey: string
}

export type {
  CreditNote,
  CreditNoteType,
  CreditNoteStatus,
  CreateCreditNoteDto,
  ApplyCreditNoteDto,
} from '@aibrains/shared-types'

export type {
  DiscountRule,
  DiscountCondition,
  CreateDiscountRuleDto,
  UpdateDiscountRuleDto,
} from '@aibrains/shared-types'

export interface Invoice
  extends Pick<
    SharedInvoice,
    'agreementTermsVersion' | 'agreementTermsHash' | 'agreementApprovedBy' | 'agreementApprovedAt'
  > {
  id: string
  invoiceNumber: string // Human-readable sequential number
  studentAccountId: string
  studentId: string
  studentName: string
  schoolId: string
  schoolName: string
  academicYear: string
  billingPeriod?: string // e.g. "2082 Baishakh" or "2025-04"
  lineItems: InvoiceLineItem[]
  subtotal: number // Sum of (amount * quantity) before tax/discount
  taxTotal: number // Sum of all taxAmount
  discountTotal: number // Sum of all discount
  grandTotal: number // subtotal - discountTotal + taxTotal
  amountPaid: number // How much has been paid so far
  amountDue: number // grandTotal - amountPaid
  currency: string
  dueDate: string // ISO date
  issuedDate: string // ISO date
  status: InvoiceStatus
  /** Status-transition audit trail; present on detail reads, absent on older rows. */
  statusHistory?: InvoiceStatusHistoryEntry[]
  /**
   * What lowered the charge (FIN-5.4): charge adjustments, refunds with
   * adjustment, applied credit notes. `amountDue = grandTotal − amountPaid −
   * amountCredited`. Absent on older rows (read as 0).
   */
  amountCredited?: number
  /** Each lowering of the charge, oldest first (FIN-5.5). */
  adjustments?: InvoiceAdjustment[]
  notes?: string
  // Family-billing (FB) — how this invoice was priced. `catalog` = standard
  // fee-structure billing; `agreement` = priced via an active agreement.
  feeOverrideMode?: 'catalog' | 'agreement'
  /** The agreement that priced this invoice, when feeOverrideMode === 'agreement'. */
  agreementId?: string
  /** The agreement version in effect at invoice issue time. */
  agreementVersion?: number
  /**
   * What the student's account owed immediately before this invoice was
   * issued (earlier unpaid invoices plus any remaining previous balance). A
   * snapshot recorded at issue: not part of `grandTotal` or `amountDue`.
   */
  balanceBroughtForward?: number
  /** When `balanceBroughtForward` was read (ISO timestamp). */
  balanceBroughtForwardAsOf?: string
  createdAt: string
  updatedAt: string
}

export interface GenerateInvoiceDto {
  studentId: string
  academicYear: string
  billingPeriod?: string
  feeStructureIds: string[] // Which fees to include
  dueDate: string
  notes?: string
  discounts?: Array<{
    feeStructureId: string
    amount: number
    reason?: string
  }>
  /** One-off charges billed alongside the catalog fees (at most 10). */
  customLineItems?: Array<{ name: string; amount: number; feeType: string }>
  /** Issue the invoice in the same call; omitted, it is saved as a draft. */
  autoIssue?: boolean
  /** Send `false` for an invoice that states its own charges only. */
  includeBalanceBroughtForward?: boolean
  /**
   * The student's grade. Only when it is sent does the server refuse fees the
   * grade or the student's enrollment type does not get.
   */
  gradeLevel?: string
}

export interface InvoiceFilterDto {
  status?: InvoiceStatus | InvoiceStatus[]
  studentId?: string
  academicYear?: string
  /**
   * Sprint B.1 — gradeLevel filter routes the backend through GSI14.
   * Snapshot value captured at invoice issue time (immutable through
   * student promotion).
   */
  gradeLevel?: string
  /**
   * Family-billing (FB) — filter by how invoices were priced.
   * `standard` = fee-catalog only, `agreement` = agreement-priced. The
   * backend accepts exactly these two values (anything else is a 400).
   */
  billingSource?: 'standard' | 'agreement'
  /** FIN-AG — invoices priced by any version of this agreement chain. */
  agreementChainId?: string
  /** Student name or invoice number (≥ 2 characters; Sprint 11 Phase 2). */
  search?: string
  /** Inclusive AD dates on `dueDate` (S8-04, #909). */
  dueFrom?: string
  dueTo?: string
  /** Inclusive AD dates on `issuedDate`. */
  issuedFrom?: string
  issuedTo?: string
  /** Server-side cursor pagination — prefer over deprecated page/pageSize. */
  limit?: number
  cursor?: string
}

export interface UpdateInvoiceDto {
  status?: InvoiceStatus
  notes?: string
  dueDate?: string
  discounts?: Array<{
    lineItemId: string
    amount: number
    reason?: string
  }>
}

// ============================================================================
// STUDENT ACCOUNT LEDGER
// ============================================================================

export type { LedgerEntryType, StatementLine }

export interface StudentLedgerEntry {
  id: string
  studentAccountId: string
  entryType: LedgerEntryType
  referenceId: string // invoiceId or paymentId
  description: string
  debit: number // Amount charged
  credit: number // Amount paid/refunded
  balance: number // Running balance after this entry
  date: string
  createdAt: string
}

// ============================================================================
// FAMILY-BILLING AGREEMENTS (finance)
// ============================================================================

/**
 * Agreement lifecycle. A draft is edited freely; activation is guarded
 * (open-invoice / overlap conflicts). A superseded agreement is one whose
 * successor version was activated. No `isActive` — lifecycle is `status`.
 */
export type AgreementStatus =
  | 'draft'
  | 'active'
  | 'expired'
  | 'cancelled'
  | 'superseded'

/** Fixed-total vs per-student pricing model for an agreement. */
export type AgreementType = 'fixed_total' | 'per_student'

/** The payer on an agreement (family primary contact, or an ad-hoc payer). */
export interface AgreementPayer {
  name: string
  phone?: string
  email?: string
}

/** Fixed-total terms: one total, allocated across the covered students. */
export interface FixedTotalTerms {
  agreementType: 'fixed_total'
  totalAmount: number
  allocation: Array<{
    studentId: string
    amount: number
  }>
}

/** Per-student terms: an explicit line per student (optionally per fee type). */
export interface PerStudentTerms {
  agreementType: 'per_student'
  lines: Array<{
    studentId: string
    feeType?: string
    feeStructureId?: string
    amount: number
  }>
}

/** Discriminated union of the two supported agreement pricing shapes. */
export type AgreementTerms = FixedTotalTerms | PerStudentTerms

/** One status transition on an agreement, recorded server-side. */
export interface AgreementStatusHistoryEntry {
  from: AgreementStatus
  to: AgreementStatus
  changedAt: string
  changedBy: string
  reason?: string
}

/**
 * A family-billing agreement. Versioned: activating a new version supersedes
 * the prior one (`versionParentId` chains the lineage). No `isActive`.
 */
export interface Agreement extends Pick<BillingAgreement, 'termsVersion'> {
  id: string
  schoolId: string
  familyId?: string
  title: string
  payer: AgreementPayer
  studentIds: string[]
  agreementType: AgreementType
  terms: AgreementTerms
  coveredFeeTypes: string[]
  billingFrequency: string
  currency: string
  effectiveFrom: string
  effectiveTo: string
  status: AgreementStatus
  version: number
  versionParentId?: string
  approvedBy?: string
  /** FIN-AG.9 — when `approvedBy` approved these terms. */
  approvedAt?: string
  notes?: string
  statusHistory: AgreementStatusHistoryEntry[]
  createdBy: string
  createdAt: string
  updatedAt: string
}

/**
 * FIN-AG.15 — a covered student as resolved by the server through the student
 * directory. `resolved: false` means the id did not resolve; the UI must not
 * invent a name for it.
 */
export interface AgreementStudentRef {
  studentId: string
  name?: string
  studentNumber?: string
  gradeLevel?: string
  resolved: boolean
  /** true when the school roster lists the student today. */
  atSchool?: boolean
  /** This student's share and what the chain billed and collected of it (absent on older servers). */
  progress?: AgreementStudentProgress
}

/** A covered student's share; paid and outstanding are pro-rated to the agreement lines of each invoice. */
export interface AgreementStudentProgress {
  allocation: number
  billed: number
  paid: number
  outstanding: number
  notYetBilled: number
  invoiceCount: number
}

/** FIN-AG.15 — an invoice issued under this agreement's chain. */
export interface AgreementRelatedInvoice {
  invoiceId: string
  invoiceNumber: string
  studentId?: string
  status: string
  isOverdue?: boolean
  /** The invoice's grand total, every line. */
  amount: number
  issuedDate: string
  dueDate?: string
  /** What the invoice still owes, every line. */
  amountDue?: number
  /** The lines this agreement priced; the rest of the invoice bills at standard rates. */
  agreementShare?: number
}

/** FIN-AG.12 — one durable audit row of the agreement lifecycle. */
export interface AgreementAuditEntry {
  action: AgreementAuditAction
  actor: string
  at: string
  reason?: string
  termsHash?: string
}

/** The detail read (GET .../agreements/:id); the extras are absent on older servers. */
export interface AgreementDetail extends Agreement {
  /** The version chain id (`versionParentId ?? id`); filters invoices priced by any version. */
  agreementChainId?: string
  students?: AgreementStudentRef[]
  relatedInvoices?: AgreementRelatedInvoice[]
  auditTrail?: AgreementAuditEntry[]
  /** Display names for `createdBy`, `approvedBy` and `statusHistory[].changedBy`; an id the server cannot name is absent. */
  actorNames?: Record<string, string>
}

/** A list row: the agreement plus its students' names and its invoices' figures (both absent on older servers). */
export interface AgreementListItem extends Agreement {
  studentNames?: Array<{ studentId: string; name?: string }>
  /** The agreement's share of the invoices its chain priced; absent until it has priced one. */
  figures?: { billed: number; collected: number; outstanding: number; lateInvoiceCount: number }
}

/** FIN-AG.14 — server-side counts on the agreements list response (`asOf` is not read). */
export type AgreementListSummary = Pick<
  BillingAgreementListCounts,
  'activeCount' | 'draftCount' | 'studentsCovered'
>

/**
 * FIN-AG.10 — one agreement as it applies to one student
 * (GET /finance/students/:studentId/agreements/summary). Billed / not yet
 * billed are derived from invoices; none of them is a posting.
 */
export interface StudentAgreementSummaryItem {
  agreementId: string
  agreementChainId?: string
  title: string
  status: AgreementStatus
  termsVersion?: number
  effectiveFrom: string
  effectiveTo: string
  coveredFeeTypes: string[]
  allocation: number
  billed: number
  /** The part of `billed` paid; absent on older servers. */
  paid?: number
  /** The part of `billed` still owed; absent on older servers. */
  outstanding?: number
  notYetBilled: number
}

export interface StudentAgreementSummary {
  items: StudentAgreementSummaryItem[]
}

/** Version history for an agreement (GET .../agreements/:id/versions). */
export type AgreementVersion = Agreement

/**
 * Create-draft body for POST .../agreements. No server-owned fields
 * (id/status/version/statusHistory/createdBy/timestamps). `currency` is
 * optional — the server defaults it from tenant workspace settings.
 */
export interface CreateAgreementDto {
  familyId?: string
  title: string
  payer: AgreementPayer
  studentIds: string[]
  agreementType: AgreementType
  terms: AgreementTerms
  coveredFeeTypes: string[]
  billingFrequency: string
  currency?: string
  effectiveFrom: string
  effectiveTo: string
  notes?: string
  /** The operator acknowledged that a date is more than 2 years from the school's today. */
  acknowledgeDateWarning?: boolean
}

/**
 * Body for PATCH .../agreements/:id. A financial change to an active agreement
 * creates version N+1 and supersedes it; a draft edits in place.
 * `agreementType` and `terms` travel together.
 */
export interface UpdateAgreementDto {
  version: number
  familyId?: string | null
  title?: string
  payer?: AgreementPayer
  studentIds?: string[]
  agreementType?: AgreementType
  terms?: AgreementTerms
  coveredFeeTypes?: string[]
  billingFrequency?: string
  currency?: string
  effectiveFrom?: string
  effectiveTo?: string
  notes?: string
}

/** Body for POST .../agreements/:id/activate. */
export interface ActivateAgreementDto {
  version: number
  /** Acknowledge (and proceed past) an open-invoice conflict on activation. */
  acknowledgeOpenInvoices?: boolean
  /** Proceed past the AGREEMENT_DATE_WARNING 409 (a date more than 2 years from today). */
  acknowledgeDateWarning?: boolean
}

/** Body for POST .../agreements/:id/cancel. */
export interface CancelAgreementDto {
  version: number
  reason?: string
}

/**
 * Body for POST .../agreements/:id/cancel with `mode: 'end'` (edforge#1768).
 * Send only with finS6Contracts: the live server's cancel ignores `mode`.
 */
export interface EndAgreementDto {
  version: number
  mode: 'end'
  endMode: 'date' | 'termEnd' | 'mistake'
  endsOn?: string
  paidAhead?: { action: 'refund' | 'keep' }
  reason: string
}

export interface EndAgreementResult {
  agreement: Agreement
  endsOn: string
  /** A future end keeps the agreement active and shortens `effectiveTo`. */
  scheduled: boolean
  paidAhead: { amount: number; action?: 'refund' | 'keep' }
}

/** Query filter for the agreements list. */
export interface AgreementFilterDto {
  status?: AgreementStatus
  limit?: number
  cursor?: string
}

// ============================================================================
// INVOICE PROVENANCE (finance) — where each invoice line came from
// ============================================================================

/** The origin of a single provenance line. */
export type ProvenanceLineSource = 'fee_structure' | 'agreement' | 'custom'

/** One line of an invoice's provenance record. */
export interface InvoiceProvenanceLine {
  lineId: string
  description: string
  source: ProvenanceLineSource
  feeStructureId?: string
  feeStructureVersion?: number
  feeStructureName?: string
  agreementId?: string
  agreementVersion?: number
  agreementTitle?: string
  /** Catalog fee structures this agreement line suppressed. */
  suppressedFeeStructures?: Array<{
    id: string
    name: string
    feeType: string
  }>
  discount?: {
    amount: number
    reason?: string
    discountRuleId?: string
    ruleName?: string
  }
}

/**
 * Full provenance for an invoice — GET .../invoices/:invoiceId/provenance.
 * Explains, line by line, whether pricing came from the catalog, an
 * agreement, or a custom line, plus any operator override that bypassed a
 * fee structure at generate time.
 */
export interface InvoiceProvenance {
  invoiceId: string
  invoiceNumber: string
  feeOverrideMode?: 'catalog' | 'agreement'
  agreementId?: string
  agreementVersion?: number
  lines: InvoiceProvenanceLine[]
  overrides?: Array<{
    agreementId: string
    agreementTitle?: string
    requestedFeeStructureIds: string[]
    bypassedAt?: string
    operatorId?: string
  }>
}

/**
 * Statement of account — GET .../student-accounts/:accountId/statement.
 *
 * The document that carries a previous balance. An invoice never does:
 * EdForge bills open-item, so restating arrears here keeps the original
 * invoices as the things actually owed, where charging them again on a new
 * invoice would demand the same money twice.
 *
 * `previousBalance + periodCharges − periodPayments === closingBalance`
 * holds by construction.
 */
export interface AccountStatement {
  accountId: string
  studentId: string
  schoolId: string
  studentName: string
  /** Authoritative full name from academics; absent when enrollment data is missing. */
  studentFullName?: string
  gradeLevel?: string
  currency: string
  periodFrom: string
  periodTo: string
  previousBalance: number
  lines: StatementLine[]
  periodCharges: number
  periodPayments: number
  /**
   * FIN-8.1 breakdown, signed as on the ledger (absent from an older API):
   * periodCharges = grossCharges + adjustments + writeOffs;
   * periodPayments = grossReceipts + creditAdjustments + voids + refunds.
   */
  grossCharges?: number
  adjustments?: number
  writeOffs?: number
  grossReceipts?: number
  /** Credit-side adjustments (≥ 0), e.g. a legacy previous-dues reduction. Absent = 0. */
  creditAdjustments?: number
  voids?: number
  refunds?: number
  closingBalance: number
  /** Unsettled portion of the pre-EdForge carry-forward, when the account has one. */
  openingBalanceRemaining?: number
  /** Period activity hit the server's page ceiling; `lines` is incomplete. */
  truncated: boolean
  generatedAt: string
}
