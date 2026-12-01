/**
 * Agreements, as pure rules: where one stands today, where its term sits on
 * the school year, what the standard fees it replaces would have cost for its
 * term, the concession that makes, and what ending it would leave to settle.
 * The list band, chips, rows and the agreement page all read from here so
 * they can't disagree.
 */
import type { AgreementDetail, AgreementListItem, AgreementTerms, FeeStructure } from '@edforge/types'
import { bsOf } from '@edforge/date-utils'
import { roundMoney } from '../../utils/amount'
import { monthOf, yearMonths, type CalendarKind } from './calendar'
import { daysPastDue } from './invoices'
import { looksLikeTest } from './signals'

const DAY_MS = 86_400_000
const utcDay = (iso: string): number => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return Date.UTC(y!, (m ?? 1) - 1, d ?? 1)
}
/** Whole days from `from` to `to`, both counted. */
export function daysInclusive(from: string, to: string): number {
  return Math.round((utcDay(to) - utcDay(from)) / DAY_MS) + 1
}

export function agreedTotal(terms: AgreementTerms): number {
  return roundMoney(terms.agreementType === 'fixed_total' ? terms.totalAmount : terms.lines.reduce((n, l) => n + l.amount, 0))
}

/** Each child's share: the allocation, or the sum of their lines. */
export function sharesOf(terms: AgreementTerms): Map<string, number> {
  const out = new Map<string, number>()
  const rows = terms.agreementType === 'fixed_total' ? terms.allocation : terms.lines
  for (const r of rows) out.set(r.studentId, roundMoney((out.get(r.studentId) ?? 0) + r.amount))
  return out
}

// ── Standing ────────────────────────────────────────────────────────────────

export type Standing = 'draft' | 'in_force' | 'upcoming' | 'ended'

export interface AgreementStanding {
  standing: Standing
  /** Why it ended, when it did. */
  ended?: 'cancelled' | 'superseded' | 'expired'
  /** An invoice it priced is overdue. */
  behind: boolean
  /** In force, its term has started, and nothing is billed under it yet. */
  notBilledYet: boolean
  /** In force and ends within `endingDays`. */
  ending: boolean
  daysLeft: number
  test: boolean
}

export function standingOf(a: Pick<AgreementListItem, 'status' | 'effectiveFrom' | 'effectiveTo' | 'figures' | 'title' | 'payer' | 'studentNames'>, today: string, endingDays = 30): AgreementStanding {
  const test = looksLikeTest(a.title) || looksLikeTest(a.payer?.name) || (a.studentNames ?? []).some((s) => looksLikeTest(s.name))
  const daysLeft = today > a.effectiveTo ? 0 : daysInclusive(today, a.effectiveTo) - 1
  const base = { behind: (a.figures?.lateInvoiceCount ?? 0) > 0, notBilledYet: false, ending: false, daysLeft, test }
  if (a.status === 'draft') return { ...base, standing: 'draft' }
  if (a.status === 'cancelled' || a.status === 'superseded' || a.status === 'expired') return { ...base, standing: 'ended', ended: a.status }
  if (today > a.effectiveTo) return { ...base, standing: 'ended', ended: 'expired' }
  if (today < a.effectiveFrom) return { ...base, standing: 'upcoming' }
  return { ...base, standing: 'in_force', notBilledYet: (a.figures?.billed ?? 0) === 0, ending: daysLeft <= endingDays }
}

// ── The term on the school year ─────────────────────────────────────────────

export interface TermOnYear {
  /** Percent of the year's width, clamped to the year. */
  left: number
  width: number
  /** Where today sits, or null when today is outside the year. */
  today: number | null
  /** Day of the term today is (1-based), 0 before it starts, the last day after it ends. */
  dayOfTerm: number
  termDays: number
  daysLeft: number
}

