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
  paymentsToday: 11,
  collectedToday: 110_700,
  cashToday: 62_600,
  bankToday: 48_100,
  presentToday: 108,
  absentToday: 5,
  /** Paid invoices this year; with the late and not-due counts they make every invoice. */
  paidInvoices: 573,
  lateInvoices1to30: 111,
  lateInvoices31to60: 76,
  lateInvoicesOver60: 108,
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

/** The fixture's today: Sunday 21 Mangsir 2083. Tests that read ages or "today" pin the clock to it. */
export const PARITY_TODAY = '2026-12-06'

/**
 * A leaver: Grade 4 A's enrolment (the section's `currentEnrollment`) still
 * counts one pupil who has left, as the server's does until the roster is
 * tidied. Students and the Classes facts line both say the enrolled 272, so
 * figure parity fails if any surface sums classroom enrolment instead.
 */
export const PARITY_LEAVERS: ReadonlyArray<readonly [string, number]> = [['Grade 4 A', 1]]

/** Students per grade (sums to enrolled). */
export const PARITY_GRADE_COUNTS: ReadonlyArray<readonly [string, number]> = PARITY_CLASSROOMS.map(([room, n]) => [room.replace(' A', ''), n])

/** Students per stage (sums to enrolled). */
export const PARITY_STAGES: ReadonlyArray<readonly [string, number]> = [
  ['Grades 1–5', 142],
  ['Grades 6–8', 79],
  ['Grades 9–10', 51],
]

/** Collected by BS month, Baisakh to Mangsir, in lakh (sums to paid so far, 61.0 lakh). */
export const PARITY_MONTH_LAKH: readonly number[] = [12.4, 5.6, 4.1, 8.8, 5.1, 7.6, 6.4, 11.0]

/** Mangsir by method: [method, amount, payments] (sums to the month's collected and count). */
export const PARITY_METHODS: ReadonlyArray<readonly ['cash' | 'bank_transfer' | 'cheque', number, number]> = [
  ['cash', 671_200, 136],
  ['bank_transfer', 365_700, 44],
  ['cheque', 63_500, 6],
]

/** Late by age: [bucket, amount, invoices]. Amounts sum to late. */
export const PARITY_LATE_AGES: ReadonlyArray<readonly ['1-30' | '31-60' | '60+', number, number]> = [
  ['1-30', PARITY.late1to30, PARITY.lateInvoices1to30],
  ['31-60', PARITY.late31to60, PARITY.lateInvoices31to60],
  ['60+', PARITY.lateOver60, PARITY.lateInvoicesOver60],
]

/** Today's 11 payments at the counter: [student, classroom, method, time, amount]. */
export const PARITY_TODAY_PAYMENTS: ReadonlyArray<readonly [string, string, 'cash' | 'bank_transfer', string, number]> = [
  ['Asha Karki', 'Grade 6 A', 'cash', '11:05', 12_500],
  ['Bibek Thapa', 'Grade 9 A', 'bank_transfer', '10:31', 24_000],
  ['Chandra Magar', 'Grade 4 A', 'cash', '10:12', 8_200],
  ['Deepa Rai', 'Grade 2 A', 'bank_transfer', '9:58', 15_600],
  ['Isha Pandey', 'Grade 5 A', 'cash', '9:40', 9_800],
  ['Kabita Tamang', 'Grade 3 A', 'cash', '9:31', 7_600],
  ['Jeevan Lama', 'Grade 10 A', 'bank_transfer', '9:22', 4_000],
  ['Nabin Khadka', 'Grade 1 A', 'cash', '9:15', 6_900],
  ['Pramila Sharma', 'Grade 8 A', 'cash', '9:08', 11_200],
  ['Ojaswi Poudel', 'Grade 7 A', 'bank_transfer', '9:01', 4_500],
  ['Rohit Shakya', 'Grade 4 A', 'cash', '8:55', 6_400],
]

export interface ParityStudent {
  id: string
  studentId: string
  schoolId: string
  firstName: string
  lastName: string
  fullName: string
  gradeLevel: string
  /** The API's name for the grade (StudentResponseDto). */
  currentGradeLevel: string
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
        currentGradeLevel: grade,
        sectionName: room,
        studentNumber: pad(i + 1, 4),
        status: 'active',
        familyId: `fam-${pad(Math.floor(i / 1.53) + 1)}`,
      })
    }
  }
  return rows.sort((a, b) => a.fullName.localeCompare(b.fullName) || a.id.localeCompare(b.id))
})()

