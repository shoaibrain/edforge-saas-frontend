/**
 * The Finance review school: Scoggins Middle School, Wednesday 1 Poush 2083
 * (16 December 2026), the sample school the approved design review draws.
 *
 * One table (SPEC) and one generator. Every list, summary and statement is
 * derived from the invoice and payment rows, so parts add up to wholes:
 *   owed = not due + late (1-30, 31-60, over 60 days), billed = collected + owed,
 *   and a student is never billed twice for the same fee in the same month.
 * Names, headline figures and anchor rows come from the review; everything
 * else is generated from them. Pure and deterministic: no clock, no random.
 * Dates are written in BS; AD is always derived with bsToGregorian/gregorianToBs.
 */

import { bsToGregorian, gregorianToBs } from '@aibrains/shared-types'
import type {
  BillingAccount,
  BillingAgreement,
  CollectionNote,
  InstalmentPlanView,
  CreditNote,
  DashboardSummary,
  DiscountRule,
  FeeStructure,
  Invoice,
  InvoiceTotalsResponse,
  Payment,
  PaymentGatewayPublicConfig,
  PaymentsSummary,
  Receipt,
  RefundRequest,
  StudentAccountSummary,
  StudentLedgerEntry,
  AccountStatement,
} from '@aibrains/shared-types'
import type { FamilyOpenInvoicesResponse, FamilyResponse, FamilySummaryResponse } from '@edforge/types'

// ---------------------------------------------------------------------------
// Ids, dates, money
// ---------------------------------------------------------------------------

const uuid = (kind: number, n: number) => `${String(kind).padStart(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`
const K = { school: 1, year: 2, student: 3, family: 4, account: 5, invoice: 6, payment: 7, fee: 8, user: 9, note: 10, plan: 11, credit: 12, refund: 13, rule: 14, gateway: 15, line: 16 } as const

export const REVIEW_IDS = {
  tenantId: 'tenant-review',
  schoolId: uuid(K.school, 1),
  academicYearId: uuid(K.year, 1),
  academicYear: '2083',
  schoolName: 'Scoggins Middle School',
  accountant: { id: uuid(K.user, 1), name: 'Kishor KC' },
  principal: { id: uuid(K.user, 2), name: 'Gita Adhikari' },
  admin: { id: uuid(K.user, 3), name: 'Asha Thapa' },
  vp: { id: uuid(K.user, 4), name: 'Ramesh Bhattarai' },
} as const