/** A day's place in the school year, in months from its first month (0–12). */
function yearPosition(iso: string, yearStartIso: string, kind: CalendarKind): number {
  const months = yearMonths(yearStartIso, kind)
  const m = monthOf(iso, kind)
  const i = months.findIndex((x) => x.year === m.year && x.month === m.month)
  const day = kind === 'bs' ? (bsOf(iso.slice(0, 10))?.day ?? 1) : Number(iso.slice(8, 10))
  const inMonth = Math.min(1, (day - 1) / (kind === 'bs' ? 32 : 31))
  if (i >= 0) return i + inMonth
  return iso < yearStartIso ? 0 : 12
}

export function termOnYear(from: string, to: string, yearStartIso: string, kind: CalendarKind, today: string): TermOnYear {
  const a = yearPosition(from, yearStartIso, kind)
  const b = Math.max(a, yearPosition(to, yearStartIso, kind) + 1 / 32)
  const t = yearPosition(today, yearStartIso, kind)
  const inYear = today >= yearStartIso && t < 12
  const termDays = daysInclusive(from, to)
  const dayOfTerm = today < from ? 0 : today > to ? termDays : daysInclusive(from, today)
  const pct = (x: number) => Math.round((Math.min(12, Math.max(0, x)) / 12) * 1000) / 10
  return { left: pct(a), width: Math.max(0.5, pct(b) - pct(a)), today: inYear ? pct(t) : null, dayOfTerm, termDays, daysLeft: today > to ? 0 : daysInclusive(today < from ? from : today, to) - 1 }
}

// ── Standard against agreed ─────────────────────────────────────────────────

export interface StandardLine {
  feeType: string
  feeStructureId: string
  name: string
  rate: number
  frequency: string
  cycles: number
  amount: number
  /** More than one standard fee of this type fits the child's grade (routes): the lowest is used. */
  several: boolean
}

export interface StudentStandard {
  studentId: string
  total: number
  lines: StandardLine[]
}

export interface StandardForTerm {
  students: StudentStandard[]
  total: number
  /** Fee types a structure taxes: an agreement can't cover them. */
  taxed: string[]
}

/** Billing cycles of a frequency inside a term, counted in the school's months. */
export function cyclesInTerm(frequency: string, from: string, to: string, kind: CalendarKind): number {
  const a = monthOf(from, kind)
  const b = monthOf(to, kind)
  const months = Math.max(1, (b.year - a.year) * 12 + (b.month - a.month) + 1)
  if (frequency === 'monthly') return months
  if (frequency === 'quarterly') return Math.ceil(months / 3)
  return 1
}

const fits = (fee: FeeStructure, grade: string | undefined): boolean => !fee.gradeLevels?.length || !grade || fee.gradeLevels.includes(grade)

/**
 * What Fee Structures would bill each child for the covered fee types over
 * the term: the rate times the cycles in the term; once-a-year and once-ever
 * fees once, unless `billedOnce` says the child already has it. An estimate
 * until the server answers it (edforge#1488).
 */
export function standardForTerm(
  structures: readonly FeeStructure[],
  students: readonly { studentId: string; grade?: string }[],
  feeTypes: readonly string[],
  from: string,
  to: string,
  kind: CalendarKind,
  billedOnce: (studentId: string, feeStructureId: string) => boolean = () => false,
): StandardForTerm {
  const active = structures.filter((f) => f.isActive !== false)
  const taxed = feeTypes.filter((t) => active.some((f) => f.feeType === t && (f.taxRate ?? 0) > 0))
  const kids = students.map((s) => {
    const lines: StandardLine[] = []
    for (const type of feeTypes) {
      if (taxed.includes(type)) continue
      const matching = active.filter((f) => f.feeType === type && fits(f, s.grade)).sort((x, y) => x.amount - y.amount)
      const fee = matching[0]
      if (!fee) continue
      const once = fee.frequency === 'annual' || fee.frequency === 'one_time'
      if (once && billedOnce(s.studentId, fee.id)) continue
      const cycles = cyclesInTerm(fee.frequency, from, to, kind)
      lines.push({ feeType: type, feeStructureId: fee.id, name: fee.name, rate: fee.amount, frequency: fee.frequency, cycles, amount: roundMoney(fee.amount * cycles), several: matching.length > 1 })
    }
    return { studentId: s.studentId, lines, total: roundMoney(lines.reduce((n, l) => n + l.amount, 0)) }
  })
  return { students: kids, total: roundMoney(kids.reduce((n, k) => n + k.total, 0)), taxed }
}

