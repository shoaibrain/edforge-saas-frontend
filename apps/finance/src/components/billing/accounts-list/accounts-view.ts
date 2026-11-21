/**
 * Student accounts, as one view: each account with what it owes by age
 * (this year's invoices; previous dues apart; what the balance holds beyond
 * them, from earlier years, as its own bucket), its repeated fees, whether an
 * agreement covers the child, and the band, chips, flags and grades the page
 * counts from them. Until the server filters and sorts accounts
 * (edforge#1494, edforge#1495) every account is loaded and this does it.
 */
import type { Invoice, StudentAccount } from '@edforge/types'
import { ageBuckets, repeatsOf, type ACCOUNT_CHIPS, type ACCOUNT_FLAGS, type AccountsSearch, type AgeBuckets, type Repeats } from '../../../lib/finance'
import { roundMoney } from '../../../utils/amount'

export type AccountChip = (typeof ACCOUNT_CHIPS)[number]
export type AccountFlag = (typeof ACCOUNT_FLAGS)[number]

export interface AccountRow {
  account: StudentAccount
  name: string
  grade?: string
  owed: number
  previous: number
  /** Owed beyond this year's invoices and the previous dues: invoices from earlier years, late by now. */
  earlier: number
  age: AgeBuckets
  repeats: Repeats
  /** What this year's invoices have collected. */
  paidYear: number
  onAgreement: boolean
  /** Others with this name in the same grade. */
  sameName: number
  open: Invoice[]
}

export interface AccountsBand {
  owed: number
  owing: number
  accounts: number
  notDue: number
  d1_30: number
  d31_60: number
  d60plus: number
  previous: number
  earlier: number
  byGrade: { grade: string; owed: number; late: number }[]
}

export interface AccountsView {
  rows: AccountRow[]
  all: AccountRow[]
  chips: Record<AccountChip, number>
  flags: Record<AccountFlag, number>
  band: AccountsBand
  /** Every grade with an account, for the Grade filter. */
  grades: string[]
}

const OPEN = new Set(['issued', 'partially_paid', 'overdue'])

const chipHolds: Record<AccountChip, (r: AccountRow) => boolean> = {
  owes: (r) => r.owed > 0,
  late: (r) => r.age.late > 0 || r.earlier > 0,
  previous: (r) => r.previous > 0,
  agreement: (r) => r.onAgreement,
  clear: (r) => r.owed <= 0,
  all: () => true,
}
const flagHolds: Record<AccountFlag, (r: AccountRow) => boolean> = {
  over60: (r) => r.age.d60plus > 0,
  repeats: (r) => r.repeats.count > 0,
  never_paid: (r) => r.owed > 0 && !r.account.lastPaymentDate,
}

function matches(r: AccountRow, q: string, gradeLabel: (g: string) => string): boolean {
  const hay = [r.name, r.grade ? gradeLabel(r.grade) : '', r.account.studentId].join(' ').toLowerCase()
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w))
}

/** One row per account: the heavy part, worked out once per load rather than per keystroke. */
export function buildAccountRows(input: {
  accounts: readonly StudentAccount[]
  invoices: readonly Invoice[]
  onAgreement: ReadonlySet<string>
  onceFees: ReadonlySet<string>
  today: string
}): AccountRow[] {
  const { accounts, invoices, onAgreement, onceFees, today } = input
  const byStudent = new Map<string, Invoice[]>()
  for (const inv of invoices) {
    if (!inv.studentId) continue
    const list = byStudent.get(inv.studentId)
    if (list) list.push(inv)
    else byStudent.set(inv.studentId, [inv])
  }
  const nameKey = (a: StudentAccount) => `${(a.studentFullName ?? a.studentName ?? '').trim().toLowerCase()}|${a.gradeLevel ?? ''}`
  const names = new Map<string, number>()
  for (const a of accounts) names.set(nameKey(a), (names.get(nameKey(a)) ?? 0) + 1)

  return accounts.map((a) => {
    const mine = byStudent.get(a.studentId) ?? []
    const previous = roundMoney(Math.max(0, a.openingBalanceRemaining ?? 0))
    const age = ageBuckets(mine.map((i) => ({ dueDate: i.dueDate, amountDue: i.amountDue, status: i.status })), today, previous)
    return {
      account: a,
      name: a.studentFullName ?? a.studentName ?? '',
      grade: a.gradeLevel,
      owed: roundMoney(a.balance),
      previous,
      earlier: roundMoney(Math.max(0, a.balance - age.total)),
      age,
      repeats: repeatsOf(mine.map((i) => ({ ...i, lineItems: i.lineItems ?? [] })), onceFees),
      paidYear: roundMoney(mine.reduce((n, i) => n + (i.status === 'cancelled' ? 0 : i.amountPaid ?? 0), 0)),
      onAgreement: onAgreement.has(a.studentId),
      sameName: (names.get(nameKey(a)) ?? 1) - 1,
      open: mine.filter((i) => OPEN.has(i.status) && i.amountDue > 0).sort((x, y) => x.dueDate.localeCompare(y.dueDate)),
    }
  })
}