export interface ParityStaff {
  staffId: string
  firstName: string
  lastName: string
  displayName: string
  jobType: 'teacher' | 'support'
  /** Away today on approved leave. */
  away: boolean
  /** 'ok' signs in; the other two can't sign in yet. */
  signIn: 'ok' | 'invited' | 'no_account'
}

const STAFF_FIRST = ['Ram', 'Sita', 'Hari', 'Gita', 'Prem', 'Durga', 'Nirmala', 'Prakash', 'Sarita', 'Rajan', 'Kamala', 'Bishnu']
const STAFF_LAST = ['Ojha', 'Kunwar', 'Subedi', 'Rana', 'Pokharel', 'Bista', 'Thapa', 'Karki']

/** 24 staff: 16 teachers, 8 support; 2 away today; 3 can't sign in (2 invited, 1 with no account). */
export const PARITY_STAFF: ParityStaff[] = Array.from({ length: PARITY.staff }, (_, i) => {
  const firstName = STAFF_FIRST[i % STAFF_FIRST.length]
  const lastName = STAFF_LAST[(i * 3) % STAFF_LAST.length]
  return {
    staffId: `staff-${pad(i + 1)}`,
    firstName,
    lastName,
    displayName: `${firstName} ${lastName}`,
    jobType: i < 16 ? 'teacher' : 'support',
    away: i === 4 || i === 5,
    signIn: i === 21 || i === 22 ? 'invited' : i === 23 ? 'no_account' : 'ok',
  }
})

type InvoiceKind = 'paid' | 'late1' | 'late31' | 'late60' | 'notDue'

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
  status: 'issued' | 'overdue' | 'paid'
  feeOverrideMode: 'catalog'
  lineItems: Array<{ id: string; feeStructureId: string; description: string; amount: number; quantity: number; discount: number; taxRate: number; taxAmount: number; total: number }>
  subtotal: number
  taxTotal: number
  discountTotal: number
  statusHistory: unknown[]
  createdAt: string
  updatedAt: string
}

const BS_PERIODS = ['Baisakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Asoj', 'Kartik', 'Mangsir', 'Poush']
const DUE: Record<InvoiceKind, string> = { paid: '2026-08-15', late1: '2026-11-20', late31: '2026-10-20', late60: '2026-09-05', notDue: '2026-12-15' }

/**
 * Which kind each of a student's invoices is, by the student's place in the
 * name-sorted roster: 0–30 owe nothing (all paid), 31–48 are the 18 accounts
 * over 60 days late, 49–94 the other late accounts, 95–271 owe but are not late.
 */
function kindsFor(index: number, count: number): InvoiceKind[] {
  const kinds: InvoiceKind[] = Array(count).fill('notDue')
  if (index < PARITY.accountsNothingOwed) return kinds.fill('paid')
  if (index < 49) return kinds.map((k, j) => (j < 6 ? 'late60' : k))
  if (index < 95) {
    // 187 late invoices aged 1–60 over 46 accounts: four each, three get a fifth; the first 76 slots are 31–60.
    const j = index - 49
    const n = 4 + (j < 3 ? 1 : 0)
    const before = j * 4 + Math.min(j, 3)
    return kinds.map((k, s) => (s < n ? (before + s < PARITY.lateInvoices31to60 ? 'late31' : 'late1') : k))
  }
  // 289 paid invoices over the 177 owing accounts: 112 have two, 65 have one.
  const paid = index - 95 < 112 ? 2 : 1
  return kinds.map((k, s) => (s < paid ? 'paid' : k))
}

