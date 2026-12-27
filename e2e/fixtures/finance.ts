/**
 * Finance MFE mock layer — deterministic `page.route` mocks for the
 * family-billing surfaces (agreements, agreement-aware invoicing, family
 * payments, provenance, dashboard coverage). Layer ON TOP of the shell mocks
 * (mockShellApi) — routes registered later win, so these override the shell
 * catch-all.
 *
 * Response envelopes are the BACKEND GROUND TRUTH the FE was bitten by:
 *   - lists are wrapped `{ items, hasMore, lastEvaluatedKey? }`
 *   - GET .../agreements/:id/versions is WRAPPED `{ items: [...] }` (the
 *     "t is not iterable" regression) — this fixture never serves a bare array
 *   - detail/mutation responses are bare entities
 *   - 409 bodies are the wire envelope the backend GlobalExceptionFilter
 *     emits — `{ statusCode, errorCode: 'CONFLICT', code, message, ...payload,
 *     timestamp, requestId, path }` — with the domain `code` discriminators
 *     (CONFLICTING_OPEN_INVOICES, AGREEMENT_OVERLAP, AGREEMENT_ACTIVE)
 *   - 400 validation bodies follow the nestjs-zod shape
 *     `{ statusCode, errorCode, message, errors[], details.validationErrors[] }`
 *
 * Reuses the E2E tenant/school constants from role-data.mjs.
 */

import type { Page, Route } from '@playwright/test'
import { E2E_TENANT } from './role-data.mjs'
import { bsOf, bsRange } from '@edforge/date-utils'
import { fixDate } from './fix-date'

export const SCHOOL_ID = E2E_TENANT.schoolId
const AY_NAME = E2E_TENANT.academicYearName
const AY_ID = E2E_TENANT.academicYearId

const NOW = '2026-06-01T00:00:00.000Z'

/**
 * A school day inside the e2e academic year (2025-04-14 … 2026-04-13, the
 * year the fixtures serve). Finance pages read "today" for the year in
 * force, an agreement's standing, the ledger window and what is late; a spec
 * that leans on any of these pins the clock here, so the calendar moving on
 * never ends the year under it.
 */
export const SCHOOL_DAY = '2026-01-15'

/** Freeze the page's clock on SCHOOL_DAY, mid-morning in Kathmandu. Call before page.goto. */
export async function pinSchoolDay(page: Page, day: string = SCHOOL_DAY): Promise<void> {
  await fixDate(page, `${day}T05:15:00Z`)
}

function json(body: unknown, status = 200) {
  return { status, contentType: 'application/json', body: JSON.stringify(body) }
}

/**
 * A 409 exactly as the backend puts it on the wire: the filter envelope plus
 * the domain `code` and payload the service threw. Never serve a bare
 * `{ code, message }` — the FE must be proven against the real shape.
 */
function conflict409(code: string, message: string, payload: Dict = {}) {
  return json(
    {
      statusCode: 409,
      errorCode: 'CONFLICT',
      code,
      message,
      ...payload,
      timestamp: NOW,
      requestId: 'e2e-request',
      path: '/api/finance',
    },
    409,
  )
}

type Dict = Record<string, unknown>

// ---------------------------------------------------------------------------
// Deterministic seed data
// ---------------------------------------------------------------------------

/** Students the finance flows search/pick (academics search shape). */
export const FINANCE_STUDENTS = [
  { studentId: 'stu-aarav', firstName: 'Aarav', lastName: 'Sharma', fullName: 'Aarav Sharma', studentNumber: '001', currentGradeLevel: '9', status: 'active' },
  { studentId: 'stu-bhavna', firstName: 'Bhavna', lastName: 'Poudel', fullName: 'Bhavna Poudel', studentNumber: '002', currentGradeLevel: '9', status: 'active' },
  { studentId: 'stu-chandra', firstName: 'Chandra', lastName: 'Thapa', fullName: 'Chandra Thapa', studentNumber: '003', currentGradeLevel: '10', status: 'active' },
]

// ---------------------------------------------------------------------------
// Factories — each returns a full backend-shaped entity; overrides win.
// ---------------------------------------------------------------------------