/** The rows the URL asks for, with the chips, flags and band counted from every row. */
export function buildAccountsView(input: {
  all: readonly AccountRow[]
  search: AccountsSearch
  gradeLabel: (g: string) => string
  compareGrades: (a: string, b: string) => number
}): AccountsView {
  const { search, gradeLabel, compareGrades } = input
  const all = [...input.all]

  const inGrade = search.grade ? all.filter((r) => r.grade === search.grade) : all
  const q = search.q?.trim() ?? ''
  const chip: AccountChip = search.chip ?? 'owes'
  // A search or a flag reaches every account, whatever the chip.
  const shown = q
    ? inGrade.filter((r) => matches(r, q, gradeLabel))
    : search.flag
      ? inGrade.filter(flagHolds[search.flag])
      : inGrade.filter(chipHolds[chip])

  const sort = search.sort ?? 'owed'
  const rows = [...shown].sort((x, y) => {
    if (sort === 'name') return x.name.localeCompare(y.name)
    if (sort === 'late') return y.age.oldestDaysLate - x.age.oldestDaysLate || y.earlier - x.earlier || y.owed - x.owed
    if (sort === 'last') return (y.account.lastPaymentDate ?? '').localeCompare(x.account.lastPaymentDate ?? '')
    return y.owed - x.owed || x.name.localeCompare(y.name)
  })

  const chips = Object.fromEntries((Object.keys(chipHolds) as AccountChip[]).map((c) => [c, inGrade.filter(chipHolds[c]).length])) as Record<AccountChip, number>
  const flags = Object.fromEntries((Object.keys(flagHolds) as AccountFlag[]).map((f) => [f, all.filter(flagHolds[f]).length])) as Record<AccountFlag, number>

  const owing = all.filter((r) => r.owed > 0)
  const sum = (f: (r: AccountRow) => number) => roundMoney(all.reduce((n, r) => n + f(r), 0))
  const grades = new Map<string, { owed: number; late: number }>()
  for (const r of owing) {
    const g = r.grade ?? ''
    const hit = grades.get(g) ?? { owed: 0, late: 0 }
    hit.owed = roundMoney(hit.owed + r.owed)
    hit.late = roundMoney(hit.late + r.age.late + r.earlier)
    grades.set(g, hit)
  }
  return {
    rows,
    all,
    chips,
    flags,
    grades: [...new Set(all.map((r) => r.grade).filter((g): g is string => !!g))].sort(compareGrades),
    band: {
      owed: roundMoney(owing.reduce((n, r) => n + r.owed, 0)),
      owing: owing.length,
      accounts: all.length,
      notDue: sum((r) => r.age.notDue),
      d1_30: sum((r) => r.age.d1_30),
      d31_60: sum((r) => r.age.d31_60),
      d60plus: sum((r) => r.age.d60plus),
      previous: sum((r) => r.previous),
      earlier: sum((r) => r.earlier),
      byGrade: [...grades].filter(([g]) => g).map(([grade, v]) => ({ grade, ...v })).sort((a, b) => compareGrades(a.grade, b.grade)),
    },
  }
}
