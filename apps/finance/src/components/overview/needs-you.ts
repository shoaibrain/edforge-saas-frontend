/**
 * "Needs you": what the school should act on, each with its count, the money
 * it holds and the page that clears it, most money first. Late invoices and
 * drafts are the year's, from the server's summary, so the Invoices page of
 * that year shows the same count. Cheques waiting to clear stay out until the
 * server knows (edforge#1505).
 */
import type { AgreementListItem, DashboardSummary, FeeStructure } from '@edforge/types'
import { lateInvoicesOf, looksLikeTest, standingOf } from '../../lib/finance'
import { roundMoney } from '../../utils/amount'

export type NeedId = 'late' | 'drafts' | 'agreements' | 'nextYear'

export interface Need {
  id: NeedId
  count: number
  money: number
  extra?: Record<string, string | number>
}

export function needsYou(input: {
  summary: DashboardSummary | undefined
  fees: readonly Pick<FeeStructure, 'academicYearId'>[]
  agreements: readonly AgreementListItem[]
  years: readonly { yearId: string; name: string; status: string; startDate?: string; isCurrent?: boolean }[]
  yearId: string | undefined
  today: string
}): Need[] {
  const { summary, fees, agreements, today } = input
  const out: Need[] = []

  if (summary) {
    const late = lateInvoicesOf(summary)
    if (late.count) out.push({ id: 'late', count: late.count, money: late.amount, extra: { over60: late.over60, partPaid: late.partPaid } })
    const drafts = summary.draftTotals
    if (drafts?.count) out.push({ id: 'drafts', count: drafts.count, money: roundMoney(drafts.amount) })
  }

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