const DAY = 86_400_000
export const shift = (iso: string, days: number) => new Date(Date.parse(iso) + days * DAY).toISOString().slice(0, 10)
/** AD ISO date of a BS date: never typed by hand. */
export const bsAd = (month: number, day: number, year = 2083) => bsToGregorian(year, month, day)
export const REVIEW_TODAY_BS = { year: 2083, month: 9, day: 1 } as const
export const REVIEW_TODAY = bsAd(9, 1)
const monthOf = (iso: string) => {
  const b = gregorianToBs(iso)
  return b.year * 12 + b.month
}
const BS_MONTHS = ['Baisakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Asoj', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra']
export const bsMonthName = (iso: string) => BS_MONTHS[gregorianToBs(iso).month - 1]
const stamp = (iso: string, h = 10, m = 0) => `${iso}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+05:45`
const pad = (n: number, w = 4) => String(n).padStart(w, '0')
const round50 = (v: number) => Math.round(v / 50) * 50

/** n whole-fifty amounts that sum to `total`, uneven the same way every time. */
export function splitTotal(total: number, n: number, seed = 0): number[] {
  if (n === 0) return []
  const w = Array.from({ length: n }, (_, k) => 6 + ((k * 37 + seed * 11) % 9))
  const sw = w.reduce((a, b) => a + b, 0)
  const out = w.map((x) => Math.floor((total * x) / sw / 50) * 50)
  let rest = total - out.reduce((a, b) => a + b, 0)
  for (let k = 0; rest > 0; k = (k + 1) % n) {
    const step = Math.min(50, rest)
    out[k] += step
    rest -= step
  }
  return out
}

// ---------------------------------------------------------------------------
// The one table
// ---------------------------------------------------------------------------

export interface ReviewScale {
  name: 'small' | 'big'
  students: number
  paid: number
  due: number
  part: number
  late1: number
  late2: number
  late3: number
  lateAccounts: number
  oldAccounts: number
  draft: number
  void: number
  collected: number
  notDue: number
  l1: number
  l2: number
  l3: number
  partPaid: number
  partBalance: number
  todayCash: number
}

const BIG_FACTOR = 8.848
const r100 = (v: number) => Math.round((v * BIG_FACTOR) / 100) * 100

export const REVIEW_SMALL: ReviewScale = {
  name: 'small',
  students: 272,
  paid: 742,
  due: 207,
  part: 41,
  late1: 28,
  late2: 21,
  late3: 47,
  lateAccounts: 38,
  oldAccounts: 17,
  draft: 4,
  void: 30,
  collected: 2_618_300,
  notDue: 502_700,
  l1: 235_500,
  l2: 290_000,
  l3: 196_000,
  partPaid: 61_500,
  partBalance: 49_200,
  todayCash: 61_800,
}

export const REVIEW_BIG: ReviewScale = {
  name: 'big',
  students: 2412,
  paid: 6590,
  due: 1873,
  part: 312,
  late1: 253,
  late2: 181,
  late3: 418,
  lateAccounts: 312,
  oldAccounts: 131,
  draft: 4,
  void: 298,
  collected: r100(2_618_300),
  notDue: r100(502_700),
  l1: r100(235_500),
  l2: r100(290_000),
  l3: r100(196_000),
  partPaid: r100(61_500),
  partBalance: r100(49_200),
  todayCash: 512_000,
}

type Method = 'cash' | 'esewa' | 'khalti' | 'fonepay' | 'bank_transfer'

/** [name, grade, section, roll, guardian, relation] as the review's students table lists them. */
const NAMED: ReadonlyArray<readonly [string, number, 'A' | 'B', number, string, 'mother' | 'father']> = [
  ['Aarav Sharma', 6, 'B', 12, 'Sarita Sharma', 'mother'],
  ['Prakriti Karki', 6, 'B', 13, 'Bimala Karki', 'mother'],
  ['Rohan Thapa', 6, 'A', 4, 'Hari Thapa', 'father'],
  ['Sita Gurung', 7, 'A', 8, 'Mina Gurung', 'mother'],
  ['Bishal Magar', 7, 'A', 21, 'Dil Bahadur Magar', 'father'],
  ['Nisha Tamang', 8, 'B', 3, 'Pasang Tamang', 'father'],
  ['Kiran Rai', 5, 'A', 17, 'Laxmi Rai', 'mother'],
  ['Manisha Shrestha', 9, 'A', 6, 'Rajendra Shrestha', 'father'],
  ['Dipesh Bhandari', 8, 'A', 11, 'Kamala Bhandari', 'mother'],
  ['Sunita Limbu', 7, 'B', 2, 'Bhim Limbu', 'father'],
  ['Aayushma Koirala Bhattarai', 10, 'A', 1, 'Sharmila Koirala Bhattarai', 'mother'],
  ['Pratik Adhikari', 4, 'B', 9, 'Ganesh Adhikari', 'father'],
  ['Srijana Poudel', 6, 'A', 15, 'Durga Poudel', 'mother'],
  ['Anish Maharjan', 3, 'A', 7, 'Ram Krishna Maharjan', 'father'],
  ['Rojina Shahi', 9, 'B', 19, 'Kalpana Shahi', 'mother'],
  ['Sujal Chaudhary', 5, 'B', 10, 'Ram Chaudhary', 'father'],
  ['Aditi Sharma', 2, 'A', 5, 'Sarita Sharma', 'mother'],
]
export const NAMED_COUNT = NAMED.length
/** The review's student by its index in the table above. */
export const NAMED_INDEX = { aarav: 0, prakriti: 1, rohan: 2, sita: 3, bishal: 4, nisha: 5, kiran: 6, manisha: 7, dipesh: 8, sunita: 9, aayushma: 10, pratik: 11, srijana: 12, anish: 13, rojina: 14, sujal: 15, aditi: 16 } as const

const FIRST = ['Asha', 'Bibek', 'Bhawana', 'Chandra', 'Deepa', 'Gita', 'Hari', 'Ishwor', 'Kabita', 'Laxmi', 'Manish', 'Prakash', 'Rina', 'Sagar', 'Suman', 'Usha', 'Nabin', 'Pramila', 'Jeevan', 'Isha', 'Ojaswi', 'Rohit', 'Sarita', 'Binod']
const LAST = ['Karki', 'Thapa', 'Magar', 'Rai', 'Gurung', 'Shrestha', 'Tamang', 'Adhikari', 'Bista', 'Pokharel', 'Subedi', 'Rana', 'Poudel', 'Khadka', 'Lama', 'Shakya', 'Pandey', 'Basnet', 'Neupane']

export interface ReviewStudent {
  studentId: string
  index: number
  firstName: string
  lastName: string
  fullName: string
  studentNumber: string
  currentGradeLevel: string
  sectionName: string
  status: 'active'
  familyId: string
  guardianName: string
  guardianRelation: 'mother' | 'father'
  guardianPhone: string
  accountId: string
}

export interface ReviewFamily extends FamilyResponse {
  studentIds: string[]
}

function buildStudents(n: number): { students: ReviewStudent[]; families: ReviewFamily[] } {
  const students: ReviewStudent[] = []
  const families = new Map<string, ReviewFamily>()
  const taken = new Set(NAMED.map((r) => r[0]))
  const sisters = new Map<string, string>()
  for (let i = 0; i < n; i++) {
    let name: string, grade: number, section: string, guardian: string, relation: 'mother' | 'father'
    if (i < NAMED.length) {
      ;[name, grade, section, , guardian, relation] = NAMED[i]
    } else {
      let a = (i * 7) % FIRST.length
      const b = (i * 11 + Math.floor(i / FIRST.length)) % LAST.length
      name = `${FIRST[a]} ${LAST[b]}`
      for (let t = 0; taken.has(name); t++) name = `${FIRST[a]} ${String.fromCharCode(65 + (t % 26))}. ${LAST[b]}${t >= 26 ? ` ${Math.floor(t / 26) + 1}` : ''}`
      taken.add(name)
      a = (i * 5 + 3) % FIRST.length
      grade = 1 + (i % 10)
      section = Math.floor(i / 10) % 2 === 0 ? 'A' : 'B'
      relation = i % 2 === 0 ? 'mother' : 'father'
      guardian = `${FIRST[a]} ${LAST[b]}`
    }
    const [firstName, ...rest] = name.split(' ')
    const famKey = sisters.get(guardian) ?? `fam-${i}`
    if (!sisters.has(guardian) && i < NAMED.length) sisters.set(guardian, famKey)
    const familyId = uuid(K.family, Number(famKey.slice(4)) + 1)
    const phone = `98${String(41_000_000 + i * 137_911).slice(0, 8)}`
    const student: ReviewStudent = {
      studentId: uuid(K.student, i + 1),
      index: i,
      firstName,
      lastName: rest.join(' '),
      fullName: name,
      studentNumber: pad(i + 1),
      currentGradeLevel: String(grade),
      sectionName: `Grade ${grade} ${section}`,
      status: 'active',
      familyId,
      guardianName: guardian,
      guardianRelation: relation,
      guardianPhone: phone,
      accountId: uuid(K.account, i + 1),
    }
    students.push(student)
    const fam = families.get(familyId)
    if (fam) fam.studentIds.push(student.studentId)
    else
      families.set(familyId, {
        id: familyId,
        schoolId: REVIEW_IDS.schoolId,
        name: `${guardian.split(' ').slice(-1)[0]} family`,
        primaryContact: { name: guardian, phone },
        createdBy: REVIEW_IDS.admin.id,
        createdAt: stamp(bsAd(1, 1), 9),
        updatedAt: stamp(bsAd(1, 1), 9),
        studentIds: [student.studentId],
      })
  }
  return { students, families: [...families.values()] }
}

// ---------------------------------------------------------------------------
// Fees (Term 2, Poush 2083)
// ---------------------------------------------------------------------------

export const TUITION: Readonly<Record<number, number>> = { 1: 2600, 2: 2600, 3: 2800, 4: 3000, 5: 3200, 6: 3500, 7: 3700, 8: 3900, 9: 4300, 10: 4600 }
const TRANSPORT = 800
const LAB = 400
const EXAM = 600
const HOSTEL = 3400
type FeeKey = 'tuition' | 'transport' | 'lab' | 'exam' | 'hostel' | 'balance'
const feeId = (key: FeeKey, grade = 0) => uuid(K.fee, key === 'tuition' ? grade : { transport: 11, lab: 12, exam: 13, hostel: 14, balance: 15 }[key])

function buildFeeStructures(): FeeStructure[] {
  const base = {
    schoolId: REVIEW_IDS.schoolId,
    academicYear: REVIEW_IDS.academicYear,
    academicYearId: REVIEW_IDS.academicYearId,
    currency: 'NPR' as const,
    taxRate: 0,
    taxType: 'none' as const,
    isActive: true,
    effectiveFrom: bsAd(1, 1),
    version: 1,
    autoApplyOnEnrollment: false,
    isOverride: false,
    enrollmentTypes: ['returning' as const],
    createdAt: stamp(bsAd(1, 1)),
    updatedAt: stamp(bsAd(1, 1)),
  }
  const grades = Object.keys(TUITION).map(Number)
  return [
    ...grades.map((g): FeeStructure => ({ ...base, id: feeId('tuition', g), name: `Tuition, Grade ${g}`, feeType: 'tuition', amount: TUITION[g], frequency: 'monthly', gradeLevels: [String(g)], assignmentMode: 'grade' })),
    { ...base, id: feeId('transport'), name: 'Transport, by route', description: 'Route 1 and 3 NPR 800, Route 2 NPR 1,000, Route 4 NPR 1,200', feeType: 'transport', amount: TRANSPORT, frequency: 'monthly', gradeLevels: grades.map(String), assignmentMode: 'opt_in' },
    { ...base, id: feeId('lab'), name: 'Computer lab', feeType: 'lab', amount: LAB, frequency: 'monthly', gradeLevels: grades.map(String), assignmentMode: 'grade' },
    { ...base, id: feeId('exam'), name: 'Term 2 exam fee', feeType: 'exam', amount: EXAM, frequency: 'quarterly', gradeLevels: grades.map(String), assignmentMode: 'grade' },
    { ...base, id: feeId('hostel'), name: 'Hostel', feeType: 'hostel', amount: HOSTEL, frequency: 'monthly', gradeLevels: grades.map(String), assignmentMode: 'opt_in' },
    { ...base, id: feeId('balance'), name: 'Balance brought forward', feeType: 'miscellaneous', amount: 0, frequency: 'one_time', gradeLevels: grades.map(String), assignmentMode: 'opt_in' },
  ]
}

function buildDiscountRules(): DiscountRule[] {
  const base = { schoolId: REVIEW_IDS.schoolId, academicYearId: REVIEW_IDS.academicYearId, applicableFeeTypes: ['tuition' as const], isActive: true, createdAt: stamp(bsAd(1, 1)), updatedAt: stamp(bsAd(1, 1)) }
  return [
    { ...base, id: uuid(K.rule, 1), name: 'Siblings', description: '10% off tuition for the second child and after', type: 'percentage', value: 10, condition: { type: 'sibling', minSiblings: 2 }, priority: 1 },
    { ...base, id: uuid(K.rule, 2), name: 'Staff children', description: '50% off tuition', type: 'percentage', value: 50, condition: { type: 'staff_child', studentIds: [uuid(K.student, NAMED_COUNT + 2)] }, priority: 2 },
  ] as DiscountRule[]
}

function buildGateways(): PaymentGatewayPublicConfig[] {
  const row = (gateway: PaymentGatewayPublicConfig['gateway'], displayName: string, isEnabled: boolean, displayOrder: number): PaymentGatewayPublicConfig => ({
    id: uuid(K.gateway, displayOrder),
    schoolId: REVIEW_IDS.schoolId,
    gateway,
    isEnabled,
    isTestMode: false,
    displayName,
    displayOrder,
  })
  return [row('cash', 'Cash', true, 1), row('esewa', 'eSewa', true, 2), row('khalti', 'Khalti', false, 3), row('fonepay', 'Fonepay QR', true, 4), row('bank_transfer', 'Bank transfer', true, 5), row('cheque', 'Cheque', true, 6)]
}

// ---------------------------------------------------------------------------
// Invoices and payments
// ---------------------------------------------------------------------------

interface InvoiceSeed {
  student: number
  total: number
  group: 'paid' | 'due' | 'part' | 'late1' | 'late2' | 'late3' | 'draft' | 'void'
  issued: string
  due: string
  paid?: number
  paidOn?: string
  method?: Method
  number?: string
  receipt?: string
  at?: [number, number]
  lines?: ReadonlyArray<{ description: string; key: FeeKey; amount: number; discount?: number }>
  by?: { id: string; name: string }
  jointPaid?: number
}

/** Fee lines for an invoice total: the grade's tuition first, then what is left in the usual fees. */
function composeLines(total: number, grade: number, period: string): NonNullable<InvoiceSeed['lines']> {
  const lines: Array<{ description: string; key: FeeKey; amount: number }> = []
  let left = total
  const take = (key: FeeKey, description: string, amount: number) => {
    const a = Math.min(left, amount)
    if (a <= 0) return
    lines.push({ description: `${period} ${description}`, key, amount: a })
    left -= a
  }
  take('tuition', 'tuition', TUITION[grade] ?? 3000)
  take('transport', 'transport', TRANSPORT)
  take('lab', 'computer lab', LAB)
  take('exam', 'exam fee', EXAM)
  take('hostel', 'hostel', HOSTEL)
  if (left > 0) lines.push({ description: `${period} balance brought forward`, key: 'balance', amount: left })
  return lines
}

export interface ReviewWorld {
  scale: ReviewScale
  aaravPaid: boolean
  today: string
  students: ReviewStudent[]
  families: ReviewFamily[]
  feeStructures: FeeStructure[]
  discountRules: DiscountRule[]
  gateways: PaymentGatewayPublicConfig[]
  invoices: Invoice[]
  payments: Payment[]
  accounts: BillingAccount[]
  notes: CollectionNote[]
  creditNotes: ReviewCreditNote[]
  refunds: RefundRequest[]
  agreements: BillingAgreement[]
  plans: ReviewPlan[]
  previousDues: Record<string, number>
}

export interface ReviewOptions {
  scale?: ReviewScale
  /** Aarav Sharma has paid his three open bills at the counter (receipt R-1189, 9:41 AM). */
  aaravPaid?: boolean
}

const TODAY_PAYMENTS: ReadonlyArray<{ student: number; amount: number; method: Method; at: [number, number]; no: number }> = [
  { student: NAMED_INDEX.bishal, amount: 2000, method: 'cash', at: [9, 40], no: 1188 },
  { student: NAMED_INDEX.nisha, amount: 12_600, method: 'bank_transfer', at: [9, 38], no: 1187 },
  { student: NAMED_INDEX.kiran, amount: 3800, method: 'fonepay', at: [9, 31], no: 1186 },
  { student: NAMED_INDEX.sita, amount: 9100, method: 'esewa', at: [9, 26], no: 1185 },
  { student: NAMED_INDEX.sujal, amount: 4500, method: 'cash', at: [9, 12], no: 1184 },
  { student: NAMED_INDEX.anish, amount: 3200, method: 'cash', at: [8, 58], no: 1183 },
  { student: NAMED_INDEX.pratik, amount: 7400, method: 'khalti', at: [8, 47], no: 1182 },
]

export function buildReview(opts: ReviewOptions = {}): ReviewWorld {
  const scale = opts.scale ?? REVIEW_SMALL
  const aaravPaid = opts.aaravPaid ?? false
  const { students, families } = buildStudents(scale.students)
  const today = REVIEW_TODAY
  const grade = (s: number) => Number(students[s].currentGradeLevel)
  const used = new Set<string>()
  const cursor = new Map<number, number>()
  const seeds: InvoiceSeed[] = []
  const reserved = new Set<string>(['0412', '0534', '0533', '0540'])
  let seq = 0
  const nextNumber = () => {
    do seq++
    while (reserved.has(pad(seq)))
    return `INV-2083-${pad(seq)}`
  }
  const key = (s: number, issued: string) => `${s}|${monthOf(issued)}`
  const pool = (i: number) => NAMED_COUNT + ((i * 53) % (scale.students - NAMED_COUNT))
  let poolAt = 0
  const nextPoolStudent = (issued: string) => {
    for (let guard = 0; guard < scale.students; guard++) {
      const s = pool(poolAt++)
      if (!used.has(key(s, issued))) return s
    }
    throw new Error('no free student')
  }
  const free = (s: number, issued: string) => !used.has(key(s, issued))
  const add = (seed: InvoiceSeed) => {
    used.add(key(seed.student, seed.issued))
    seeds.push(seed)
  }
  const lateDates = (days: number) => ({ due: shift(today, -days), issued: shift(today, -days - 15) })
  const nextOf = (issued: string, start = 0) => {
    const m = monthOf(issued)
    let s = cursor.get(m) ?? start
    for (let g = 0; g < scale.students; g++, s++) if (free(s % scale.students, issued)) break
    cursor.set(m, s + 1)
    return s % scale.students
  }

  // -- Poush (due and part paid), anchors first ----------------------------
  const poushIssued = today
  const poushDue = shift(today, 15)
  const dueAnchors: Array<[number, number, InvoiceSeed['lines']?, string?]> = [
    [NAMED_INDEX.aarav, 4300, [{ description: 'Poush tuition', key: 'tuition', amount: TUITION[6] }, { description: 'Poush transport, Route 3', key: 'transport', amount: TRANSPORT }], 'INV-2083-0533'],
    [NAMED_INDEX.aayushma, 4300, [{ description: 'Poush tuition', key: 'tuition', amount: 3500 }, { description: 'Poush transport, Route 3', key: 'transport', amount: TRANSPORT }]],
    [NAMED_INDEX.aditi, 2340, [{ description: 'Poush tuition', key: 'tuition', amount: TUITION[2], discount: 260 }], 'INV-2083-0540'],
  ]
  const dueSeeds: InvoiceSeed[] = []
  for (const [student, total, lines, number] of dueAnchors) {
    const s: InvoiceSeed = { student, total, group: 'due', issued: poushIssued, due: poushDue, lines, number }
    used.add(key(student, poushIssued))
    dueSeeds.push(s)
  }
  seeds.push(...dueSeeds)
  const hostel: InvoiceSeed = { student: NAMED_INDEX.aayushma, total: 9500, group: 'due', issued: poushIssued, due: poushDue, number: 'INV-2083-0534', lines: [{ description: 'Hostel, Mangsir and Poush', key: 'hostel', amount: 9500 }] }
  seeds.push(hostel)
  const dueTotal = scale.notDue - scale.partBalance
  const fillDue = scale.due - dueAnchors.length - 1
  const dueAmounts = splitTotal(dueTotal - 4300 - 4300 - 2340 - 9500, fillDue, 1)
  for (const total of dueAmounts) add({ student: nextPoolStudent(poushIssued), total, group: 'due', issued: poushIssued, due: poushDue })
  const partIssued = shift(today, -24)
  const partBalances = splitTotal(scale.partBalance, scale.part, 2)
  const partPaids = splitTotal(scale.partPaid, scale.part, 3)
  partBalances.forEach((bal, k) => {
    const s = nextPoolStudent(partIssued)
    add({ student: s, total: bal + partPaids[k], group: 'part', issued: partIssued, due: poushDue, paid: partPaids[k], paidOn: shift(partIssued, 2 + (k % 14)), method: (['cash', 'esewa', 'bank_transfer'] as const)[k % 3] })
  })

  // -- Late: over 60 days -------------------------------------------------
  const old60: Array<[number, number, number, number]> = [
    [NAMED_INDEX.pratik, 91, 18_400, 6_200],
    [NAMED_INDEX.rohan, 78, 14_200, 4_000],
    [NAMED_INDEX.manisha, 75, 12_600, 3_800],
    [NAMED_INDEX.anish, 68, 9_800, 3_000],
    [NAMED_INDEX.sunita, 64, 9_100, 2_000],
    [NAMED_INDEX.nisha, 62, 8_600, 1_000],
    [NAMED_INDEX.bishal, 61, 6_200, 2_000],
  ]
  const old60Sum = old60.reduce((a, r) => a + r[2] + r[3], 0)
  const otherOld = scale.oldAccounts - old60.length
  const otherOldInvoices = scale.late3 - old60.length * 2
  const oldAmounts = splitTotal(scale.l3 - old60Sum, otherOldInvoices, 4)
  for (const [student, days, first, second] of old60) {
    add({ student, total: first, group: 'late3', ...lateDates(days) })
    add({ student, total: second, group: 'late3', ...lateDates(days + 33) })
  }
  {
    let at = 0
    for (let a = 0; a < otherOld; a++) {
      const count = Math.floor(otherOldInvoices / otherOld) + (a < otherOldInvoices % otherOld ? 1 : 0)
      const probe = lateDates(61 + ((a * 7) % 40))
      const student = nextPoolStudent(probe.issued)
      for (let k = 0; k < count; k++) {
        const dates = lateDates(61 + ((a * 7) % 40) + 33 * k)
        add({ student, total: oldAmounts[at++], group: 'late3', ...dates })
      }
    }
  }

  // -- Late: 31 to 60 days. The callers' accounts, Aarav's and Aayushma's Kartik bills, then the rest --
  const kartik = { issued: bsAd(7, 1), due: shift(today, -45) }
  const mid: Array<[number, number, number]> = [
    [NAMED_INDEX.sita, 38, 6300],
    [NAMED_INDEX.srijana, 36, 4100],
    [NAMED_INDEX.kiran, 34, 3200],
    [NAMED_INDEX.dipesh, 33, 7200],
    [NAMED_INDEX.prakriti, 32, 2600],
    [NAMED_INDEX.rojina, 31, 5900],
  ]
  for (const student of [NAMED_INDEX.aayushma, NAMED_INDEX.aarav]) {
    const lines = [
      { description: 'Kartik tuition', key: 'tuition' as const, amount: 3500 },
      { description: 'Kartik transport, Route 3', key: 'transport' as const, amount: TRANSPORT },
      { description: 'Kartik exam fee', key: 'exam' as const, amount: EXAM },
      { description: 'Kartik balance brought forward', key: 'balance' as const, amount: 600 },
    ]
    add({ student, total: 5500, group: 'late2', ...kartik, paid: 3500, paidOn: bsAd(7, 5), method: 'cash', number: student === NAMED_INDEX.aarav ? 'INV-2083-0412' : undefined, receipt: student === NAMED_INDEX.aarav ? 'R-0864' : undefined, lines })
  }
  for (const [student, days, total] of mid) add({ student, total, group: 'late2', ...lateDates(days) })
  const midFill = scale.late2 - mid.length - 2
  const midFillAmounts = splitTotal(scale.l2 - mid.reduce((a, r) => a + r[2], 0) - 4000, midFill, 5)
  midFillAmounts.forEach((total, k) => {
    const dates = lateDates(31 + ((k * 7) % 30))
    add({ student: nextPoolStudent(dates.issued), total, group: 'late2', ...dates })
  })

  // -- Late: 1 to 30 days ---------------------------------------------------
  splitTotal(scale.l1, scale.late1, 6).forEach((total, k) => {
    const dates = lateDates(1 + ((k * 11) % 30))
    add({ student: nextPoolStudent(dates.issued), total, group: 'late1', ...dates })
  })

  // -- Plans that need kept parts: add them to the account's oldest bill ----
  const runningPlans = [NAMED_INDEX.dipesh, NAMED_INDEX.manisha, NAMED_INDEX.rojina]
  for (const s of runningPlans) {
    const mine = seeds.filter((x) => x.student === s && (x.group === 'late2' || x.group === 'late3')).sort((a, b) => a.due.localeCompare(b.due))
    const owed = seeds.filter((x) => x.student === s).reduce((a, x) => a + x.total - (x.paid ?? 0), 0)
    const part = round50(owed / 3)
    const oldest = mine[0]
    oldest.total += part * 2
    oldest.paid = (oldest.paid ?? 0) + part * 2
    oldest.paidOn = shift(today, -20)
    oldest.method = oldest.method ?? 'cash'
  }

  // -- Paid in Mangsir and earlier; the receipts taken today ----------------
  const paidAnchors: InvoiceSeed[] = []
  const mangsir = { issued: bsAd(8, 1), due: bsAd(8, 16) }
  const todayRows = [...TODAY_PAYMENTS]
  for (const t of todayRows) {
    paidAnchors.push({ student: t.student, total: t.amount, group: 'paid', ...mangsir, paid: t.amount, paidOn: today, method: t.method, at: t.at, receipt: `R-${t.no}` })
  }
  const fillerToday: Array<{ amount: number; method: Method; at: [number, number]; no: number }> = [
    { amount: 6300, method: 'esewa', at: [8, 30], no: 1175 },
    ...splitTotal(52_100, 5, 7).map((amount, k) => ({ amount, method: 'cash' as const, at: [8, 40 - k * 3] as [number, number], no: 1176 + k })),
    { amount: 27_400, method: 'bank_transfer' as const, at: [9, 5], no: 1181 },
  ]
  for (const t of fillerToday) {
    const s = nextPoolStudent(mangsir.issued)
    paidAnchors.push({ student: s, total: t.amount, group: 'paid', ...mangsir, paid: t.amount, paidOn: today, method: t.method, at: t.at, receipt: `R-${t.no}` })
  }
  const otherStaff = [
    { amount: 7300, method: 'cash' as const, at: [9, 20] as [number, number], no: 1192 },
    { amount: 5500, method: 'esewa' as const, at: [9, 35] as [number, number], no: 1193 },
  ]
  for (const t of otherStaff) {
    const s = nextPoolStudent(mangsir.issued)
    paidAnchors.push({ student: s, total: t.amount, group: 'paid', ...mangsir, paid: t.amount, paidOn: today, method: t.method, at: t.at, receipt: `R-${t.no}`, by: REVIEW_IDS.admin })
  }
  for (const [student, amount, day, method, receipt] of [
    [NAMED_INDEX.aarav, 4300, 22, 'khalti', 'R-1104'],
    [NAMED_INDEX.aayushma, 4300, 22, 'khalti', 'R-1105'],
    [NAMED_INDEX.aditi, 2340, 20, 'esewa', 'R-1098'],
  ] as const) {
    paidAnchors.push({ student, total: amount, group: 'paid', ...mangsir, paid: amount, paidOn: bsAd(8, day), method, receipt })
  }
  for (const a of paidAnchors) used.add(key(a.student, a.issued))
  seeds.push(...paidAnchors)
  const paidSoFar = seeds.reduce((a, s) => a + (s.paid ?? 0), 0)
  const paidFillCount = scale.paid - paidAnchors.length
  const paidFillAmounts = splitTotal(scale.collected - paidSoFar, paidFillCount, 8)
  const monthsBack = [4, 5, 6, 7, 8]
  paidFillAmounts.forEach((total, k) => {
    const m = monthsBack[k % monthsBack.length]
    const issued = bsAd(m, 1)
    const s = nextOf(issued, (k * 13) % scale.students)
    used.add(key(s, issued))
    seeds.push({ student: s, total, group: 'paid', issued, due: bsAd(m, 16), paid: total, paidOn: shift(issued, 3 + (k % 11)), method: (['cash', 'cash', 'esewa', 'bank_transfer', 'fonepay', 'khalti'] as const)[k % 6] })
  })

  // -- Drafts for Magh, cancelled bills ----------------------------------
  for (let k = 0; k < scale.draft; k++) add({ student: nextPoolStudent(bsAd(10, 1)), total: 3500, group: 'draft', issued: bsAd(10, 1), due: bsAd(10, 16) })
  const reversedMonths = [4, 5, 6, 7, 8]
  for (let k = 0; k < scale.void; k++) {
    const issued = bsAd(reversedMonths[k % 5], 1)
    add({ student: nextPoolStudent(issued), total: 3500, group: 'void', issued, due: bsAd(reversedMonths[k % 5], 16) })
  }

  // -- Aarav pays his three open bills in one go ---------------------------
  if (aaravPaid) {
    for (const x of seeds.filter((x) => x.student === NAMED_INDEX.aarav && !['paid', 'void', 'draft'].includes(x.group))) {
      x.jointPaid = x.total - (x.paid ?? 0)
      x.group = 'paid'
    }
  }

  // -- Materialise ------------------------------------------------------
  const invoices: Invoice[] = []
  const payments: Payment[] = []
  const numberOf = new Map<InvoiceSeed, string>()
  for (const s of [...seeds].sort((a, b) => a.issued.localeCompare(b.issued) || a.student - b.student)) {
    numberOf.set(s, s.number ?? nextNumber())
  }
  let lineSeq = 0
  const olderReceipts: InvoiceSeed[] = []
  for (const s of seeds) {
    const st = students[s.student]
    const period = bsMonthName(s.issued)
    const lines = s.lines ?? composeLines(s.total, grade(s.student), period)
    const subtotal = lines.reduce((a, l) => a + l.amount, 0)
    const discount = lines.reduce((a, l) => a + (l.discount ?? 0), 0)
    const grand = subtotal - discount
    const paid = s.group === 'void' || s.group === 'draft' ? 0 : (s.paid ?? 0) + (s.jointPaid ?? 0)
    const open = s.group === 'draft' || s.group === 'void' ? 0 : grand - paid
    const overdue = open > 0 && s.due < today
    const status: Invoice['status'] = s.group === 'draft' ? 'draft' : s.group === 'void' ? 'cancelled' : open === 0 ? 'paid' : overdue ? 'overdue' : paid > 0 ? 'partially_paid' : 'issued'
    const id = uuid(K.invoice, invoices.length + 1)
    const invoiceNumber = numberOf.get(s)!
    invoices.push({
      id,
      invoiceNumber,
      studentAccountId: st.accountId,
      studentId: st.studentId,
      studentName: st.fullName,
      schoolId: REVIEW_IDS.schoolId,
      schoolName: REVIEW_IDS.schoolName,
      academicYear: REVIEW_IDS.academicYear,
      billingPeriod: `${period} 2083`,
      lineItems: lines.map((l) => ({
        id: uuid(K.line, ++lineSeq),
        feeStructureId: feeId(l.key, grade(s.student)),
        description: l.description,
        amount: l.amount,
        quantity: 1,
        discount: l.discount ?? 0,
        ...(l.discount ? { discountReason: 'Sibling discount, 10%' } : {}),
        taxRate: 0,
        taxAmount: 0,
        total: l.amount - (l.discount ?? 0),
        feeType: l.key === 'balance' ? 'miscellaneous' : l.key,
      })),
      subtotal,
      taxTotal: 0,
      discountTotal: discount,
      grandTotal: grand,
      amountPaid: paid,
      amountDue: open,
      currency: 'NPR',
      dueDate: s.due,
      issuedDate: s.issued,
      status,
      isOverdue: overdue,
      gradeLevel: st.currentGradeLevel,
      createdAt: stamp(s.issued, 10),
      updatedAt: stamp(s.paidOn ?? s.issued, 10),
    })
    if (paid > 0 && s.paidOn) {
      if (s.paid && (s.paidOn === today || s.receipt)) payments.push(paymentOf(payments.length, s, invoices[invoices.length - 1], students))
      else olderReceipts.push(s)
    }
  }
  // Receipt numbers for the rest run in date order up to the day before today's R-1175.
  const olderSeeds = olderReceipts.sort((a, b) => a.paidOn!.localeCompare(b.paidOn!) || a.student - b.student)
  const reservedReceipts = new Set([...seeds.map((x) => x.receipt), 'R-1167', 'R-1158', 'R-1149'])
  const numbers: string[] = []
  for (let n = 1174; numbers.length < olderSeeds.length; n--) if (!reservedReceipts.has(`R-${pad(n)}`)) numbers.unshift(`R-${pad(n)}`)
  for (const s of olderSeeds) {
    s.receipt = numbers[olderSeeds.indexOf(s)]
    const invoice = invoices[seeds.indexOf(s)]
    payments.push(paymentOf(payments.length, s, invoice, students))
  }
  payments.sort((a, b) => b.paidAt!.localeCompare(a.paidAt!) || b.receiptNumber!.localeCompare(a.receiptNumber!))
  const world: ReviewWorld = {
    scale,
    aaravPaid,
    today,
    students,
    families,
    feeStructures: buildFeeStructures(),
    discountRules: buildDiscountRules(),
    gateways: buildGateways(),
    invoices,
    payments,
    accounts: [],
    notes: [],
    creditNotes: [],
    refunds: [],
    agreements: [],
    plans: [],
    previousDues: {},
  }
  return finishWorld(world, seeds)
}

function paymentOf(n: number, s: InvoiceSeed, invoice: Invoice, students: ReviewStudent[]): Payment {
  const st = students[s.student]
  const at = s.at ?? [10 + (n % 6), (n * 7) % 60]
  const by = s.by ?? REVIEW_IDS.accountant
  return {
    id: uuid(K.payment, n + 1),
    invoiceId: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    studentAccountId: st.accountId,
    studentId: st.studentId,
    studentName: st.fullName,
    familyId: st.familyId,
    schoolId: REVIEW_IDS.schoolId,
    amount: s.paid ?? 0,
    currency: 'NPR',
    gateway: s.method ?? 'cash',
    status: 'completed',
    paidAt: stamp(s.paidOn!, at[0], at[1]),
    paidBy: by.id,
    createdByName: by.name,
    payerName: st.guardianName,
    receiptNumber: s.receipt ?? '',
    metadata: {},
    refunds: [],
    gradeLevel: st.currentGradeLevel,
    createdAt: stamp(s.paidOn!, at[0], at[1]),
    updatedAt: stamp(s.paidOn!, at[0], at[1]),
  }
}


// ---------------------------------------------------------------------------
// Plans, notes, accounts, reversals
// ---------------------------------------------------------------------------

/**
 * The contract's plan has no proposed/approved dates (backend gap C). A plan that waits for the
 * principal carries them as extra fields, which the zod schema strips.
 */
/** Like a plan, a credit note that waits for approval carries proposedDate and no approvedDate (backend gap C). */
export type ReviewCreditNote = CreditNote & { proposedDate?: string; approvedDate?: string }
export const isApprovedNote = (c: ReviewCreditNote) => !c.proposedDate || !!c.approvedDate

export type ReviewPlan = InstalmentPlanView & { proposedDate?: string; approvedDate?: string; proposedBy?: string }

const PREVIOUS_DUES: ReadonlyArray<readonly [number, number]> = [[NAMED_INDEX.sunita, 4500], [NAMED_INDEX.prakriti, 3000], [NAMED_INDEX.srijana, 1900]]
const openOf = (i: Invoice) => (i.status === 'draft' || i.status === 'cancelled' ? 0 : i.amountDue)
export const isLive = (i: Invoice) => i.status !== 'draft' && i.status !== 'cancelled'
export const daysLate = (i: Invoice, today = REVIEW_TODAY) => (openOf(i) > 0 && i.dueDate < today ? Math.round((Date.parse(today) - Date.parse(i.dueDate)) / DAY) : 0)

function finishWorld(world: ReviewWorld, seeds: InvoiceSeed[]): ReviewWorld {
  const { students, invoices, payments, today } = world
  const by = (n: number) => students[n]
  const sid = (n: number) => by(n).studentId

  if (world.aaravPaid) {
    const mine = seeds.map((x, k) => ({ x, inv: invoices[k] })).filter((r) => r.x.jointPaid)
    const amount = mine.reduce((a, r) => a + (r.x.jointPaid ?? 0), 0)
    const st = by(NAMED_INDEX.aarav)
    payments.push({
      id: uuid(K.payment, 9000),
      studentId: st.studentId,
      studentName: st.fullName,
      familyId: st.familyId,
      schoolId: REVIEW_IDS.schoolId,
      amount,
      currency: 'NPR',
      gateway: 'esewa',
      gatewayTransactionId: '0F4K9QZ',
      status: 'completed',
      paidAt: stamp(today, 9, 41),
      paidBy: REVIEW_IDS.accountant.id,
      createdByName: REVIEW_IDS.accountant.name,
      payerName: st.guardianName,
      receiptNumber: 'R-1189',
      metadata: {},
      refunds: [],
      gradeLevel: st.currentGradeLevel,
      applications: mine.map((r) => ({ targetType: 'invoice' as const, invoiceId: r.inv.id, amount: r.x.jointPaid ?? 0 })),
      targets: mine.map((r) => ({ kind: 'invoice' as const, invoiceId: r.inv.id, invoiceNumber: r.inv.invoiceNumber, studentId: st.studentId, studentName: st.fullName, amount: r.x.jointPaid ?? 0 })),
      createdAt: stamp(today, 9, 41),
      updatedAt: stamp(today, 9, 41),
    })
  }

  // Three earlier reversals, each on a cancelled bill: two refunds and one void.
  const cancelled = invoices.filter((i) => i.status === 'cancelled')
  const reversals: Array<[number, Method, 'refunded' | 'cancelled', string, number, number]> = [
    [2000, 'esewa', 'refunded', 'Paid twice for Poush', 14, 1167],
    [3500, 'cash', 'cancelled', 'Wrong student chosen', 20, 1158],
    [12_000, 'bank_transfer', 'refunded', 'Left the school in Mangsir', 26, 1149],
  ].map((r) => r as [number, Method, 'refunded' | 'cancelled', string, number, number]).map(([a, m, st, why, ago, no]) => [a, m, st, why, ago, no])
  reversals.forEach(([amount, method, status, why, ago, no], k) => {
    const inv = cancelled[k]
    const st = students.find((x) => x.studentId === inv.studentId)!
    const paidOn = shift(today, -ago)
    const id = uuid(K.payment, 9100 + k)
    const refund = { id: uuid(K.refund, k + 1), paymentId: id, amount, reason: why, status: 'completed' as const, refundedAt: stamp(paidOn, 15), createdAt: stamp(paidOn, 15) }
    payments.push({
      id, invoiceId: inv.id, invoiceNumber: inv.invoiceNumber, studentAccountId: st.accountId, studentId: st.studentId, studentName: st.fullName, familyId: st.familyId,
      schoolId: REVIEW_IDS.schoolId, amount, currency: 'NPR', gateway: method, status, paidAt: stamp(paidOn, 11), paidBy: REVIEW_IDS.accountant.id, createdByName: REVIEW_IDS.accountant.name,
      payerName: st.guardianName, receiptNumber: `R-${no}`, metadata: status === 'cancelled' ? { voidReason: why } : {}, refunds: status === 'refunded' ? [refund] : [], gradeLevel: st.currentGradeLevel,
      createdAt: stamp(paidOn, 11), updatedAt: stamp(paidOn, 15),
    })
    if (status === 'refunded')
      world.refunds.push({ id: refund.id, paymentId: id, invoiceId: inv.id, studentId: st.studentId, schoolId: REVIEW_IDS.schoolId, amount, currency: 'NPR', reason: why, requestedBy: REVIEW_IDS.accountant.id, requestedAt: stamp(paidOn, 14), status: 'completed', approvedBy: REVIEW_IDS.principal.id, approvedAt: stamp(paidOn, 14, 30), processedAt: stamp(paidOn, 15), createdAt: stamp(paidOn, 14), updatedAt: stamp(paidOn, 15) })
  })
  payments.sort((a, b) => b.paidAt!.localeCompare(a.paidAt!) || b.receiptNumber!.localeCompare(a.receiptNumber!))

  // Plans: three running (two parts kept, three to come), two waiting for the principal.
  const balanceOf = (n: number) => invoices.filter((i) => i.studentId === sid(n)).reduce((a, i) => a + openOf(i), 0)
  const planBase = { schoolId: REVIEW_IDS.schoolId, createdBy: REVIEW_IDS.accountant.id }
  ;[NAMED_INDEX.dipesh, NAMED_INDEX.manisha, NAMED_INDEX.rojina].forEach((n, k) => {
    const owed = balanceOf(n)
    const part = round50(owed / 3)
    const left = splitTotal(owed, 3, k)
    const next = n === NAMED_INDEX.rojina ? [today, bsAd(10, 1), bsAd(11, 1)] : [bsAd(10, 1), bsAd(11, 1), bsAd(12, 1)]
    world.plans.push({
      ...planBase, id: uuid(K.plan, k + 1), studentId: sid(n), state: 'active', balanceAtPlan: owed + part * 2, totalPaidAtPlan: 0, remaining: owed,
      instalments: [
        { seq: 1, dueDate: shift(today, -50), amount: part, state: 'kept' },
        { seq: 2, dueDate: shift(today, -20), amount: part, state: 'kept' },
        ...left.map((amount, j) => ({ seq: 3 + j, dueDate: next[j], amount, state: next[j] <= today ? ('due' as const) : ('upcoming' as const), owed: amount })),
      ],
      createdAt: stamp(shift(today, -60)),
    })
  })
  ;[NAMED_INDEX.pratik, NAMED_INDEX.sunita].forEach((n, k) => {
    const owed = balanceOf(n)
    world.plans.push({
      ...planBase, id: uuid(K.plan, 10 + k), studentId: sid(n), state: 'active', balanceAtPlan: owed, totalPaidAtPlan: 0, remaining: owed, createdAt: stamp(today, 10, 12),
      proposedDate: today, proposedBy: REVIEW_IDS.accountant.name,
      instalments: splitTotal(owed, 4, k).map((amount, j) => ({ seq: j + 1, dueDate: bsAd(9 + j, 5), amount, state: 'upcoming' as const, owed: amount })),
    })
  })

  // Collection notes: one notice for each family more than 30 days late, nine promises, a few calls.
  const lateStudents = students.filter((st) => invoices.some((i) => i.studentId === st.studentId && daysLate(i) > 30))
  const promises = new Map<string, { amount: number; date: string }>([
    [sid(NAMED_INDEX.aayushma), { amount: 4300, date: bsAd(9, 20) }],
    [sid(NAMED_INDEX.manisha), { amount: 3800, date: bsAd(9, 20) }],
    [sid(NAMED_INDEX.prakriti), { amount: 1300, date: bsAd(9, 18) }],
    [sid(NAMED_INDEX.bishal), { amount: 4100, date: today }],
    [sid(NAMED_INDEX.anish), { amount: 2600, date: today }],
  ])
  lateStudents.filter((st) => !promises.has(st.studentId)).slice(0, 4).forEach((st, k) => promises.set(st.studentId, { amount: 1000 + k * 500, date: shift(today, 3 + k) }))
  const noteBase = { schoolId: REVIEW_IDS.schoolId, createdBy: REVIEW_IDS.accountant.id }
  lateStudents.forEach((st, k) => {
    world.notes.push({ ...noteBase, id: uuid(K.note, 1 + k * 3), kind: 'notice', studentId: st.studentId, channel: k % 4 === 0 ? 'phone' : 'in_app', text: k % 4 === 0 ? 'Called the guardian' : 'Reminder in Nepali', createdAt: stamp(shift(today, -(2 + (k % 14))), 11) })
  })
  let pk = 0
  for (const [studentId, p] of promises) {
    world.notes.push({ ...noteBase, id: uuid(K.note, 2 + pk * 3), kind: 'promise', studentId, channel: 'phone', amount: p.amount, promisedDate: p.date, promiseId: uuid(K.note, 2 + pk * 3), promiseState: 'pending', text: 'Promised on the phone', createdAt: stamp(shift(today, -3), 12) })
    pk++
  }

  world.previousDues = Object.fromEntries(PREVIOUS_DUES.map(([n, v]) => [sid(n), v]))
  world.accounts = deriveAccounts(world)
  return world
}


/** Accounts from the bills, receipts, notes, plans and credit notes: balance = owed + previous dues - credit. */
export function deriveAccounts(world: ReviewWorld): BillingAccount[] {
  const { students, invoices, payments, today } = world
  const prev = new Map(Object.entries(world.previousDues))
  return students.map((st): BillingAccount => {
    const mine = invoices.filter((i) => i.studentId === st.studentId)
    const owed = mine.reduce((a, i) => a + openOf(i), 0)
    const credit = world.creditNotes.filter((c) => c.studentId === st.studentId && isApprovedNote(c) && (c.status === 'active' || c.status === 'applied')).reduce((a, c) => a + c.amount, 0)
    const overdue = mine.filter((i) => daysLate(i, today) > 0)
    const late = Math.max(0, ...mine.map((i) => daysLate(i, today)))
    const paid = payments.filter((p) => p.studentId === st.studentId && p.status === 'completed')
    const last = paid.map((p) => p.paidAt!.slice(0, 10)).sort().pop()
    const open = mine.filter((i) => openOf(i) > 0)
    const promise = world.notes.find((n) => n.kind === 'promise' && n.studentId === st.studentId)
    const lastNotice = world.notes.filter((n) => n.kind === 'notice' && n.studentId === st.studentId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
    const plan = world.plans.find((p) => p.studentId === st.studentId)
    const fam = world.families.find((f) => f.id === st.familyId)!
    const previous = prev.get(st.studentId) ?? 0
    return {
      id: st.accountId, studentId: st.studentId, schoolId: REVIEW_IDS.schoolId, studentName: st.fullName, studentFullName: st.fullName, gradeLevel: st.currentGradeLevel, studentStatus: 'active', studentNumber: st.studentNumber,
      balance: owed + previous - credit, totalPaid: paid.reduce((a, p) => a + p.amount, 0), lastPaymentDate: last ?? bsAd(1, 1),
      ...(previous ? { openingBalance: previous, openingBalanceAsOf: bsAd(1, 1), openingBalanceNote: 'Carried from 2082', openingBalanceRemaining: previous } : {}),
      overdueAmount: overdue.reduce((a, i) => a + openOf(i), 0), overdue: overdue.reduce((a, i) => a + openOf(i), 0), openInvoiceCount: open.length,
      ...(open.length ? { oldestDueDate: open.map((i) => i.dueDate).sort()[0], nextDueDate: open.map((i) => i.dueDate).filter((d) => d >= today).sort()[0] } : {}),
      daysLate: late, oldestDaysLate: late,
      payerContact: { name: st.guardianName, relationship: st.guardianRelation, phone: st.guardianPhone, source: 'guardian' },
      familyId: st.familyId, familyName: fam.name,
      ...(lastNotice ? { lastNotice: { sentAt: lastNotice.createdAt, channel: lastNotice.channel ?? 'in_app' } } : {}),
      ...(promise ? { promise: { id: promise.id, amount: promise.amount ?? 0, promisedDate: promise.promisedDate!, state: 'pending' as const } } : {}),
      ...(plan ? { instalmentPlan: plan } : {}),
      createdAt: stamp(bsAd(1, 1)), updatedAt: stamp(today),
    }
  })
}

// ---------------------------------------------------------------------------
// Figures derived from the rows
// ---------------------------------------------------------------------------

export interface Aged {
  notDue: number
  d1_30: number
  d31_60: number
  d60plus: number
  owed: number
}
export function aged(invoices: readonly Invoice[], today = REVIEW_TODAY): Aged {
  const out: Aged = { notDue: 0, d1_30: 0, d31_60: 0, d60plus: 0, owed: 0 }
  for (const i of invoices.filter(isLive)) {
    const left = i.amountDue
    const d = daysLate(i, today)
    if (left <= 0) continue
    out.owed += left
    if (d === 0) out.notDue += left
    else if (d <= 30) out.d1_30 += left
    else if (d <= 60) out.d31_60 += left
    else out.d60plus += left
  }
  return out
}

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)
const completed = (p: Payment) => p.status === 'completed'

export function invoiceTotals(w: ReviewWorld): InvoiceTotalsResponse {
  const live = w.invoices.filter(isLive)
  const fig = (rows: Invoice[]) => ({ count: rows.length, billed: sum(rows.map((i) => i.grandTotal)), collected: sum(rows.map((i) => i.amountPaid)), owed: sum(rows.map((i) => i.amountDue)) })
  const statuses: Invoice['status'][] = ['draft', 'issued', 'partially_paid', 'paid', 'overdue', 'cancelled', 'written_off']
  const months = [...new Set(live.map((i) => monthOf(i.dueDate)))].sort()
  return {
    schoolId: REVIEW_IDS.schoolId,
    asOf: w.today,
    calendarSystem: 'bikram_sambat',
    monthBy: 'due',
    ...fig(live),
    byStatus: statuses.map((status) => ({ status, ...fig(w.invoices.filter((i) => i.status === status)) })).filter((r) => r.count > 0),
    open: fig(live.filter((i) => i.amountDue > 0)),
    late: fig(live.filter((i) => daysLate(i, w.today) > 0)),
    byMonth: months.map((m) => {
      const y = Math.floor((m - 1) / 12)
      const mm = m - y * 12
      return { month: `${y}-${pad(mm, 2)}`, startDate: bsAd(mm, 1, y), endDate: bsAd(mm, 28, y), ...fig(live.filter((i) => monthOf(i.dueDate) === m)) }
    }),
    byPeriod: [],
    truncated: false,
  }
}

/** The payments summary; with `from`/`to` (school days, inclusive) only the payments made in that range. */
export function paymentsSummary(w: ReviewWorld, range: { from?: string | null; to?: string | null } = {}): PaymentsSummary {
  const day = (p: Payment) => (p.paidAt ?? p.createdAt).slice(0, 10)
  const inRange = (p: Payment) => (!range.from || day(p) >= range.from) && (!range.to || day(p) <= range.to)
  const by = (f: (p: Payment) => boolean) => w.payments.filter((p) => inRange(p) && f(p))
  const fig = (rows: Payment[]) => ({ count: rows.length, amount: sum(rows.map((p) => p.amount)) })
  const refunded = by((p) => p.status === 'refunded')
  const done = by(completed)
  return {
    schoolId: REVIEW_IDS.schoolId,
    completed: fig(done),
    partiallyRefunded: { count: 0, amount: 0, refundedAmount: 0, netAmount: 0 },
    refunded: fig(refunded),
    voided: fig(by((p) => p.status === 'cancelled')),
    pending: { count: 0, amount: 0 },
    failed: { count: 0, amount: 0 },
    netCollected: fig(done).amount,
    totalRefunded: fig(refunded).amount,
    totalCount: by(() => true).length,
    truncated: false,
    generatedAt: stamp(w.today, 10, 48),
  }
}

export const paymentsToday = (w: ReviewWorld) => w.payments.filter((p) => completed(p) && p.paidAt!.slice(0, 10) === w.today)
export const takenBy = (rows: Payment[], name: string) => rows.filter((p) => p.createdByName === name)

export function studentAccountsSummary(w: ReviewWorld): StudentAccountSummary {
  const a = aged(w.invoices, w.today)
  const prev = sum(w.accounts.map((x) => x.openingBalanceRemaining ?? 0))
  const ageOf = (n: number) => w.accounts.filter((x) => (x.daysLate ?? 0) > n).length
  const byGrade = [...new Set(w.students.map((s) => s.currentGradeLevel))].sort((x, y) => Number(x) - Number(y)).map((g) => {
    const ids = new Set(w.students.filter((s) => s.currentGradeLevel === g).map((s) => s.studentId))
    const rows = w.invoices.filter((i) => isLive(i) && ids.has(i.studentId))
    return { gradeLevel: g, owed: sum(rows.map((i) => i.amountDue)), late: sum(rows.filter((i) => daysLate(i, w.today) > 0).map((i) => i.amountDue)) }
  })
  return {
    totalAccounts: w.accounts.length,
    accountsWithBalance: w.accounts.filter((x) => x.balance > 0).length,
    accountsFullyPaid: w.accounts.filter((x) => x.balance <= 0).length,
    totalOutstanding: sum(w.accounts.map((x) => Math.max(0, x.balance))),
    totalPaid: sum(w.accounts.map((x) => x.totalPaid)),
    truncated: false,
    owed: { total: a.owed, notDue: a.notDue, d1_30: a.d1_30, d31_60: a.d31_60, d60plus: a.d60plus, previousDues: prev },
    age: { notDue: a.notDue, d1_30: a.d1_30, d31_60: a.d31_60, d60plus: a.d60plus },
    previousDues: prev,
    byGrade,
    advances: { amount: 0, accounts: 0 },
    accounts: {
      total: w.accounts.length,
      owes: w.accounts.filter((x) => x.balance > 0).length,
      late: ageOf(30),
      previousDues: w.accounts.filter((x) => (x.openingBalanceRemaining ?? 0) > 0).length,
      onAgreement: w.accounts.filter((x) => x.instalmentPlan).length,
      nothingOwed: w.accounts.filter((x) => x.balance <= 0).length,
      neverBilled: 0,
      owesNeverPaid: 0,
      over60: ageOf(60),
    },
  }
}

export function dashboardSummary(w: ReviewWorld): DashboardSummary {
  const live = w.invoices.filter(isLive)
  const a = aged(w.invoices, w.today)
  const t = invoiceTotals(w)
  const today = paymentsToday(w)
  const gate = (rows: Payment[]) => rows.reduce<Record<string, number>>((m, p) => ({ ...m, [p.gateway]: (m[p.gateway] ?? 0) + 1 }), {})
  const mineToday = takenBy(today, REVIEW_IDS.accountant.name)
  return {
    totalInvoiced: t.billed,
    totalCollected: t.collected,
    outstanding: a.owed,
    overdue: a.d1_30 + a.d31_60 + a.d60plus,
    collectionRate: Math.round((t.collected / t.billed) * 100),
    invoicesByStatus: Object.fromEntries(t.byStatus.map((r) => [r.status, r.count])),
    pastDuePartiallyPaid: { count: 0, amount: 0 },
    draftTotals: { count: w.invoices.filter((i) => i.status === 'draft').length, amount: sum(w.invoices.filter((i) => i.status === 'draft').map((i) => i.grandTotal)) },
    cashToday: { date: w.today, total: sum(mineToday.filter((p) => p.gateway === 'cash').map((p) => p.amount)), paymentCount: mineToday.filter((p) => p.gateway === 'cash').length, byMethod: {}, lastPaymentAt: mineToday[0]?.paidAt ?? stamp(w.today) },
    paymentsByGateway: gate(w.payments.filter(completed)),
    byGradeLevel: [...new Set(w.students.map((s) => s.currentGradeLevel))].sort((x, y) => Number(x) - Number(y)).map((g) => {
      const rows = live.filter((i) => i.gradeLevel === g)
      return { gradeLevel: g, invoiceCount: rows.length, totalInvoiced: sum(rows.map((i) => i.grandTotal)), totalCollected: sum(rows.map((i) => i.amountPaid)), outstanding: sum(rows.map((i) => i.amountDue)) }
    }),
    byFeeType: [],
    agingReport: [
      { label: 'Not yet due', minDays: 0, maxDays: 0, count: live.filter((i) => i.amountDue > 0 && daysLate(i, w.today) === 0).length, amount: a.notDue },
      { label: '1-30', minDays: 1, maxDays: 30, count: live.filter((i) => { const d = daysLate(i, w.today); return d >= 1 && d <= 30 }).length, amount: a.d1_30 },
      { label: '31-60', minDays: 31, maxDays: 60, count: live.filter((i) => { const d = daysLate(i, w.today); return d >= 31 && d <= 60 }).length, amount: a.d31_60 },
      { label: '60+', minDays: 61, maxDays: 9999, count: live.filter((i) => daysLate(i, w.today) > 60).length, amount: a.d60plus },
    ],
    overdueAccounts: { over30: w.accounts.filter((x) => (x.daysLate ?? 0) > 30).length, asOf: w.today },
    monthlyCollections: t.byMonth.map((m) => ({ month: m.month, collected: m.collected, invoiced: m.billed, paymentCount: 0 })),
    recentPayments: today.slice(0, 5).map((p) => ({ id: p.id, amount: p.amount, gateway: p.gateway, status: p.status, receiptNumber: p.receiptNumber ?? undefined, paidAt: p.paidAt ?? undefined, createdAt: p.createdAt, studentName: p.studentName ?? undefined, createdByName: p.createdByName ?? undefined })),
    recentInvoices: [],
  }
}

export function receiptOf(w: ReviewWorld, p: Payment): Receipt {
  const ids = (p.applications ?? []).filter((x) => x.targetType === 'invoice').map((x) => ('invoiceId' in x ? x.invoiceId : ''))
  const paidInvoices = (ids.length ? ids : [p.invoiceId ?? '']).map((id) => w.invoices.find((i) => i.id === id)).filter((i): i is Invoice => !!i)
  const lineItems = paidInvoices.flatMap((i) => i.lineItems.map((l) => ({ description: l.description, amount: l.amount, discount: l.discount, taxAmount: 0, total: l.total })))
  const st = w.students.find((s) => s.studentId === p.studentId)!
  const refunded = (p.refunds ?? []).reduce((a, r) => a + r.amount, 0)
  return {
    receiptNumber: p.receiptNumber!, paymentId: p.id, invoiceNumber: paidInvoices.map((i) => i.invoiceNumber).join(', '), transactionId: p.gatewayTransactionId ?? p.receiptNumber!,
    studentName: st.fullName, studentId: st.studentId, studentNumber: st.studentNumber, schoolName: REVIEW_IDS.schoolName, schoolAddress: 'Kathmandu-4, Maharajgunj', paidDate: p.paidAt!,
    amount: p.amount, currency: 'NPR', gateway: p.gateway, gatewayDisplayName: w.gateways.find((g) => g.gateway === p.gateway)?.displayName ?? p.gateway,
    lineItems, subtotal: p.amount, taxTotal: 0, discountTotal: 0, grandTotal: p.amount, taxBreakdown: { panNumber: '301234567', taxableAmount: p.amount, taxAmount: 0 },
    paidBy: p.createdByName ?? REVIEW_IDS.accountant.name, status: p.status === 'refunded' ? 'refunded' : p.status === 'cancelled' ? 'cancelled' : 'completed',
    ...(refunded ? { refundedAmount: refunded } : {}),
  }
}

export function ledgerOf(w: ReviewWorld, accountId: string): StudentLedgerEntry[] {
  const st = w.students.find((s) => s.accountId === accountId)!
  const acct = w.accounts.find((a) => a.id === accountId)!
  const rows: Array<{ date: string; kind: 'invoice' | 'payment' | 'opening_balance' | 'adjustment'; ref: string; text: string; debit: number; credit: number }> = []
  if (acct.openingBalance) rows.push({ date: acct.openingBalanceAsOf!, kind: 'opening_balance', ref: 'opening', text: 'Brought forward from 2082/83', debit: acct.openingBalance, credit: 0 })
  for (const i of w.invoices.filter((x) => x.studentId === st.studentId && isLive(x))) rows.push({ date: i.issuedDate, kind: 'invoice', ref: i.invoiceNumber, text: i.lineItems.map((l) => l.description).join(', '), debit: i.grandTotal, credit: 0 })
  for (const p of w.payments.filter((x) => x.studentId === st.studentId && completed(x))) rows.push({ date: p.paidAt!.slice(0, 10), kind: 'payment', ref: p.receiptNumber!, text: `Paid by ${p.gateway}`, debit: 0, credit: p.amount })
  for (const c of w.creditNotes.filter((x) => x.studentId === st.studentId && isApprovedNote(x) && (x.status === 'active' || x.status === 'applied'))) rows.push({ date: c.effectiveDate, kind: 'adjustment', ref: c.id, text: c.description, debit: 0, credit: c.amount })
  rows.sort((a, b) => a.date.localeCompare(b.date) || (a.kind === 'payment' ? 1 : 0) - (b.kind === 'payment' ? 1 : 0))
  let bal = 0
  return rows.map((r, k) => {
    bal += r.debit - r.credit
    return { id: uuid(K.line, 50_000 + k), studentAccountId: accountId, entryType: r.kind, referenceId: r.ref, description: r.text, debit: r.debit, credit: r.credit, balance: bal, date: r.date, createdAt: stamp(r.date) }
  })
}

export function statementOf(w: ReviewWorld, accountId: string): AccountStatement {
  const st = w.students.find((s) => s.accountId === accountId)!
  const ledger = ledgerOf(w, accountId)
  const open = ledger.filter((l) => l.entryType === 'opening_balance')
  const lines = ledger.map((l) => ({ date: l.date, entryType: l.entryType, referenceId: l.referenceId, description: l.description, debit: l.debit, credit: l.credit, balance: l.balance }))
  return {
    accountId, studentId: st.studentId, schoolId: REVIEW_IDS.schoolId, studentName: st.fullName, studentFullName: st.fullName, gradeLevel: st.currentGradeLevel, currency: 'NPR',
    periodFrom: bsAd(1, 1), periodTo: w.today, previousBalance: sum(open.map((o) => o.debit)), lines,
    periodCharges: sum(ledger.filter((l) => l.entryType === 'invoice').map((l) => l.debit)), periodPayments: sum(ledger.map((l) => l.credit)),
    closingBalance: ledger.length ? ledger[ledger.length - 1].balance : 0, truncated: false, generatedAt: stamp(w.today, 10, 48), statementDate: w.today,
  }
}

export function familyOpenInvoices(w: ReviewWorld, familyId: string): FamilyOpenInvoicesResponse {
  const fam = w.families.find((f) => f.id === familyId)!
  const kids = w.students.filter((s) => s.familyId === familyId)
  const open = w.invoices.filter((i) => isLive(i) && i.amountDue > 0 && kids.some((k) => k.studentId === i.studentId)).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  return {
    familyId, familyName: fam.name,
    students: kids.map((k) => ({ studentId: k.studentId, studentName: k.fullName, previousBalanceRemaining: w.accounts.find((a) => a.id === k.accountId)?.openingBalanceRemaining ?? 0 })),
    openInvoices: open.map((i) => ({ invoiceId: i.id, invoiceNumber: i.invoiceNumber, studentId: i.studentId, studentName: i.studentName, gradeLevel: i.gradeLevel, status: i.status, amountDue: i.amountDue, dueDate: i.dueDate, currency: 'NPR' })),
    totalDue: sum(open.map((i) => i.amountDue)),
    suggestedAllocation: open.map((i) => ({ invoiceId: i.id, amount: i.amountDue })),
  }
}

export function familySummary(w: ReviewWorld, familyId: string): FamilySummaryResponse {
  const fam = w.families.find((f) => f.id === familyId)!
  const members = w.students.filter((s) => s.familyId === familyId).map((k) => {
    const a = w.accounts.find((x) => x.id === k.accountId)!
    const open = w.invoices.filter((i) => i.studentId === k.studentId && isLive(i) && i.amountDue > 0)
    return { studentId: k.studentId, studentName: k.fullName, balance: a.balance, totalPaid: a.totalPaid, lastPaymentDate: a.lastPaymentDate, openInvoiceCount: open.length, openAmountDue: sum(open.map((i) => i.amountDue)) }
  })
  return { familyId, familyName: fam.name, members, totals: { balance: sum(members.map((m) => m.balance)), openAmountDue: sum(members.map((m) => m.openAmountDue)) } }
}

let smallCache: ReviewWorld | undefined
let paidCache: ReviewWorld | undefined
let bigCache: ReviewWorld | undefined
/** The default review world. Aarav Sharma still owes NPR 6,300. */
export const reviewWorld = () => (smallCache ??= buildReview())
/** The same school after Aarav pays at the counter (receipt R-1189). */
export const reviewWorldAaravPaid = () => (paidCache ??= buildReview({ aaravPaid: true }))
/** 2,412 students, 9,600 bills, as the review's `big` state. */
export const reviewWorldBig = () => (bigCache ??= buildReview({ scale: REVIEW_BIG }))

// ---------------------------------------------------------------------------
// States of the same school: each returns a new world whose figures still add up
// ---------------------------------------------------------------------------

const withAccounts = (w: ReviewWorld, patch: Partial<ReviewWorld>): ReviewWorld => {
  const next = { ...w, ...patch }
  next.accounts = deriveAccounts(next)
  return next
}

function restate(i: Invoice, paid: number, today: string): Invoice {
  if (i.status === 'draft' || i.status === 'cancelled') return i
  const due = Math.max(0, i.grandTotal - paid)
  const status: Invoice['status'] = due === 0 ? 'paid' : i.dueDate < today ? 'overdue' : paid > 0 ? 'partially_paid' : 'issued'
  return { ...i, amountPaid: paid, amountDue: due, status, isOverdue: due > 0 && i.dueDate < today }
}

/** Fee setup not started: students and families only. */
export const freshSchool = (w: ReviewWorld) => withAccounts(w, { feeStructures: [], invoices: [], payments: [], notes: [], plans: [], refunds: [], creditNotes: [], previousDues: {} })
/** Fees set up, nothing billed yet this year. */
export const unbilledSchool = (w: ReviewWorld) => ({ ...freshSchool(w), feeStructures: w.feeStructures })
/** Grade 1 has no fees. */
export const withoutGradeFees = (w: ReviewWorld, grade: number) => ({ ...w, feeStructures: w.feeStructures.filter((f) => !(f.feeType === 'tuition' && f.gradeLevels.length === 1 && f.gradeLevels[0] === String(grade))) })

/** The counter has taken nothing today: the bills those receipts paid are open again. */
export function quietDay(w: ReviewWorld): ReviewWorld {
  const gone = new Map(w.payments.filter((p) => p.status === 'completed' && p.paidAt!.slice(0, 10) === w.today).map((p) => [p.id, p]))
  const back = new Map<string, number>()
  for (const p of gone.values()) for (const a of p.applications ?? [{ targetType: 'invoice' as const, invoiceId: p.invoiceId!, amount: p.amount }]) if (a.targetType === 'invoice') back.set(a.invoiceId, (back.get(a.invoiceId) ?? 0) + a.amount)
  return withAccounts(w, { payments: w.payments.filter((p) => !gone.has(p.id)), invoices: w.invoices.map((i) => (back.has(i.id) ? restate(i, i.amountPaid - back.get(i.id)!, w.today) : i)) })
}

/** Every open bill is paid, the day before: nothing owed, no plans, no previous dues. */
export function paidUp(w: ReviewWorld, only?: (i: Invoice) => boolean, firstReceipt = 2000, on = shift(w.today, -1)): ReviewWorld {
  const added: Payment[] = []
  const invoices = w.invoices.map((i) => {
    if (!isLive(i) || i.amountDue <= 0 || (only && !only(i))) return i
    const st = w.students.find((s) => s.studentId === i.studentId)!
    const n = firstReceipt + added.length
    added.push({
      id: uuid(K.payment, 20_000 + n), invoiceId: i.id, invoiceNumber: i.invoiceNumber, studentAccountId: st.accountId, studentId: st.studentId, studentName: st.fullName, familyId: st.familyId, schoolId: REVIEW_IDS.schoolId,
      amount: i.amountDue, currency: 'NPR', gateway: 'esewa', status: 'completed', paidAt: stamp(on, 9, 52), paidBy: REVIEW_IDS.accountant.id, createdByName: REVIEW_IDS.accountant.name, payerName: st.guardianName,
      receiptNumber: `R-${pad(n)}`, metadata: {}, refunds: [], gradeLevel: st.currentGradeLevel, createdAt: stamp(on, 9, 52), updatedAt: stamp(on, 9, 52),
    })
    return restate(i, i.grandTotal, w.today)
  })
  const whole = !only
  return withAccounts(w, { invoices, payments: [...added, ...w.payments], plans: whole ? [] : w.plans, previousDues: whole ? {} : w.previousDues })
}

/** The Sharma family pays everything it owes by eSewa: receipts R-1190 and R-1191. */
export const familyPaid = (w: ReviewWorld, familyId: string) => {
  const ids = new Set(w.students.filter((s) => s.familyId === familyId).map((s) => s.studentId))
  return paidUp(w, (i) => ids.has(i.studentId), 1194, w.today)
}

/** A receipt refunded or voided: the bills it paid open again. */
export function reversePayment(w: ReviewWorld, receiptNumber: string, status: 'refunded' | 'cancelled'): ReviewWorld {
  const p = w.payments.find((x) => x.receiptNumber === receiptNumber)!
  const back = new Map((p.applications ?? []).filter((a) => a.targetType === 'invoice').map((a) => [a.invoiceId, a.amount]))
  const refund = { id: uuid(K.refund, 90), paymentId: p.id, amount: p.amount, reason: 'Left the bus route; not sitting Term 2 exams', status: 'completed' as const, refundedAt: stamp(w.today, 10, 5), createdAt: stamp(w.today, 10, 5) }
  const request: RefundRequest[] = status === 'refunded' ? [{
    id: uuid(K.refund, 190), paymentId: p.id, invoiceId: p.invoiceId ?? [...back.keys()][0], studentId: p.studentId!, schoolId: REVIEW_IDS.schoolId, amount: p.amount, currency: 'NPR', reason: refund.reason, requestedBy: REVIEW_IDS.accountant.id,
    requestedAt: refund.createdAt, status: 'completed', approvedBy: REVIEW_IDS.principal.id, approvedAt: refund.createdAt, processedAt: refund.refundedAt, createdAt: refund.createdAt, updatedAt: refund.refundedAt,
  }] : []
  return withAccounts(w, {
    refunds: [...w.refunds, ...request],
    payments: w.payments.map((x) => (x.id === p.id ? { ...x, status, refunds: status === 'refunded' ? [refund] : [], metadata: status === 'cancelled' ? { voidReason: 'Entered by mistake' } : {} } : x)),
    invoices: w.invoices.map((i) => (back.has(i.id) ? restate(i, i.amountPaid - back.get(i.id)!, w.today) : i)),
  })
}

export function withoutBilling(w: ReviewWorld, studentIds: readonly string[]): ReviewWorld {
  const gone = new Set(studentIds)
  return withAccounts(w, {
    invoices: w.invoices.filter((i) => !gone.has(i.studentId)),
    payments: w.payments.filter((p) => !(p.studentId && gone.has(p.studentId))),
    notes: w.notes.filter((n) => !gone.has(n.studentId)),
    plans: w.plans.filter((p) => !gone.has(p.studentId)),
    previousDues: Object.fromEntries(Object.entries(w.previousDues).filter(([id]) => !gone.has(id))),
  })
}

/** A bill raised in error: cancelled, so it leaves what the family owes. */
export function voidInvoice(w: ReviewWorld, invoiceNumber: string): ReviewWorld {
  return withAccounts(w, {
    invoices: w.invoices.map((i) => (i.invoiceNumber === invoiceNumber ? { ...i, status: 'cancelled' as const, amountDue: 0, isOverdue: false } : i)),
  })
}

export function withCreditNote(w: ReviewWorld, index: number, amount: number, o: { id: string; description: string; type: CreditNote['type']; proposed?: boolean }): ReviewWorld {
  const st = w.students[index]
  const note: ReviewCreditNote = {
    id: uuid(K.credit, 1 + w.creditNotes.length), studentAccountId: st.accountId, studentId: st.studentId, schoolId: REVIEW_IDS.schoolId, amount, remainingAmount: amount, currency: 'NPR', type: o.type, description: o.description,
    status: 'active', appliedToInvoices: [], effectiveDate: w.today, approvedBy: o.proposed ? '' : REVIEW_IDS.principal.id, createdAt: stamp(w.today, 10, 12), updatedAt: stamp(w.today, 10, 12),
    ...(o.proposed ? { proposedDate: w.today } : {}),
  }
  return withAccounts(w, { creditNotes: [...w.creditNotes, note] })
}

/** Aayushma's four parts of NPR 3,950, either waiting for the principal or agreed. */
export function withPlan(w: ReviewWorld, index: number, mode: 'waiting' | 'agreed'): ReviewWorld {
  const st = w.students[index]
  const owed = w.accounts[index].balance
  const plan: ReviewPlan = {
    id: uuid(K.plan, 50), schoolId: REVIEW_IDS.schoolId, studentId: st.studentId, state: 'active', balanceAtPlan: owed, totalPaidAtPlan: 0, remaining: owed, createdBy: REVIEW_IDS.accountant.id, createdAt: stamp(w.today, 10, 12),
    instalments: splitTotal(owed, 4, 9).map((amount, k) => ({ seq: k + 1, dueDate: bsAd(9 + k, 5), amount, state: 'upcoming' as const, owed: amount })),
    proposedDate: w.today, proposedBy: REVIEW_IDS.accountant.name,
    ...(mode === 'agreed' ? { approvedDate: w.today } : {}),
  }
  return withAccounts(w, { plans: [...w.plans.filter((p) => p.studentId !== st.studentId), plan] })
}