export interface Concession {
  /** Standard minus agreed; negative when the agreement costs more than standard. */
  off: number
  /** Whole percent of standard; null when there is no standard to compare with. */
  percent: number | null
}

export function concession(agreed: number, standard: number): Concession {
  if (!(standard > 0)) return { off: 0, percent: null }
  const off = roundMoney(standard - agreed)
  return { off, percent: Math.round((off / standard) * 100) }
}

// ── Ending an agreement ─────────────────────────────────────────────────────

export interface OpenDebt {
  invoiceId: string
  invoiceNumber: string
  studentId?: string
  amount: number
  daysLate: number
}

export interface PaidAhead {
  studentId: string
  /** The part of what the child paid that covers days after the end. */
  amount: number
}

export interface Settlement {
  owed: OpenDebt[]
  owedTotal: number
  drafts: { invoiceId: string; invoiceNumber: string }[]
  paidAhead: PaidAhead[]
  paidAheadTotal: number
  /** "Made by mistake" is only true while it has priced no invoice. */
  mistakeAllowed: boolean
  /** Nothing owed and no drafts: it can end once the paid-ahead choice is made. */
  settled: boolean
}

/**
 * What ending the agreement on `endsOn` (inclusive last day; null = its own
 * end) leaves to settle: debt on the invoices it priced, drafts priced under
 * it, and money paid beyond the cost of the days used (the share pro-rata by
 * days of the term).
 */
export function settlement(detail: Pick<AgreementDetail, 'effectiveFrom' | 'effectiveTo' | 'relatedInvoices' | 'students'>, endsOn: string | null, today: string): Settlement {
  const invoices = detail.relatedInvoices ?? []
  const billed = invoices.filter((i) => i.status !== 'draft' && i.status !== 'cancelled')
  const owed = billed
    .filter((i) => (i.amountDue ?? 0) > 0)
    .map((i) => ({ invoiceId: i.invoiceId, invoiceNumber: i.invoiceNumber, studentId: i.studentId, amount: roundMoney(i.amountDue ?? 0), daysLate: i.isOverdue && i.dueDate ? Math.max(0, daysPastDue(i.dueDate, today)) : 0 }))
  const drafts = invoices.filter((i) => i.status === 'draft').map((i) => ({ invoiceId: i.invoiceId, invoiceNumber: i.invoiceNumber }))
  const end = endsOn ?? detail.effectiveTo
  const termDays = daysInclusive(detail.effectiveFrom, detail.effectiveTo)
  const after = end >= detail.effectiveTo ? 0 : Math.max(0, termDays - daysInclusive(detail.effectiveFrom, end))
  const paidAhead = (detail.students ?? [])
    .map((s) => {
      const p = s.progress
      if (!p || after === 0) return { studentId: s.studentId, amount: 0 }
      // Paid ahead is what was paid beyond the cost of the days used, so a child who paid part
      // of their share gets back only what went past the days they attended.
      const used = (p.allocation * (termDays - after)) / termDays
      return { studentId: s.studentId, amount: roundMoney(Math.max(0, p.paid - used)) }
    })
    .filter((x) => x.amount > 0)
  const owedTotal = roundMoney(owed.reduce((n, o) => n + o.amount, 0))
  return {
    owed,
    owedTotal,
    drafts,
    paidAhead,
    paidAheadTotal: roundMoney(paidAhead.reduce((n, p) => n + p.amount, 0)),
    mistakeAllowed: billed.length === 0,
    settled: owedTotal === 0 && drafts.length === 0,
  }
}
