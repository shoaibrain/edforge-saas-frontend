/**
 * "Needs you": what the school should act on, each with its count, the money
 * it holds and the page that clears it, most money first. Every row is
 * counted with the rule its target page uses, so opening it shows the same
 * number. Drafts are the server's count for the year (`draftTotals`).
 * Cheques waiting to clear stay out until the server knows (edforge#1505).
 */
import type { AgreementListItem, DashboardSummary, FeeStructure } from '@edforge/types'
import { academicYearLabel } from '@edforge/date-utils'
import { appliesToGrade, feeGroupOf, looksLikeTest, monthKey, monthOf, owedByAge, perBill, standingOf, type CalendarKind } from '../../lib/finance'
import { collapseFees } from '../billing/generate-invoice/catalog'
import type { AccountRow } from '../billing/accounts-list/accounts-view'
import type { OverviewInvoice } from './overview-view'
import { roundMoney } from '../../utils/amount'

export type NeedId = 'late' | 'drafts' | 'unbilled' | 'twice' | 'agreements' | 'nextYear'

export interface Need {
  id: NeedId
  count: number
  money: number
  /** Counted in the browser from what it can see; the server's figure replaces it later. */
  estimate?: boolean
  extra?: Record<string, string | number>
}

export function needsYou(input: {
  rows: readonly AccountRow[]
  invoices: readonly (OverviewInvoice & { studentId?: string | null })[]
  drafts: { count: number; amount: number }
  fees: readonly FeeStructure[]
  agreements: readonly AgreementListItem[]
  years: readonly { yearId: string; name: string; status: string; startDate?: string; endDate?: string; isCurrent?: boolean }[]
  yearId: string | undefined
  today: string
  kind: CalendarKind
}): Need[] {
  const { rows, invoices, drafts, fees, agreements, today, kind } = input
  const out: Need[] = []

  const late = rows.filter((r) => r.age.late > 0)
  if (late.length) {
    out.push({
      id: 'late',
      count: late.length,
      money: roundMoney(late.reduce((n, r) => n + r.age.late, 0)),
      extra: { over30: rows.filter((r) => r.age.lateForNeedsYou > 0).length, oldest: Math.max(...late.map((r) => r.age.oldestDaysLate)), previous: roundMoney(rows.reduce((n, r) => n + r.previous, 0)), previousCount: rows.filter((r) => r.previous > 0).length },
    })
  }

  if (drafts.count) out.push({ id: 'drafts', count: drafts.count, money: roundMoney(drafts.amount) })

  const twice = rows.filter((r) => r.repeats.count > 0)
  if (twice.length) out.push({ id: 'twice', count: twice.length, money: roundMoney(twice.reduce((n, r) => n + r.repeats.owed, 0)), ...(input.yearId ? { extra: { yearId: input.yearId } } : {}) })

  // Children with a monthly fee that every child of their grade pays, and no invoice made this month.
  const thisMonth = monthKey(monthOf(today, kind))
  const yearFees = fees.filter((f) => f.isActive && (!input.yearId || f.academicYearId === input.yearId))
  const monthly = collapseFees(yearFees, today).map((r) => r.fee).filter((f) => f.frequency === 'monthly' && !f.enrollmentTypes?.length && feeGroupOf(f) !== 'transport' && f.feeType !== 'hostel' && f.feeType !== 'uniform')
  const billedThisMonth = new Set(invoices.filter((i) => i.status !== 'cancelled' && i.issuedDate && monthKey(monthOf(i.issuedDate, kind)) === thisMonth).map((i) => i.studentId).filter(Boolean))
  let unbilled = 0
  let unbilledMoney = 0
  for (const r of rows) {
    if (r.onAgreement || !r.grade || billedThisMonth.has(r.account.studentId)) continue
    const due = monthly.filter((f) => appliesToGrade(f, r.grade as string))
    if (!due.length) continue
    unbilled += 1
    unbilledMoney += due.reduce((n, f) => n + perBill(f), 0)
  }
  if (unbilled) out.push({ id: 'unbilled', count: unbilled, money: roundMoney(unbilledMoney), estimate: true, extra: { month: thisMonth } })

  const behind = agreements.filter((a) => standingOf(a, today).behind && a.status === 'active')
  if (behind.length) out.push({ id: 'agreements', count: behind.length, money: roundMoney(behind.reduce((n, a) => n + (a.figures?.outstanding ?? 0), 0)) })

  // The next year is one still being planned that starts within a year; a past, far-off or test year left in 'planning' is not.
  const yearOut = new Date(Date.parse(`${today}T00:00:00Z`) + 366 * 86_400_000).toISOString().slice(0, 10)
  const next = input.years
    .filter((y) => y.status === 'planning' && y.yearId !== input.yearId && !!y.startDate && y.startDate > today && y.startDate <= yearOut && !looksLikeTest(y.name))
    .sort((a, b) => (a.startDate as string).localeCompare(b.startDate as string))[0]
  if (next && !fees.some((f) => f.academicYearId === next.yearId)) out.push({ id: 'nextYear', count: 0, money: 0, extra: { year: academicYearLabel(next, kind === 'bs' ? 'bikram_sambat' : 'gregorian'), yearId: next.yearId } })

  return out.sort((a, b) => b.money - a.money)
}

export type PhoneNeedId = 'late30' | 'drafts' | 'dueWeek'

export interface PhoneNeed {
  id: PhoneNeedId
  /** Accounts when `accounts` is set, else invoices. */
  count: number
  /** The count is distinct student accounts (`overdueAccounts.over30`, `agingDueNext7Days.accountCount`), not invoices. */
  accounts?: true
}

/**
 * Needs you on the phone's overview (#756 §6.4, board F1), upright and on
 * its side, one line each, in the board's order: what is late more than the
 * one threshold (`NEEDS_YOU_LATE_DAYS`, S3-09) first (the module's lead
 * item, §4.5), then the drafts not issued yet. Only what the year's dashboard
 * summary counts, so the phone reads none of the whole-school lists the rows
 * above need. The lead row counts accounts once the server sends
 * `overdueAccounts.over30` (edforge#1610: distinct accounts with an invoice
 * more than 30 days past due today, whatever the year); an older server only
 * ages invoices, so the row then counts invoices. Last, the accounts with an
 * invoice falling due in the school's next seven days (`agingDueNext7Days`,
 * edforge#1611), when the server sends it. A row with nothing to count is
 * left out.
 */
export function phoneNeedsYou(summary: Pick<DashboardSummary, 'agingReport' | 'draftTotals' | 'overdueAccounts' | 'agingDueNext7Days'>): PhoneNeed[] {
  const over30 = summary.overdueAccounts?.over30
  const rows: PhoneNeed[] = [
    over30 !== undefined ? { id: 'late30', count: over30, accounts: true } : { id: 'late30', count: owedByAge(summary).over30.invoices },
    { id: 'drafts', count: summary.draftTotals?.count ?? 0 },
    { id: 'dueWeek', count: summary.agingDueNext7Days?.accountCount ?? 0, accounts: true },
  ]
  return rows.filter((row) => row.count > 0)
}
