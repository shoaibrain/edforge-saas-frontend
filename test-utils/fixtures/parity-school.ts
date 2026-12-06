/**
 * The parity school: one dataset at production scale that every surface reads,
 * so phone, tablet and desktop tests (vitest + MSW, and the Playwright mock
 * layer in e2e/fixtures/scale.ts) assert the same figure for the same fact.
 *
 * Built from one table, mirroring the design branch's `_build/shared.mjs` (F)
 * and `checks.mjs` (#781, round 4 `ec655a21`): the figures there are the
 * figures here, and the rows are generated from them so parts add up to
 * wholes. Plain TypeScript with no imports, so Node, vitest and Playwright
 * can all load it.
 *
 * Money words (one meaning each, wave-5 glossary):
 *   owed = this year's open invoices = not due + late
 *   late = past its due date, in age buckets 1–30, 31–60, over 60 days
 *   previous dues (carried from 2082) are kept apart from owed
 */

export const PARITY_IDS = {
  tenantId: 'tenant-e2e',
  schoolId: 'school-e2e',
  academicYearId: 'ay-2082-2083',
  academicYearName: '2082-2083',
} as const

/** NPR amounts, in rupees. 1 lakh = 100,000; 1 crore = 10,000,000. */
const LAKH = 100_000
const CRORE = 10_000_000

/** The one table. Every other export is derived from it. */
export const PARITY = {
  enrolled: 272,
  classrooms: 10,
  marked: 113,
  classroomsTaken: 4,
  staff: 24,
  staffIn: 22,
  staffAway: 2,
  cantSignIn: 3,
  billed: 2.61 * CRORE,
  collectedYear: 61.0 * LAKH,
  owed: 2.0 * CRORE,
  notDue: 1.686 * CRORE,
  late: 31.4 * LAKH,
  late1to30: 11.8 * LAKH,
  late31to60: 8.1 * LAKH,
  lateOver60: 11.5 * LAKH,
  lateAccounts: 64,
  over60Accounts: 18,
  previousDues: 1.9 * LAKH,
  previousDuesAccounts: 8,
  accountsOwing: 241,
  accountsNothingOwed: 31,
  /** Payments taken this month (Mangsir). */
  monthPayments: 186,
  monthCollected: 1_100_400,
  /** Invoices billed this year: 272 students × 9 monthly bills + 5 one-off. */
  invoices: 272 * 9 + 5,
  /** The real list page size the finance lists ask for. */
  financePageLimit: 200,
} as const

/** Classrooms today: [name, students, present or null when not marked]. Same rows as the boards. */
export const PARITY_CLASSROOMS: ReadonlyArray<readonly [string, number, number | null]> = [
  ['Grade 1 A', 30, 29],
  ['Grade 2 A', 29, null],
  ['Grade 3 A', 28, 27],
  ['Grade 4 A', 28, 27],
  ['Grade 5 A', 27, 25],
  ['Grade 6 A', 27, null],
  ['Grade 7 A', 26, null],
  ['Grade 8 A', 26, null],
  ['Grade 9 A', 26, null],
  ['Grade 10 A', 25, null],
]

const FIRST = ['Aarav', 'Asha', 'Bibek', 'Bhawana', 'Chandra', 'Deepa', 'Dipesh', 'Gita', 'Hari', 'Ishwor', 'Kabita', 'Laxmi', 'Manish', 'Nisha', 'Prakash', 'Rina', 'Sagar', 'Sita', 'Suman', 'Usha']
const LAST = ['Karki', 'Thapa', 'Magar', 'Rai', 'Gurung', 'Shrestha', 'Tamang', 'Adhikari', 'Bista', 'Pokharel', 'Subedi', 'Rana', 'Poudel', 'Khadka']

const pad = (n: number, w = 3) => String(n).padStart(w, '0')
const NOW = '2026-12-06T04:00:00.000Z'

export interface ParityStudent {
  id: string
  studentId: string
  schoolId: string
  firstName: string
  lastName: string
  fullName: string
  gradeLevel: string
  sectionName: string
  studentNumber: string
  status: 'active'
  familyId: string
}

