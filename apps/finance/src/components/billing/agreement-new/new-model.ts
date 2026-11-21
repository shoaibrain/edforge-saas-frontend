/**
 * New agreement, as figures: the terms it can run for, what standard fees
 * would bill each child over that term (an estimate until edforge#1488), the
 * agreed price split across the children, and the name it suggests.
 * The request itself is built by wizard-types' buildCreateDto, so it stays
 * today's CreateAgreementDto.
 */
import type { FeeStructure } from '@edforge/types'
import { AGREEMENT_MAX_TERM_DAYS } from '@aibrains/shared-types'
import { concession, daysInclusive, standardForTerm, type CalendarKind, type StandardForTerm } from '../../../lib/finance'
import { roundMoney } from '../../../utils/amount'
import { splitEvenly } from '../agreements/fee-rates'
import { cellKey, parseAmount, suggestTitle, type WizardMember, type WizardState } from '../agreements/wizard-types'

export type SplitMode = 'standard' | 'equal' | 'hand'

export interface TermChoice {
  id: string
  from: string
  to: string
  /** Rest of the year, the whole year, or one of its terms. */
  kind: 'rest' | 'year' | 'term'
  name: string
}

interface YearLike { name: string; startDate: string; endDate: string }
interface TermLike { id: string; name: string; startDate: string; endDate: string }

/** The year from today, the whole year, and each term not yet over; none longer than the server allows. */
export function termChoices(year: YearLike | undefined, terms: readonly TermLike[], today: string): TermChoice[] {
  if (!year) return []
  const start = year.startDate.slice(0, 10)
  const end = year.endDate.slice(0, 10)
  const out: TermChoice[] = []
  if (today > start && today < end) out.push({ id: 'rest', from: today, to: end, kind: 'rest', name: year.name })
  if (end >= today) out.push({ id: 'year', from: start, to: end, kind: 'year', name: year.name })
  for (const t of terms) if (t.endDate >= today) out.push({ id: `term:${t.id}`, from: t.startDate, to: t.endDate, kind: 'term', name: t.name })
  return out.filter((c) => c.from < c.to && daysInclusive(c.from, c.to) <= AGREEMENT_MAX_TERM_DAYS)
}

/** Shares of a family total: in proportion to each child's standard, equally, or as typed. */
export function splitTotal(total: number, standards: readonly number[], mode: Exclude<SplitMode, 'hand'>): number[] {
  if (!(total > 0) || standards.length === 0) return standards.map(() => 0)
  const sum = standards.reduce((n, s) => n + s, 0)
  if (mode === 'equal' || !(sum > 0)) return splitEvenly(total, standards.length)
  const raw = standards.map((s) => Math.floor(((total * s) / sum) * 100) / 100)
  const rest = roundMoney(total - raw.reduce((n, r) => n + r, 0))
  // The paisa left by rounding down go to the child with the largest standard.
  const big = standards.indexOf(Math.max(...standards))
  raw[big] = roundMoney(raw[big] + rest)
  return raw
}

export interface ChildPrice {
  studentId: string
  standard: number
  agreed: number
  off: number
  percent: number | null
  /** No standard fee of the covered types fits this child. */
  noStandard: boolean
}

export interface PriceView {
  standard: StandardForTerm
  children: ChildPrice[]
  standardTotal: number
  agreedTotal: number
  off: number
  percent: number | null
}

export function priceView(state: WizardState, structures: readonly FeeStructure[], kind: CalendarKind): PriceView {
  const dated = !!state.effectiveFrom && !!state.effectiveTo && state.effectiveFrom < state.effectiveTo
  const standard = dated
    ? standardForTerm(structures, state.members.map((m) => ({ studentId: m.studentId, grade: m.gradeLevel })), state.coveredFeeTypes, state.effectiveFrom, state.effectiveTo, kind)
    : { students: state.members.map((m) => ({ studentId: m.studentId, lines: [], total: 0 })), total: 0, taxed: [] }
  const fixed = state.agreementType === 'fixed_total'
  const children = state.members.map((m) => {
    const std = standard.students.find((s) => s.studentId === m.studentId)
    const agreed = fixed
      ? parseAmount(state.allocation[m.studentId])
      : roundMoney(state.coveredFeeTypes.reduce((n, ft) => n + parseAmount(state.cells[cellKey(m.studentId, ft)]), 0))
    const c = concession(agreed, std?.total ?? 0)
    return { studentId: m.studentId, standard: std?.total ?? 0, agreed, off: c.off, percent: c.percent, noStandard: dated && (std?.lines.length ?? 0) === 0 }
  })
  const agreedTotal = fixed ? parseAmount(state.totalAmount) : roundMoney(children.reduce((n, c) => n + c.agreed, 0))
  const c = concession(agreedTotal, standard.total)
  return { standard, children, standardTotal: standard.total, agreedTotal, off: c.off, percent: c.percent }
}

/** "Chaudhary siblings 2083" when the children share a surname; otherwise the family or the one child. */
export function nameFor(members: readonly WizardMember[], yearName?: string, familyName?: string): string {
  if (members.length >= 2) {
    const surnames = new Set(members.map((m) => m.studentName.trim().split(/\s+/).slice(1).pop()?.toLowerCase() ?? ''))
    const surname = members[0].studentName.trim().split(/\s+/).slice(1).pop()
    if (surname && surnames.size === 1) return [`${surname} siblings`, yearName].filter(Boolean).join(' ')
  }
  return suggestTitle([...members], yearName, familyName)
}