/** 2,453 invoices (13 pages at limit 200). Totals: billed, paid so far, late by age and not due, exactly. */
export const PARITY_INVOICES: ParityInvoice[] = (() => {
  const plan: Array<{ s: ParityStudent; period: string; kind: InvoiceKind }> = []
  PARITY_STUDENTS.forEach((s, i) => {
    const periods = i < PARITY.invoices - PARITY.enrolled * BS_PERIODS.length ? [...BS_PERIODS, 'Exam fee'] : BS_PERIODS
    kindsFor(i, periods.length).forEach((kind, j) => plan.push({ s, period: periods[j], kind }))
  })
  const totals: Record<InvoiceKind, number> = { paid: PARITY.collectedYear, late1: PARITY.late1to30, late31: PARITY.late31to60, late60: PARITY.lateOver60, notDue: PARITY.notDue }
  const counts = plan.reduce((a, p) => ({ ...a, [p.kind]: (a[p.kind] ?? 0) + 1 }), {} as Record<InvoiceKind, number>)
  const seen: Partial<Record<InvoiceKind, number>> = {}
  return plan.map(({ s, period, kind }, n) => {
    const base = Math.floor(totals[kind] / counts[kind])
    const amount = base + (seen[kind] === undefined ? totals[kind] - base * counts[kind] : 0)
    seen[kind] = (seen[kind] ?? 0) + 1
    const paid = kind === 'paid'
    const status: ParityInvoice['status'] = paid ? 'paid' : kind === 'notDue' ? 'issued' : 'overdue'
    return {
      id: `inv-${pad(n + 1, 4)}`,
      invoiceNumber: `INV-2083-${pad(n + 1, 4)}`,
      studentAccountId: `acct-${s.id.slice(4)}`,
      studentId: s.id,
      studentName: s.fullName,
      schoolId: PARITY_IDS.schoolId,
      academicYear: PARITY_IDS.academicYearName,
      billingPeriod: `2083 ${period}`,
      grandTotal: amount,
      amountPaid: paid ? amount : 0,
      amountDue: paid ? 0 : amount,
      currency: 'NPR',
      dueDate: DUE[kind],
      issuedDate: '2026-04-14',
      status,
      feeOverrideMode: 'catalog',
      lineItems: [{ id: `line-${n + 1}`, feeStructureId: period === 'Exam fee' ? 'fee-exam' : 'fee-tuition', description: period === 'Exam fee' ? 'Exam Fee' : 'Tuition Fee', amount, quantity: 1, discount: 0, taxRate: 0, taxAmount: 0, total: amount }],
      subtotal: amount,
      taxTotal: 0,
      discountTotal: 0,
      statusHistory: [],
      createdAt: NOW,
      updatedAt: NOW,
    }
  })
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

/** One account per enrolled student; balance and paid are the sums of that student's invoices. */
export const PARITY_ACCOUNTS: ParityAccount[] = PARITY_STUDENTS.map((s) => {
  const mine = PARITY_INVOICES.filter((i) => i.studentId === s.id)
  return {
    id: `acct-${s.id.slice(4)}`,
    studentId: s.id,
    schoolId: PARITY_IDS.schoolId,
    studentName: s.fullName,
    studentFullName: s.fullName,
    gradeLevel: s.gradeLevel,
    balance: mine.reduce((a, i) => a + i.amountDue, 0),
    totalPaid: mine.reduce((a, i) => a + i.amountPaid, 0),
    lastPaymentDate: mine.some((i) => i.amountPaid > 0) ? '2026-11-20' : null,
    createdAt: NOW,
    updatedAt: NOW,
  }
})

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
  gateway: 'cash' | 'bank_transfer' | 'cheque'
  status: 'completed'
  paidAt: string
  paidBy: string
  receiptNumber: string
  metadata: Record<string, unknown>
  refunds: unknown[]
  createdAt: string
  updatedAt: string
}

/**
 * This month's 186 payments, newest first: today's 11 at the counter, then
 * the rest of Mangsir. By method they add up to PARITY_METHODS exactly.
 */
export const PARITY_PAYMENTS: ParityPayment[] = (() => {
  const rows: ParityPayment[] = []
  const paidInvoices = PARITY_INVOICES.filter((i) => i.status === 'paid')
  const push = (gateway: ParityPayment['gateway'], amount: number, paidAt: string, name?: string) => {
    const n = rows.length
    const inv = paidInvoices[(n * 3) % paidInvoices.length]
    const student = name ? PARITY_STUDENTS.find((s) => s.fullName === name) : undefined
    rows.push({
      id: `pay-${pad(n + 1)}`,
      invoiceId: inv.id,
      studentAccountId: inv.studentAccountId,
      studentId: student?.id ?? inv.studentId,
      studentName: name ?? inv.studentName,
      invoiceNumber: inv.invoiceNumber,
      schoolId: PARITY_IDS.schoolId,
      amount,
      currency: 'NPR',
      gateway,
      status: 'completed',
      paidAt,
      paidBy: 'e2e-accountant',
      receiptNumber: `R-2083-${4412 - n}`,
      metadata: {},
      refunds: [],
      createdAt: paidAt,
      updatedAt: paidAt,
    })
  }
  // Today, Nepal time (UTC+5:45).
  for (const [name, , method, time, amount] of PARITY_TODAY_PAYMENTS) {
    const [h, m] = time.split(':').map(Number)
    const utc = new Date(Date.UTC(2026, 11, 6, h, m) - (5 * 60 + 45) * 60_000).toISOString()
    push(method, amount, utc, name)
  }
  // The rest of the month, per method: what is left of each method's amount and count.
  for (const [method, total, count] of PARITY_METHODS) {
    const doneAmount = rows.filter((r) => r.gateway === method).reduce((a, r) => a + r.amount, 0)
    const doneCount = rows.filter((r) => r.gateway === method).length
    const left = count - doneCount
    const base = Math.floor((total - doneAmount) / left)
    for (let k = 0; k < left; k++) {
      const amount = base + (k === 0 ? total - doneAmount - base * left : 0)
      // Nine a day, back from yesterday (5 Dec) to the first of Mangsir (16 Nov).
      const daysBack = Math.floor((rows.length - PARITY.paymentsToday) / 9)
      push(method, amount, new Date(Date.UTC(2026, 11, 5, 4 + (k % 5), 15) - daysBack * 86_400_000).toISOString())
    }
  }
  return rows
})()

/** A list page in the API's `{ items, hasMore, lastEvaluatedKey }` shape; the cursor is the next offset. */
export function parityPage<T>(rows: readonly T[], limit: number, cursor?: string | null): { items: T[]; hasMore: boolean; lastEvaluatedKey?: string } {
  const start = Number(cursor ?? 0) || 0
  const end = start + Math.max(1, limit)
  const hasMore = end < rows.length
  return { items: rows.slice(start, end), hasMore, ...(hasMore ? { lastEvaluatedKey: String(end) } : {}) }
}

/**
 * The dashboard summary's money, read with `academicYear` (S3-08): the server's
 * age buckets, each counting invoices, with "Current" (not due yet) beside the
 * late ones, so not due + late = outstanding = owed. The over-60 invoices fall
 * past 90 days on the fixture's today; 61-90 is sent empty, as the server does.
 */
export const PARITY_AGING: ReadonlyArray<{ label: string; minDays: number; maxDays: number | null; count: number; amount: number }> = [
  { label: 'Current', minDays: 0, maxDays: 0, count: PARITY.invoices - PARITY.paidInvoices - PARITY.lateInvoices1to30 - PARITY.lateInvoices31to60 - PARITY.lateInvoicesOver60, amount: PARITY.notDue },
  { label: '1-30', minDays: 1, maxDays: 30, count: PARITY.lateInvoices1to30, amount: PARITY.late1to30 },
  { label: '31-60', minDays: 31, maxDays: 60, count: PARITY.lateInvoices31to60, amount: PARITY.late31to60 },
  { label: '61-90', minDays: 61, maxDays: 90, count: 0, amount: 0 },
  { label: '90+', minDays: 91, maxDays: null, count: PARITY.lateInvoicesOver60, amount: PARITY.lateOver60 },
]

/** The parity school's year money, as `/dashboard/summary?academicYear=` sends it. */
export function paritySummary() {
  return {
    totalInvoiced: PARITY.billed,
    totalCollected: PARITY.collectedYear,
    outstanding: PARITY.owed,
    overdue: PARITY.late,
    previousBalanceOutstanding: PARITY.previousDues,
    previousBalanceAccounts: PARITY.previousDuesAccounts,
    truncated: false,
    agingReport: PARITY_AGING.map((b) => ({ ...b })),
  }
}