/** A family-billing Agreement (bare entity, as detail/mutation responses). */
export function agreement(overrides: Dict = {}): Dict {
  return {
    id: 'agr-1',
    schoolId: SCHOOL_ID,
    title: 'Sharma Family Agreement 2082',
    payer: { name: 'Ram Sharma', phone: '9841000001', email: 'ram@example.com' },
    studentIds: ['stu-aarav', 'stu-bhavna'],
    agreementType: 'fixed_total',
    terms: {
      agreementType: 'fixed_total',
      totalAmount: 60000,
      allocation: [
        { studentId: 'stu-aarav', amount: 40000 },
        { studentId: 'stu-bhavna', amount: 20000 },
      ],
    },
    coveredFeeTypes: ['tuition', 'exam'],
    billingFrequency: 'monthly',
    currency: 'NPR',
    effectiveFrom: '2025-04-14',
    effectiveTo: '2026-04-13',
    status: 'draft',
    version: 1,
    statusHistory: [],
    createdBy: 'e2e-accountant',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

/** An Invoice (bare entity). feeOverrideMode 'catalog' | 'agreement'. */
export function invoice(overrides: Dict = {}): Dict {
  return {
    id: 'inv-1',
    invoiceNumber: 'INV-2082-0001',
    studentAccountId: 'acct-aarav',
    studentId: 'stu-aarav',
    studentName: 'Aarav Sharma',
    schoolId: SCHOOL_ID,
    schoolName: E2E_TENANT.schoolName,
    academicYear: AY_NAME,
    billingPeriod: '2082 Baisakh',
    lineItems: [
      {
        id: 'line-1',
        feeStructureId: 'fee-tuition',
        description: 'Tuition Fee',
        amount: 5000,
        quantity: 1,
        discount: 0,
        taxRate: 0,
        taxAmount: 0,
        total: 5000,
      },
    ],
    subtotal: 5000,
    taxTotal: 0,
    discountTotal: 0,
    grandTotal: 5000,
    amountPaid: 0,
    amountDue: 5000,
    currency: 'NPR',
    dueDate: '2026-08-01',
    issuedDate: '2026-06-01',
    status: 'issued',
    statusHistory: [],
    feeOverrideMode: 'catalog',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

/** A Payment (bare entity, as POST /payments/manual responds). */
export function payment(overrides: Dict = {}): Dict {
  return {
    id: 'pay-1',
    invoiceId: 'inv-1',
    studentAccountId: 'acct-aarav',
    schoolId: SCHOOL_ID,
    amount: 5000,
    currency: 'NPR',
    gateway: 'cash',
    status: 'completed',
    paidAt: NOW,
    paidBy: 'e2e-accountant',
    receiptNumber: 'RCT-2082-0001',
    metadata: {},
    refunds: [],
    studentName: 'Aarav Sharma',
    invoiceNumber: 'INV-2082-0001',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

/**
 * Every payment shape the list and receipt pages render, with the server's
 * resolved `targets` (Sprint 11 Phase 1). `legacy: true` drops `targets` and
 * `studentId`, as an older API answers.
 */
export function paymentShapes({ legacy = false }: { legacy?: boolean } = {}): Record<string, Dict> {
  const shape = (overrides: Dict): Dict => {
    const row = payment(overrides)
    if (legacy) {
      delete row.targets
      delete row.studentId
    }
    return row
  }
  const aarav = { studentId: 'stu-aarav', studentName: 'Aarav Sharma' }
  const sita = { studentId: 'stu-sita', studentName: 'Sita Sharma' }
  return {
    plain: shape({
      id: 'pay-plain',
      receiptNumber: 'RCT-2082-0001',
      studentId: aarav.studentId,
      targets: [{ kind: 'invoice', invoiceId: 'inv-1', invoiceNumber: 'INV-2082-0001', ...aarav, amount: 5000 }],
    }),
    previousOnly: shape({
      id: 'pay-prev',
      receiptNumber: 'RCT-2082-0002',
      invoiceId: null,
      amount: 1200,
      studentId: sita.studentId,
      studentAccountId: 'acct-sita',
      studentName: legacy ? undefined : sita.studentName,
      invoiceNumber: legacy ? undefined : null,
      applications: [{ targetType: 'opening_balance', studentId: sita.studentId, amount: 1200 }],
      targets: [{ kind: 'previous_balance', ...sita, asOf: '2026-04-14', amount: 1200 }],
    }),
    mixed: shape({
      id: 'pay-mixed',
      receiptNumber: 'RCT-2082-0003',
      invoiceId: 'inv-1',
      amount: 3000,
      studentId: aarav.studentId,
      invoiceNumber: legacy ? 'INV-2082-0001' : null,
      applications: [
        { targetType: 'invoice', invoiceId: 'inv-1', amount: 2000 },
        { targetType: 'opening_balance', amount: 1000 },
      ],
      targets: [
        { kind: 'invoice', invoiceId: 'inv-1', invoiceNumber: 'INV-2082-0001', ...aarav, amount: 2000 },
        { kind: 'previous_balance', ...aarav, asOf: '2026-04-14', amount: 1000 },
      ],
    }),
    family: shape({
      id: 'pay-family',
      receiptNumber: 'RCT-2082-0004',
      invoiceId: null,
      studentAccountId: null,
      amount: 9000,
      familyId: 'fam-sharma',
      studentName: legacy ? undefined : 'Aarav Sharma, Sita Sharma',
      invoiceNumber: legacy ? undefined : null,
      applications: [
        { targetType: 'invoice', invoiceId: 'inv-1', amount: 5000 },
        { targetType: 'invoice', invoiceId: 'inv-2', amount: 4000 },
      ],
      targets: [
        { kind: 'invoice', invoiceId: 'inv-1', invoiceNumber: 'INV-2082-0001', ...aarav, amount: 5000 },
        { kind: 'invoice', invoiceId: 'inv-2', invoiceNumber: 'INV-2082-0002', ...sita, amount: 4000 },
      ],
    }),
    voided: shape({
      id: 'pay-voided',
      receiptNumber: 'RCT-2082-0005',
      status: 'cancelled',
      invoiceId: null,
      amount: 800,
      studentId: sita.studentId,
      studentAccountId: 'acct-sita',
      studentName: legacy ? undefined : sita.studentName,
      invoiceNumber: legacy ? undefined : null,
      metadata: { voidedAt: NOW, voidReason: 'Duplicate entry' },
      applications: [{ targetType: 'opening_balance', studentId: sita.studentId, amount: 800 }],
      targets: [{ kind: 'previous_balance', ...sita, asOf: '2026-04-14', amount: 800 }],
    }),
    refunded: shape({
      id: 'pay-refunded',
      receiptNumber: 'RCT-2082-0006',
      status: 'refunded',
      studentId: aarav.studentId,
      refunds: [
        {
          id: 'ref-1',
          paymentId: 'pay-refunded',
          amount: 5000,
          reason: 'Overpaid',
          status: 'completed',
          refundedAt: NOW,
          createdAt: NOW,
        },
      ],
      targets: [{ kind: 'invoice', invoiceId: 'inv-1', invoiceNumber: 'INV-2082-0001', ...aarav, amount: 5000 }],
    }),
  }
}

/** Bare InvoiceProvenance for GET .../invoices/:id/provenance. */
export function provenance(overrides: Dict = {}): Dict {
  return {
    invoiceId: 'inv-1',
    invoiceNumber: 'INV-2082-0001',
    feeOverrideMode: 'agreement',
    agreementId: 'agr-1',
    agreementVersion: 1,
    lines: [
      {
        lineId: 'line-1',
        description: 'Tuition (agreement pricing)',
        source: 'agreement',
        agreementId: 'agr-1',
        agreementVersion: 1,
        agreementTitle: 'Sharma Family Agreement 2082',
        suppressedFeeStructures: [
          { id: 'fee-tuition', name: 'Tuition Fee', feeType: 'tuition' },
        ],
      },
      {
        lineId: 'line-2',
        description: 'Transport Fee',
        source: 'fee_structure',
        feeStructureId: 'fee-transport',
        feeStructureName: 'Transport Fee',
        discount: { amount: 200, ruleName: 'Sibling discount' },
      },
      {
        lineId: 'line-3',
        description: 'Late admission surcharge',
        source: 'custom',
      },
    ],
    ...overrides,
  }
}

/** GET /finance/schools/:sid/families/:fid/open-invoices response. */
export function familyOpenInvoices(overrides: Dict = {}): Dict {
  return {
    students: [
      { studentId: 'stu-aarav', studentName: 'Aarav Sharma' },
      { studentId: 'stu-bhavna', studentName: 'Bhavna Poudel' },
    ],
    openInvoices: [
      { invoiceId: 'inv-fam-1', invoiceNumber: 'INV-2082-0101', studentId: 'stu-aarav', studentName: 'Aarav Sharma', amountDue: 4000, dueDate: '2026-08-01' },
      { invoiceId: 'inv-fam-2', invoiceNumber: 'INV-2082-0102', studentId: 'stu-bhavna', studentName: 'Bhavna Poudel', amountDue: 2500, dueDate: '2026-08-01' },
    ],
    totalDue: 6500,
    suggestedAllocation: [
      { invoiceId: 'inv-fam-1', amount: 4000 },
      { invoiceId: 'inv-fam-2', amount: 2500 },
    ],
    ...overrides,
  }
}

/** GET /academics/students/:studentId/family response (family | null + siblings). */
export function studentFamily(overrides: Dict = {}): Dict {
  return {
    family: {
      id: 'fam-sharma-1',
      schoolId: SCHOOL_ID,
      name: 'Sharma Family',
      primaryContact: { name: 'Ram Sharma', phone: '9841000001' },
      createdBy: 'e2e-accountant',
      createdAt: NOW,
      updatedAt: NOW,
    },
    siblings: [
      { studentId: 'stu-bhavna', studentName: 'Bhavna Poudel', gradeLevel: '9', status: 'active' },
    ],
    ...overrides,
  }
}

/** GET /finance/schools/:sid/families/:fid/summary — every member's balance (FamilySummaryResponse). */
export function familySummary(overrides: Dict = {}): Dict {
  return {
    familyId: 'fam-sharma-1',
    familyName: 'Sharma Family',
    members: [
      { studentId: 'stu-aarav', studentName: 'Aarav Sharma', balance: 5000, totalPaid: 1500, lastPaymentDate: '2026-06-01', openInvoiceCount: 1, openAmountDue: 5000 },
      { studentId: 'stu-bhavna', studentName: 'Bhavna Poudel', balance: 0, totalPaid: 0, lastPaymentDate: null, openInvoiceCount: 0, openAmountDue: 0 },
    ],
    totals: { balance: 5000, openAmountDue: 5000 },
    ...overrides,
  }
}

/** GET /finance/schools/:sid/payments/summary (FIN-8.9). */
export function paymentsSummary(overrides: Dict = {}): Dict {
  return {
    schoolId: SCHOOL_ID,
    completed: { count: 12, amount: 96000 },
    partiallyRefunded: { count: 1, amount: 8000, refundedAmount: 2000, netAmount: 6000 },
    refunded: { count: 1, amount: 5000 },
    voided: { count: 2, amount: 7000 },
    pending: { count: 0, amount: 0 },
    failed: { count: 0, amount: 0 },
    netCollected: 102000,
    totalRefunded: 7000,
    totalCount: 16,
    generatedAt: NOW,
    truncated: false,
    ...overrides,
  }
}

/** GET /finance/schools/:sid/dashboard/summary — incl. agreementCoverage. */
export function dashboardSummary(overrides: Dict = {}): Dict {
  return {
    totalInvoiced: 500000,
    totalCollected: 320000,
    outstanding: 180000,
    overdue: 90000,
    collectionRate: 64,
    invoicesByStatus: { draft: 2, issued: 5, paid: 4, overdue: 1 },
    // Required by the summary contract (packages/types DashboardSummary): the
    // overlap of past-due and partly paid, and the drafts among the invoices.
    pastDuePartiallyPaid: { count: 0, amount: 0 },
    draftTotals: { count: 2, amount: 10000 },
    paymentsByGateway: { cash: 6, bank_transfer: 2 },
    byFeeType: [
      { feeType: 'tuition', invoiceCount: 8, totalAmount: 400000, collectedAmount: 260000 },
    ],
    agingReport: [
      // Not due + late = outstanding, as owedSummary reads them (S3-08).
      { label: 'Current', minDays: 0, maxDays: 0, count: 3, amount: 90000 },
      { label: '1-30', minDays: 1, maxDays: 30, count: 1, amount: 45000 },
      { label: '31-60', minDays: 31, maxDays: 60, count: 1, amount: 45000 },
    ],
    monthlyCollections: [
      { month: '2026-05', collected: 160000, invoiced: 250000, paymentCount: 4 },
    ],
    byGradeLevel: [
      { gradeLevel: '9', invoiceCount: 6, totalInvoiced: 300000, totalCollected: 200000, outstanding: 100000 },
    ],
    recentPayments: [],
    recentInvoices: [],
    agreementCoverage: {
      studentsCovered: 12,
      activeAgreements: 3,
      invoicedViaAgreement: { count: 5, amount: 250000 },
    },
    ...overrides,
  }
}

// ---------------------------------------------------------------------------
// Options + capture
// ---------------------------------------------------------------------------

export interface ValidationErrorEntry {
  path: Array<string | number>
  message: string
  code: string
}

export interface FinanceMockOptions {
  /** Agreements list (also serves detail by id). */
  agreements?: Dict[]
  /** Explicit detail override (else looked up from `agreements` by URL id). */
  agreementDetail?: Dict
  /** Version chain — ALWAYS served wrapped as `{ items }` (regression fence). */
  agreementVersions?: Dict[]
  /**
   * Activation behavior:
   *   'ok'       → 200 activated agreement
   *   'conflict' → 409 CONFLICTING_OPEN_INVOICES until the retry body carries
   *                acknowledgeOpenInvoices:true (then 200)
   *   'overlap'  → 409 AGREEMENT_OVERLAP, terminal
   */
  activateResponse?: 'ok' | 'conflict' | 'overlap'
  activateConflicts?: Array<{ invoiceId: string; invoiceNumber: string; grandTotal: number; matchedFeeTypes: string[] }>
  /** POST /agreements: 'ok' → 201 bare agreement; 'validation_error' → nestjs-zod 400. */
  createAgreementResponse?: 'ok' | 'validation_error'
  validationErrors?: ValidationErrorEntry[]
  invoices?: Dict[]
  invoiceDetail?: Dict
  /** Ledger audit rows for GET /finance/schools/:id/audit (FIN-4.9). */
  auditItems?: Dict[]
  /** userId → display name for GET /users/:id/display-name. */
  displayNames?: Record<string, string>
  /**
   * Single-generate behavior:
   *   'ok'                          → 201 bare invoice
   *   'agreement_active'            → 409 AGREEMENT_ACTIVE with existingInvoiceId
   *   'agreement_active_no_existing'→ 409 AGREEMENT_ACTIVE WITHOUT existingInvoiceId
   * Both 409 modes succeed (201) when the retry body carries overrideAgreement:true.
   */
  generateResponse?: 'ok' | 'agreement_active' | 'agreement_active_no_existing'
  provenanceBody?: Dict
  dashboard?: Dict
  /** GET /student-accounts/summary (dashboard "Account balances"). */
  studentAccountsSummary?: Dict
  studentFamilyBody?: Dict
  /** GET /families/:fid/summary (the student account's family card). */
  familySummaryBody?: Dict
  familyOpenInvoicesBody?: Dict
  feeStructures?: Dict[]
  students?: Dict[]
  manualPaymentResult?: Dict
  /** Payments list rows (GET /payments) and GET /finance/payments/:id by id. */
  payments?: Dict[]
  /**
   * Rows per server page of GET /payments (default: every row in one page).
   * The mock filters by `search` and `status` BEFORE paging, as the server
   * does (Sprint 11 Phase 2), so a match on the last page comes back first.
   */
  paymentsPageSize?: number
  /**
   * GET /payments/summary (FIN-8.9): a body (default `paymentsSummary()`), or
   * 'missing' for an API without the route (403 Missing Authentication Token).
   */
  paymentsSummary?: Dict | 'missing'
  /** Answer to POST /payments/:id/refund (FIN-5.8). Default 201. */
  refundAnswer?: { status: number; body: Dict }
  /** Answer to POST /invoices/:id/adjustments (FIN-5.9). Default 201 with the invoice. */
  adjustmentAnswer?: { status: number; body: Dict }
}

export interface FinanceCapture {
  /** Every non-GET the finance/academics mock layer fulfilled, in order. */
  writes: Array<{ method: string; url: string; body: Dict | undefined }>
  /** Finance-scoped calls only the finance catch-all handled — coverage gaps. */
  unmocked: string[]
}

const DEFAULT_VALIDATION_ERRORS: ValidationErrorEntry[] = [
  {
    path: ['coveredFeeTypes', 0],
    message: 'Covered fee type must be one of tuition, admission, exam, transport, library, lab, hostel, uniform, miscellaneous, custom',
    code: 'invalid_enum_value',
  },
  {
    path: ['billingFrequency'],
    message: 'Billing frequency must be one of one_time, monthly, quarterly, annual',
    code: 'invalid_enum_value',
  },
]

const DEFAULT_CONFLICTS = [
  { invoiceId: 'inv-c1', invoiceNumber: 'INV-2082-0007', grandTotal: 12000, matchedFeeTypes: ['tuition'] },
  { invoiceId: 'inv-c2', invoiceNumber: 'INV-2082-0011', grandTotal: 3500, matchedFeeTypes: ['exam'] },
]

// ---------------------------------------------------------------------------
// mockFinanceApi
// ---------------------------------------------------------------------------

/** The server's payment search: student names, receipt and invoice numbers, any case. */
function matchesPaymentSearch(p: Dict, term: string | null): boolean {
  if (!term || term.trim().length < 2) return true
  const needle = term.trim().toLowerCase()
  const targets = (p.targets as Dict[] | undefined) ?? []
  const haystack = [
    p.receiptNumber,
    p.studentName,
    p.invoiceNumber,
    ...targets.flatMap((t) => [t.studentName, t.invoiceNumber]),
  ]
  return haystack.some((v) => typeof v === 'string' && v.toLowerCase().includes(needle))
}

/**
 * Install the finance + supporting academics mocks. Call AFTER the shell
 * fixture has run (it has, when specs import from e2e/fixtures/test.ts and
 * call this in a beforeEach) so these take precedence over the shell
 * catch-all. Returns the capture for write-payload assertions.
 */
export async function mockFinanceApi(page: Page, opts: FinanceMockOptions = {}): Promise<FinanceCapture> {
  const captured: FinanceCapture = { writes: [], unmocked: [] }

  const agreements = opts.agreements ?? [
    agreement({ id: 'agr-1', status: 'active', statusHistory: [{ from: 'draft', to: 'active', changedAt: NOW, changedBy: 'e2e-accountant' }] }),
    agreement({
      id: 'agr-2',
      title: 'Thapa Brothers 2082',
      payer: { name: 'Hari Thapa' },
      studentIds: ['stu-chandra'],
      agreementType: 'per_student',
      terms: {
        agreementType: 'per_student',
        lines: [
          { studentId: 'stu-chandra', feeType: 'tuition', amount: 15000 },
          { studentId: 'stu-chandra', feeType: 'transport', amount: 4000 },
        ],
      },
      coveredFeeTypes: ['tuition', 'transport'],
      status: 'draft',
    }),
  ]
  const invoices = opts.invoices ?? [
    invoice({ id: 'inv-1', invoiceNumber: 'INV-2082-0001', feeOverrideMode: 'agreement', agreementId: 'agr-1', agreementVersion: 1 }),
    invoice({ id: 'inv-2', invoiceNumber: 'INV-2082-0002', studentId: 'stu-bhavna', studentName: 'Bhavna Poudel', status: 'draft', feeOverrideMode: 'catalog' }),
  ]
  const feeStructures = opts.feeStructures ?? [
    { id: 'fee-tuition', schoolId: SCHOOL_ID, name: 'Tuition Fee', feeType: 'tuition', amount: 5000, taxRate: 0, frequency: 'monthly', academicYear: AY_NAME, isActive: true },
    { id: 'fee-exam', schoolId: SCHOOL_ID, name: 'Exam Fee', feeType: 'exam', amount: 1500, taxRate: 0, frequency: 'one_time', academicYear: AY_NAME, isActive: true },
  ]
  const students = opts.students ?? FINANCE_STUDENTS

  const record = (route: Route) => {
    const req = route.request()
    if (req.method() !== 'GET') {
      captured.writes.push({ method: req.method(), url: req.url(), body: req.postDataJSON?.() as Dict | undefined })
    }
  }

  // Finance-scoped catch-all — registered FIRST so every later (more
  // specific) route wins. Anything landing here is a mock-layer gap.
  await page.route('**/api/finance/**', async (route) => {
    const req = route.request()
    record(route)
    captured.unmocked.push(`${req.method()} ${new URL(req.url()).pathname}`)
    await route.fulfill(json({}))
  })

  // A school without the money rules (`finMoneyApprovals` off): the server has no requests to read.
  await page.route('**/api/finance/schools/*/money-requests*', (route) =>
    route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'FEATURE_DISABLED', message: 'Cannot find resource' }) }),
  )

  // ── Workspace settings fallback (FinanceLayout 500ms fallback fetch) ──────
  await page.route('**/api/tenants/my/settings**', (route) =>
    route.fulfill(
      json({
        regional: {
          defaultCurrency: 'NPR',
          defaultTimezone: 'Asia/Kathmandu',
          defaultCalendarSystem: 'gregorian',
          defaultNumberFormat: 'south_asian',
          defaultLocale: 'en-US',
          defaultWeekStartsOn: 'sunday',
        },
      }),
    ),
  )

  // ── Identity: school entity (grade filter options) + academic years ───────
  await page.route(`**/api/schools/${SCHOOL_ID}`, (route) =>
    route.fulfill(
      json({
        schoolId: SCHOOL_ID,
        name: E2E_TENANT.schoolName,
        enabledGradeLevels: ['9', '10'],
      }),
    ),
  )
  await page.route('**/api/schools/*/academic-years**', (route) => {
    const path = new URL(route.request().url()).pathname
    const year = {
      yearId: AY_ID,
      schoolId: SCHOOL_ID,
      name: AY_NAME,
      status: 'active',
      isCurrent: true,
      startDate: '2025-04-14',
      endDate: '2026-04-13',
    }
    if (path.endsWith('/current')) return route.fulfill(json(year))
    return route.fulfill(json({ items: [year], hasMore: false }))
  })

  // ── Academics: student search + student→family resolution ─────────────────
  // Single dispatch route: /academics/students?search=… vs /academics/students/:id/family
  await page.route('**/api/academics/students**', (route) => {
    const url = new URL(route.request().url())
    // Grade counts are not on this backend yet; Batch counts from the roster.
    if (url.pathname.endsWith('/students/grade-counts')) {
      return route.fulfill(json({ statusCode: 404, message: 'Cannot GET' }, 404))
    }
    if (/\/students\/[^/]+\/family$/.test(url.pathname)) {
      // Backend 400s without ?schoolId= — mirror that so a missing param is
      // a loud failure in specs, not a silently-working mock.
      if (!url.searchParams.get('schoolId')) {
        return route.fulfill(
          json({ statusCode: 400, errorCode: 'BAD_REQUEST', message: 'Missing required parameter: schoolId' }, 400),
        )
      }
      return route.fulfill(json(opts.studentFamilyBody ?? studentFamily()))
    }
    const search = (url.searchParams.get('search') ?? '').toLowerCase()
    const matched = search
      ? students.filter((s) => String(s.fullName).toLowerCase().includes(search))
      : students
    return route.fulfill(json({ items: matched, hasMore: false }))
  })

  // ── Finance: fee structures (wrapped list) ─────────────────────────────────
  await page.route('**/api/finance/schools/*/fee-structures**', (route) =>
    // The year's usage summary (#871): partial here, so the fee pages show no billed figure and offer Retire.
    new URL(route.request().url()).pathname.endsWith('/fee-structures/usage')
      ? route.fulfill(json({ schoolId: 'school-1', academicYear: '2082', items: [], truncated: true }))
      : route.fulfill(json({ items: feeStructures, hasMore: false })),
  )

  // ── Finance: dashboard summary ─────────────────────────────────────────────
  await page.route('**/api/finance/schools/*/dashboard/summary**', (route) =>
    route.fulfill(json(opts.dashboard ?? dashboardSummary())),
  )

  await page.route('**/api/finance/schools/*/student-accounts/summary**', (route) =>
    route.fulfill(
      json(
        opts.studentAccountsSummary ?? {
          totalAccounts: 20,
          accountsWithBalance: 7,
          accountsFullyPaid: 10,
          totalOutstanding: 210000,
          totalPaid: 320000,
          truncated: false,
        },
      ),
    ),
  )

  // ── Finance: family open invoices ──────────────────────────────────────────
  await page.route('**/api/finance/schools/*/families/*/open-invoices**', (route) =>
    route.fulfill(json(opts.familyOpenInvoicesBody ?? familyOpenInvoices())),
  )
  await page.route('**/api/finance/schools/*/families/*/summary**', (route) =>
    route.fulfill(json(opts.familySummaryBody ?? familySummary())),
  )

  // ── Finance: payments (manual record + list) ───────────────────────────────
  // The last recorded payment, so the receipt page it opens can read it back.
  let recordedPayment: Dict | null = null
  await page.route('**/api/finance/schools/*/payments**', (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    record(route)
    if (path.endsWith('/payments/manual') && req.method() === 'POST') {
      const body = (req.postDataJSON?.() ?? {}) as Dict
      const applications = Array.isArray(body.applications)
        ? (body.applications as Dict[]).map((a) =>
            a.targetType === 'opening_balance'
              ? { targetType: 'opening_balance', studentId: a.studentId, amount: a.amount }
              : { targetType: 'invoice', invoiceId: a.invoiceId, amount: a.amount },
          )
        : undefined
      const result =
        opts.manualPaymentResult ??
        payment({
          id: 'pay-new',
          receiptNumber: 'RCT-2082-0042',
          amount: body.amount,
          gateway: body.gateway,
          // Family payments have no single invoiceId
          ...(body.invoiceId ? { invoiceId: body.invoiceId } : { invoiceId: null }),
          ...(applications ? { applications } : {}),
        })
      recordedPayment = result
      return route.fulfill(json(result, 201))
    }
    if (path.endsWith('/refund') && req.method() === 'POST') {
      const answer = opts.refundAnswer ?? { status: 201, body: { id: 'ref-1', status: 'completed' } }
      return route.fulfill(json(answer.body, answer.status))
    }
    const params = new URL(req.url()).searchParams
    const rows = (opts.payments ?? []).filter(
      (p) => matchesPaymentSearch(p, params.get('search')) && (!params.get('status') || p.status === params.get('status')),
    )
    const size = opts.paymentsPageSize ?? (rows.length || 1)
    const start = Number(params.get('cursor') ?? 0)
    const end = start + size
    return route.fulfill(
      json({ items: rows.slice(start, end), hasMore: end < rows.length, ...(end < rows.length && { lastEvaluatedKey: String(end) }) }),
    )
  })

  // Registered after the payments family so it wins for /payments/summary.
  await page.route('**/api/finance/schools/*/payments/summary**', (route) =>
    opts.paymentsSummary === 'missing'
      ? route.fulfill(json({ message: 'Missing Authentication Token' }, 403))
      : route.fulfill(json(opts.paymentsSummary ?? paymentsSummary())),
  )

  // ── Finance: one payment + its receipt (GET /finance/payments/:id[/receipt])
  await page.route('**/api/finance/payments/*', (route) => {
    const id = new URL(route.request().url()).pathname.split('/').pop()
    const listed = opts.payments?.find((p) => p.id === id)
    return route.fulfill(json(listed ?? recordedPayment ?? payment({ id })))
  })
  await page.route('**/api/finance/payments/*/receipt?**', (route) => {
    const id = new URL(route.request().url()).pathname.split('/').slice(-2)[0]
    const paid = opts.payments?.find((p) => p.id === id) ?? recordedPayment ?? payment()
    const apps = (paid.applications as Dict[] | undefined) ?? []
    const targets = (paid.targets as Dict[] | undefined) ?? []
    const oneTarget = targets.length === 1 ? targets[0] : undefined
    const lineItems = apps.length
      ? apps.map((a) => ({
          description:
            a.targetType === 'invoice' ? `Invoice ${a.invoiceId} — Aarav Sharma` : 'Previous balance — Aarav Sharma',
          amount: a.amount,
          taxAmount: 0,
          total: a.amount,
        }))
      : [{ description: 'Tuition Fee', amount: paid.amount, taxAmount: 0, total: paid.amount }]
    return route.fulfill(
      json({
        receiptNumber: paid.receiptNumber,
        paymentId: paid.id,
        invoiceNumber: apps.length ? `${apps.length} invoices` : 'INV-2082-0001',
        transactionId: paid.id,
        // The payment's student, as the server's receipt names it; Aarav for a payment that names none.
        studentName: (paid.studentName as string | undefined) ?? 'Aarav Sharma',
        studentId: (paid.studentId as string | undefined) ?? (oneTarget?.studentId as string | undefined) ?? 'stu-aarav',
        schoolName: E2E_TENANT.schoolName,
        paidDate: String(paid.paidAt ?? NOW).slice(0, 10),
        amount: paid.amount,
        currency: 'NPR',
        gateway: paid.gateway,
        gatewayDisplayName: 'Cash',
        lineItems,
        subtotal: paid.amount,
        taxTotal: 0,
        discountTotal: 0,
        grandTotal: paid.amount,
        taxBreakdown: { taxableAmount: paid.amount, taxAmount: 0 },
        paidBy: 'E2E Accountant',
        status: paid.status,
      }),
    )
  })

  // ── Finance: agreements family (list / detail / versions / activate / cancel / create)
  // ── Finance: ledger audit (FIN-4.9) + actor display names ───────────────
  await page.route('**/api/finance/schools/*/audit?**', (route) =>
    route.fulfill(json({ items: opts.auditItems ?? [], hasMore: false })),
  )
  await page.route('**/api/users/*/display-name', (route) => {
    const userId = decodeURIComponent(new URL(route.request().url()).pathname.split('/').slice(-2)[0])
    return route.fulfill(json({ userId, displayName: opts.displayNames?.[userId] ?? 'E2E Staff' }))
  })

  await page.route('**/api/finance/schools/*/agreements**', (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname
    record(route)

    const sub = path.match(/\/agreements\/([^/]+)(?:\/(versions|activate|cancel))?$/)

    // POST /agreements — create draft
    if (!sub && req.method() === 'POST') {
      if (opts.createAgreementResponse === 'validation_error') {
        const errors = opts.validationErrors ?? DEFAULT_VALIDATION_ERRORS
        return route.fulfill(
          json(
            {
              statusCode: 400,
              errorCode: 'BAD_REQUEST',
              message: 'Validation failed',
              errors,
              details: {
                validationErrors: errors.map((e) => ({ ...e, path: e.path.map(String).join('.') })),
              },
            },
            400,
          ),
        )
      }
      const body = (req.postDataJSON?.() ?? {}) as Dict
      return route.fulfill(
        json(agreement({ ...body, id: 'agr-new', status: 'draft', version: 1, statusHistory: [] }), 201),
      )
    }

    // GET /agreements — wrapped list, filtered by ?status=
    if (!sub) {
      const status = url.searchParams.get('status')
      const items = status ? agreements.filter((a) => a.status === status) : agreements
      return route.fulfill(json({ items, hasMore: false }))
    }

    const [, id, action] = sub
    const found = opts.agreementDetail ?? agreements.find((a) => a.id === id) ?? agreements[0]

    if (action === 'versions') {
      // ALWAYS wrapped — the FE once spread this and crashed ("t is not iterable").
      const versions = opts.agreementVersions ?? [found]
      return route.fulfill(json({ items: versions }))
    }

    if (action === 'activate') {
      const body = (req.postDataJSON?.() ?? {}) as Dict
      const mode = opts.activateResponse ?? 'ok'
      if (mode === 'overlap') {
        return route.fulfill(
          conflict409('AGREEMENT_OVERLAP', 'Another active agreement already covers overlapping students or fee types.', {
            studentIds: ['stu-1'],
            conflictingAgreementId: 'agr-9',
          }),
        )
      }
      if (mode === 'conflict' && body.acknowledgeOpenInvoices !== true) {
        return route.fulfill(
          conflict409('CONFLICTING_OPEN_INVOICES', 'Open invoices conflict with this activation.', {
            conflicts: opts.activateConflicts ?? DEFAULT_CONFLICTS,
          }),
        )
      }
      return route.fulfill(
        json({ ...found, status: 'active', statusHistory: [{ from: 'draft', to: 'active', changedAt: NOW, changedBy: 'e2e-accountant' }] }),
      )
    }

    if (action === 'cancel') {
      return route.fulfill(json({ ...found, status: 'cancelled' }))
    }

    // GET /agreements/:id — bare detail
    return route.fulfill(json(found))
  })

  // ── Finance: invoices family (list / generate / detail / provenance / payments)
  await page.route('**/api/finance/schools/*/invoices**', (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname
    record(route)

    // GET /invoices/totals (#872): the fixture's invoices summed, by status, open, late and BS month.
    if (path.endsWith('/invoices/totals')) {
      const status = url.searchParams.get('status')
      const monthBy = url.searchParams.get('monthBy') === 'issued' ? 'issued' : 'due'
      const rows = status ? invoices.filter((i) => status.split(',').includes(String(i.status))) : invoices
      const num = (v: unknown) => (typeof v === 'number' ? v : 0)
      const isOpen = (i: Dict) => i.status === 'issued' || i.status === 'partially_paid' || i.status === 'overdue'
      const sum = (list: Dict[]) => ({
        count: list.length,
        billed: list.reduce((n, i) => n + num(i.grandTotal ?? i.totalAmount), 0),
        collected: list.reduce((n, i) => n + num(i.amountPaid), 0),
        owed: list.filter(isOpen).reduce((n, i) => n + num(i.amountDue), 0),
      })
      const asOf = new Date().toISOString().slice(0, 10)
      const months = new Map<string, Dict[]>()
      for (const i of rows) {
        const bs = bsOf(String((monthBy === 'due' ? i.dueDate : i.issuedDate) ?? ''))
        if (!bs) continue
        const key = `${bs.year}-${String(bs.month).padStart(2, '0')}`
        months.set(key, [...(months.get(key) ?? []), i])
      }
      const byMonth = [...months.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([month, list]) => {
        const range = bsRange(Number(month.slice(0, 4)), Number(month.slice(5, 7)))
        return { month, startDate: range?.start ?? '', endDate: range?.end ?? '', ...sum(list) }
      })
      const statuses = ['draft', 'issued', 'partially_paid', 'overdue', 'paid', 'cancelled', 'written_off']
      return route.fulfill(json({
        schoolId: 'school-e2e',
        asOf,
        calendarSystem: 'bikram_sambat',
        monthBy,
        ...sum(rows),
        byStatus: statuses.map((st) => ({ status: st, ...sum(rows.filter((i) => i.status === st)) })),
        open: sum(rows.filter(isOpen)),
        late: sum(rows.filter((i) => isOpen(i) && String(i.dueDate ?? '') < asOf)),
        byMonth,
        byPeriod: [],
        truncated: false,
      }))
    }

    const sub = path.match(/\/invoices\/([^/]+)(?:\/(provenance|payments|issue|pdf))?$/)

    // POST /invoices — single generate (FB-3.10 AGREEMENT_ACTIVE guard)
    if (!sub && req.method() === 'POST') {
      const body = (req.postDataJSON?.() ?? {}) as Dict
      const mode = opts.generateResponse ?? 'ok'
      if (mode !== 'ok' && body.overrideAgreement !== true) {
        return route.fulfill(
          conflict409('AGREEMENT_ACTIVE', 'An active agreement covers this student for the requested fee types.', {
            agreementId: 'agr-1',
            coveredFeeTypes: ['tuition', 'exam'],
            ...(mode === 'agreement_active' ? { existingInvoiceId: 'inv-1' } : {}),
          }),
        )
      }
      return route.fulfill(json(invoice({ id: 'inv-new', invoiceNumber: 'INV-2082-0099', status: 'draft', feeOverrideMode: 'catalog' }), 201))
    }

    // GET /invoices — wrapped list, filtered by ?status= / ?billingSource=
    if (!sub) {
      const status = url.searchParams.get('status')
      const billingSource = url.searchParams.get('billingSource')
      let items = invoices
      // Take a payment reads each child's own invoices.
      const studentId = url.searchParams.get('studentId')
      if (studentId) items = items.filter((i) => i.studentId === studentId)
      if (status) items = items.filter((i) => status.split(',').includes(String(i.status)))
      if (billingSource === 'agreement') items = items.filter((i) => i.feeOverrideMode === 'agreement')
      if (billingSource === 'standard') items = items.filter((i) => i.feeOverrideMode !== 'agreement')
      return route.fulfill(json({ items, hasMore: false }))
    }

    const [, id, action] = sub

    if (action === 'provenance') {
      return route.fulfill(json(opts.provenanceBody ?? provenance({ invoiceId: id })))
    }
    if (action === 'payments') {
      return route.fulfill(json([]))
    }
    if (action === 'issue') {
      const found = invoices.find((i) => i.id === id) ?? invoices[0]
      return route.fulfill(json({ ...found, status: 'issued' }))
    }
    if (action === 'pdf') {
      return route.fulfill(json({}))
    }

    // PATCH /invoices/:id (cancel/update) or GET detail
    const found = opts.invoiceDetail ?? invoices.find((i) => i.id === id) ?? invoices[0]
    if (req.method() === 'PATCH') {
      const body = (req.postDataJSON?.() ?? {}) as Dict
      return route.fulfill(json({ ...found, ...body }))
    }
    return route.fulfill(json(found))
  })

  // Server-side billing resolution (billable fees, invoice dry run): not on
  // this backend yet. 404 is how an older backend answers, so the page uses
  // its own rules — registered last so these win over the broader routes.
  await page.route('**/api/finance/schools/*/students/*/billable-fees**', (route) =>
    route.fulfill(json({ statusCode: 404, message: 'Cannot GET' }, 404)),
  )
  await page.route('**/api/finance/schools/*/invoices/preview', (route) =>
    route.fulfill(json({ statusCode: 404, message: 'Cannot POST' }, 404)),
  )

  // ── Finance: charge adjustment (FIN-5.9). After the invoices route, so it wins.
  await page.route('**/api/finance/schools/*/invoices/*/adjustments', (route) => {
    record(route)
    const id = new URL(route.request().url()).pathname.split('/').slice(-2)[0]
    const answer = opts.adjustmentAnswer ?? { status: 201, body: invoices.find((i) => i.id === id) ?? invoices[0] }
    return route.fulfill(json(answer.body, answer.status))
  })

  return captured
}