/** 272 enrolled students, filled classroom by classroom, sorted by name like the API's `sort=name`. */
export const PARITY_STUDENTS: ParityStudent[] = (() => {
  const rows: ParityStudent[] = []
  let i = 0
  for (const [room, size] of PARITY_CLASSROOMS) {
    const grade = room.replace('Grade ', '').replace(' A', '')
    for (let k = 0; k < size; k++, i++) {
      const firstName = FIRST[(i * 7) % FIRST.length]
      const lastName = LAST[(i * 11) % LAST.length]
      rows.push({
        id: `stu-${pad(i + 1)}`,
        studentId: `stu-${pad(i + 1)}`,
        schoolId: PARITY_IDS.schoolId,
        firstName,
        lastName,
        fullName: `${firstName} ${lastName}`,
        gradeLevel: grade,
        sectionName: room,
        studentNumber: pad(i + 1, 4),
        status: 'active',
        familyId: `fam-${pad(Math.floor(i / 1.53) + 1)}`,
      })
    }
  }
  return rows.sort((a, b) => a.fullName.localeCompare(b.fullName) || a.id.localeCompare(b.id))
})()

export interface ParityAccount {
  id: string
  studentId: string
  schoolId: string
  studentName: string
  studentFullName: string
  gradeLevel: string
  balance: number
  totalPaid: number
  lastPaymentDate: string | null
  createdAt: string
  updatedAt: string
}

/**
 * One account per enrolled student. The first `accountsOwing` owe; the owed
 * total is spread so the balances add up exactly to `owed`.
 */
export const PARITY_ACCOUNTS: ParityAccount[] = PARITY_STUDENTS.map((s, i) => {
  const owing = i < PARITY.accountsOwing
  const base = Math.floor(PARITY.owed / PARITY.accountsOwing)
  const balance = owing ? base + (i === 0 ? PARITY.owed - base * PARITY.accountsOwing : 0) : 0
  const paidBase = Math.floor(PARITY.collectedYear / PARITY.enrolled)
  const totalPaid = paidBase + (i === 0 ? PARITY.collectedYear - paidBase * PARITY.enrolled : 0)
  return {
    id: `acct-${s.id.slice(4)}`,
    studentId: s.id,
    schoolId: PARITY_IDS.schoolId,
    studentName: s.fullName,
    studentFullName: s.fullName,
    gradeLevel: s.gradeLevel,
    balance,
    totalPaid,
    lastPaymentDate: '2026-11-20',
    createdAt: NOW,
    updatedAt: NOW,
  }
})

const BS_MONTHS = ['Baisakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Asoj', 'Kartik', 'Mangsir', 'Poush']

export interface ParityInvoice {
  id: string
  invoiceNumber: string
  studentAccountId: string
  studentId: string
  studentName: string
  schoolId: string
  academicYear: string
  billingPeriod: string
  grandTotal: number
  amountPaid: number
  amountDue: number
  currency: 'NPR'
  dueDate: string
  issuedDate: string
  status: 'issued' | 'partially_paid' | 'overdue' | 'paid'
  feeOverrideMode: 'catalog'
  lineItems: Array<{ id: string; feeStructureId: string; description: string; amount: number; quantity: number; discount: number; taxRate: number; taxAmount: number; total: number }>
  subtotal: number
  taxTotal: number
  discountTotal: number
  statusHistory: unknown[]
  createdAt: string
  updatedAt: string
}

