/**
 * "Needs you": what the school should act on, each with its count, the money
 * it holds and the page that clears it, most money first. Every row is
 * counted with the rule its target page uses, so opening it shows the same
 * number. Cheques waiting to clear stay out until the server knows
 * (edforge#1505).
 */
import type { AgreementListItem, FeeStructure } from '@edforge/types'
import { appliesToGrade, feeGroupOf, isBilled, looksLikeTest, monthKey, monthOf, perBill, standingOf, type CalendarKind } from '../../lib/finance'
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
  invoices: readonly (OverviewInvoice & { studentId?: string | null; lineItems?: readonly { feeStructureId?: string; total: number }[] })[]
  fees: readonly FeeStructure[]
  agreements: readonly AgreementListItem[]
  years: readonly { yearId: string; name: string; status: string; startDate?: string; isCurrent?: boolean }[]
  yearId: string | undefined
  today: string
  kind: CalendarKind
}): Need[] {
  const { rows, invoices, fees, agreements, today, kind } = input
  const out: Need[] = []

  const late = rows.filter((r) => r.age.late > 0)
  if (late.length) {
    out.push({
      id: 'late',
      count: late.length,
      money: roundMoney(late.reduce((n, r) => n + r.age.late, 0)),
      extra: { over60: rows.filter((r) => r.age.d60plus > 0).length, oldest: Math.max(...late.map((r) => r.age.oldestDaysLate)), previous: roundMoney(rows.reduce((n, r) => n + r.previous, 0)), previousCount: rows.filter((r) => r.previous > 0).length },
    })
  }

  const drafts = invoices.filter((i) => i.status === 'draft')
  if (drafts.length) out.push({ id: 'drafts', count: drafts.length, money: roundMoney(drafts.reduce((n, i) => n + i.grandTotal, 0)) })

  const twice = rows.filter((r) => r.repeats.count > 0)
  if (twice.length) out.push({ id: 'twice', count: twice.length, money: roundMoney(twice.reduce((n, r) => n + r.repeats.owed, 0)) })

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
  if (next && !fees.some((f) => f.academicYearId === next.yearId)) out.push({ id: 'nextYear', count: 0, money: 0, extra: { year: next.name, yearId: next.yearId } })

  return out.sort((a, b) => b.money - a.money)
}

export interface FeeGroupFigures {
  group: string
  billed: number
  paid: number
}

/** Billed and paid by fee group over invoices already billed (drafts and cancelled out); a line's paid share is its invoice's. */
export function byFeeGroup(invoices: readonly (OverviewInvoice & { lineItems?: readonly { feeStructureId?: string; total: number }[] })[], fees: readonly FeeStructure[]): FeeGroupFigures[] {
  const groupOf = new Map(fees.map((f) => [f.id, feeGroupOf(f)]))
  const acc = new Map<string, { billed: number; paid: number }>()
  for (const inv of invoices) {
    if (!isBilled(inv)) continue
    const share = inv.grandTotal > 0 ? Math.min(1, inv.amountPaid / inv.grandTotal) : 0
    for (const l of inv.lineItems ?? []) {
      const g = (l.feeStructureId && groupOf.get(l.feeStructureId)) || 'other'
      const hit = acc.get(g) ?? { billed: 0, paid: 0 }
      hit.billed += l.total
      hit.paid += l.total * share
      acc.set(g, hit)
    }
  }
  return [...acc].map(([group, v]) => ({ group, billed: roundMoney(v.billed), paid: roundMoney(v.paid) })).sort((a, b) => b.billed - a.billed)
}
