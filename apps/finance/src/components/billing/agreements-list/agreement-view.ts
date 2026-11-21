/**
 * The Agreements page as pure view logic: each agreement's standing and term
 * on the school year, the chips and to-do counts, the band's figures, and the
 * rows a search, chip, flag, fee and sort leave. All of it from the whole
 * school's agreements through `lib/finance`, so band, chips and rows agree.
 */
import type { AgreementListItem } from '@edforge/types'
import { roundMoney } from '../../../utils/amount'
import { agreedTotal, standingOf, termOnYear, type AgreementStanding, type AgreementsSearch, type CalendarKind, type TermOnYear } from '../../../lib/finance'

export interface AgreementRow {
  agreement: AgreementListItem
  standing: AgreementStanding
  term: TermOnYear
  agreed: number
  billed: number
  collected: number
  outstanding: number
  /** In force and not billed in full yet. */
  toBill: number
  kids: { studentId: string; name: string }[]
}

export type AgreementChip = 'in_force' | 'draft' | 'ended' | 'all'
export type AgreementFlag = NonNullable<AgreementsSearch['flag']>

export interface AgreementsView {
  rows: AgreementRow[]
  all: AgreementRow[]
  chips: Record<AgreementChip, number>
  flags: Record<AgreementFlag, number>
  band: {
    agreements: number
    children: number
    families: number
    singles: number
    agreed: number
    billed: number
    collected: number
    outstanding: number
    notBilled: number
  }
}

export function rowOf(a: AgreementListItem, today: string, yearStart: string, calendar: CalendarKind): AgreementRow {
  const names = new Map((a.studentNames ?? []).map((s) => [s.studentId, s.name ?? '']))
  const agreed = agreedTotal(a.terms)
  const billed = a.figures?.billed ?? 0
  const standing = standingOf(a, today)
  return {
    agreement: a,
    standing,
    term: termOnYear(a.effectiveFrom, a.effectiveTo, yearStart, calendar, today),
    agreed,
    billed,
    collected: a.figures?.collected ?? 0,
    outstanding: a.figures?.outstanding ?? 0,
    toBill: standing.standing === 'in_force' || standing.standing === 'upcoming' ? roundMoney(Math.max(0, agreed - billed)) : 0,
    kids: a.studentIds.map((id) => ({ studentId: id, name: names.get(id) ?? '' })),
  }
}

const chipOf = (r: AgreementRow): Exclude<AgreementChip, 'all'> => (r.standing.standing === 'draft' ? 'draft' : r.standing.standing === 'ended' ? 'ended' : 'in_force')

export function flagHolds(r: AgreementRow, flag: AgreementFlag): boolean {
  if (flag === 'draft') return r.standing.standing === 'draft'
  if (flag === 'behind') return r.standing.behind && r.standing.standing !== 'ended'
  if (flag === 'not_billed') return r.standing.notBilledYet
  if (flag === 'ending') return r.standing.ending
  return r.standing.test
}

/** Every word of the query appears in the agreement's name, payer, phone or a child's name. */
export function matchesQuery(r: AgreementRow, q: string): boolean {
  const hay = [r.agreement.title, r.agreement.payer?.name, r.agreement.payer?.phone, ...r.kids.map((k) => k.name)].filter(Boolean).join(' ').toLowerCase()
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w))
}

const rank = (r: AgreementRow): number => (r.standing.behind && r.standing.standing !== 'ended' ? 0 : r.standing.notBilledYet ? 1 : r.standing.ending ? 2 : r.standing.standing === 'draft' ? 3 : r.standing.standing === 'ended' ? 5 : 4)

export function sortRows(rows: AgreementRow[], sort: AgreementsSearch['sort']): AgreementRow[] {
  const byTitle = (a: AgreementRow, b: AgreementRow) => a.agreement.title.localeCompare(b.agreement.title)
  const copy = [...rows]
  if (sort === 'owed') return copy.sort((a, b) => b.outstanding - a.outstanding || byTitle(a, b))
  if (sort === 'ends') return copy.sort((a, b) => (a.agreement.effectiveTo === b.agreement.effectiveTo ? byTitle(a, b) : a.agreement.effectiveTo < b.agreement.effectiveTo ? -1 : 1))
  if (sort === 'newest') return copy.sort((a, b) => (a.agreement.createdAt < b.agreement.createdAt ? 1 : a.agreement.createdAt > b.agreement.createdAt ? -1 : byTitle(a, b)))
  return copy.sort((a, b) => rank(a) - rank(b) || b.outstanding - a.outstanding || byTitle(a, b))
}

export function buildAgreementsView(args: { items: readonly AgreementListItem[]; search: AgreementsSearch; today: string; yearStart: string; calendar: CalendarKind }): AgreementsView {
  const { search } = args
  const all = args.items.map((a) => rowOf(a, args.today, args.yearStart, args.calendar))
  const chips: Record<AgreementChip, number> = { in_force: 0, draft: 0, ended: 0, all: all.length }
  for (const r of all) chips[chipOf(r)] += 1
  const flags = { draft: 0, behind: 0, not_billed: 0, ending: 0, test: 0 } as Record<AgreementFlag, number>
  for (const r of all) for (const f of Object.keys(flags) as AgreementFlag[]) if (flagHolds(r, f)) flags[f] += 1

  const inForce = all.filter((r) => r.standing.standing === 'in_force' || r.standing.standing === 'upcoming')
  const sum = (pick: (r: AgreementRow) => number) => roundMoney(inForce.reduce((n, r) => n + pick(r), 0))
  const band = {
    agreements: inForce.length,
    children: new Set(inForce.flatMap((r) => r.kids.map((k) => k.studentId))).size,
    families: inForce.filter((r) => r.kids.length > 1).length,
    singles: inForce.filter((r) => r.kids.length === 1).length,
    agreed: sum((r) => r.agreed),
    billed: sum((r) => r.billed),
    collected: sum((r) => r.collected),
    outstanding: sum((r) => r.outstanding),
    notBilled: sum((r) => r.toBill),
  }

  const q = search.q?.trim()
  const chip: AgreementChip = search.chip ?? 'in_force'
  // A search or a to-do flag looks across every standing; the chips narrow a plain list.
  const scoped = all.filter((r) => {
    if (q) return matchesQuery(r, q)
    if (search.flag) return flagHolds(r, search.flag)
    return chip === 'all' || chipOf(r) === chip
  })
  const fee = search.fee
  const rows = sortRows(fee ? scoped.filter((r) => r.agreement.coveredFeeTypes.includes(fee)) : scoped, search.sort)
  return { rows, all, chips, flags, band }
}