/** 2,453 invoices: nine monthly bills per student plus five one-off bills (13 pages at limit 200). */
export const PARITY_INVOICES: ParityInvoice[] = (() => {
  const rows: ParityInvoice[] = []
  const monthly = Math.round(PARITY.billed / PARITY.invoices)
  let n = 0
  const push = (s: ParityStudent, period: string, m: number) => {
    n++
    const status: ParityInvoice['status'] = m < 6 ? 'paid' : m === 6 ? 'overdue' : m === 7 ? 'partially_paid' : 'issued'
    const amountPaid = status === 'paid' ? monthly : status === 'partially_paid' ? Math.round(monthly / 3) : 0
    rows.push({
      id: `inv-${pad(n, 4)}`,
      invoiceNumber: `INV-2083-${pad(n, 4)}`,
      studentAccountId: `acct-${s.id.slice(4)}`,
      studentId: s.id,
      studentName: s.fullName,
      schoolId: PARITY_IDS.schoolId,
      academicYear: PARITY_IDS.academicYearName,
      billingPeriod: `2083 ${period}`,
      grandTotal: monthly,
      amountPaid,
      amountDue: monthly - amountPaid,
      currency: 'NPR',
      dueDate: `2026-${pad(4 + Math.min(m, 8), 2)}-15`,
      issuedDate: `2026-${pad(4 + Math.min(m, 8), 2)}-01`,
      status,
      feeOverrideMode: 'catalog',
      lineItems: [{ id: `line-${n}`, feeStructureId: 'fee-tuition', description: 'Tuition Fee', amount: monthly, quantity: 1, discount: 0, taxRate: 0, taxAmount: 0, total: monthly }],
      subtotal: monthly,
      taxTotal: 0,
      discountTotal: 0,
      statusHistory: [],
      createdAt: NOW,
      updatedAt: NOW,
    })
  }
  for (const s of PARITY_STUDENTS) BS_MONTHS.forEach((p, m) => push(s, p, m))
  for (const s of PARITY_STUDENTS.slice(0, PARITY.invoices - PARITY.enrolled * BS_MONTHS.length)) push(s, 'Exam fee', 8)
  return rows
})()

export interface ParityPayment {
  id: string
  invoiceId: string
  studentAccountId: string
  studentId: string
  studentName: string
  invoiceNumber: string
  schoolId: string
  amount: number
  currency: 'NPR'
  gateway: 'cash' | 'bank_transfer'
  status: 'completed'
  paidAt: string
  paidBy: string
  receiptNumber: string
  metadata: Record<string, unknown>
  refunds: unknown[]
  createdAt: string
  updatedAt: string
}

/** This month's 186 payments; they add up exactly to `monthCollected`. */
export const PARITY_PAYMENTS: ParityPayment[] = Array.from({ length: PARITY.monthPayments }, (_, i) => {
  const s = PARITY_STUDENTS[(i * 13) % PARITY_STUDENTS.length]
  const base = Math.floor(PARITY.monthCollected / PARITY.monthPayments)
  const amount = base + (i === 0 ? PARITY.monthCollected - base * PARITY.monthPayments : 0)
  const day = 1 + (i % 21)
  return {
    id: `pay-${pad(i + 1)}`,
    invoiceId: `inv-${pad(i + 1, 4)}`,
    studentAccountId: `acct-${s.id.slice(4)}`,
    studentId: s.id,
    studentName: s.fullName,
    invoiceNumber: `INV-2083-${pad(i + 1, 4)}`,
    schoolId: PARITY_IDS.schoolId,
    amount,
    currency: 'NPR',
    gateway: i % 2 ? 'bank_transfer' : 'cash',
    status: 'completed',
    paidAt: `2026-11-${pad(16 + Math.floor(day / 2), 2)}T0${4 + (i % 5)}:15:00.000Z`,
    paidBy: 'e2e-accountant',
    receiptNumber: `RCT-2083-${pad(i + 1, 4)}`,
    metadata: {},
    refunds: [],
    createdAt: NOW,
    updatedAt: NOW,
  }
})

/** A list page in the API's `{ items, hasMore, lastEvaluatedKey }` shape; the cursor is the next offset. */
export function parityPage<T>(rows: readonly T[], limit: number, cursor?: string | null): { items: T[]; hasMore: boolean; lastEvaluatedKey?: string } {
  const start = Number(cursor ?? 0) || 0
  const end = start + Math.max(1, limit)
  const hasMore = end < rows.length
  return { items: rows.slice(start, end), hasMore, ...(hasMore ? { lastEvaluatedKey: String(end) } : {}) }
}
