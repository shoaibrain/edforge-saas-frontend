/**
 * The fee catalog as a price list: what a fee costs a family over a year,
 * what a year at school costs in each grade, what each fee billed, and where a
 * fee stands (in use, never billed, retired, a test record, a copy).
 *
 * A fee's versions (a price change makes a new one, `versionParentId` = the
 * first) are one fee here; copies (the same fee made more than once) collapse
 * by `catalogKey` like Bill students does.
 */
import type { FeeStructure, FeeType } from '@edforge/types'
import { roundMoney } from '../../utils/amount'
import { catalogKey } from '../../components/billing/generate-invoice/catalog'
import { looksLikeTest } from './signals'

export const BILLS_A_YEAR: Record<FeeStructure['frequency'], number> = { monthly: 12, quarterly: 4, annual: 1, one_time: 1 }

/** Fees a family takes up by choice or by order; never part of what "every child" pays. */
const CHOSEN: ReadonlySet<FeeType> = new Set(['transport', 'hostel', 'uniform'])

export type CatalogGroup = 'tuition' | 'admission' | 'exam' | 'transport' | 'other'

export function feeGroupOf(fee: Pick<FeeStructure, 'feeType'>): CatalogGroup {
  const t = fee.feeType
  return t === 'tuition' || t === 'admission' || t === 'exam' || t === 'transport' ? t : 'other'
}

export function familyOf(fee: Pick<FeeStructure, 'id' | 'versionParentId'>): string {
  return fee.versionParentId ?? fee.id
}

/** One bill of this fee, tax included. */
export function perBill(fee: Pick<FeeStructure, 'amount' | 'taxType' | 'taxRate'>): number {
  const tax = fee.taxType && fee.taxType !== 'none' ? Number(fee.taxRate) || 0 : 0
  return roundMoney((Number(fee.amount) || 0) * (1 + tax / 100))
}

/** What one child pays for this fee over a year, tax included. One-time fees count once. */
export function yearlyOf(fee: Pick<FeeStructure, 'amount' | 'taxType' | 'taxRate' | 'frequency'>): number {
  return roundMoney(perBill(fee) * (BILLS_A_YEAR[fee.frequency] ?? 1))
}

export function appliesToGrade(fee: Pick<FeeStructure, 'gradeLevels'>, grade: string): boolean {
  return !fee.gradeLevels?.length || fee.gradeLevels.includes(grade)
}

/** Paid by every child of the grades it covers: recurring, not chosen, not only for new admissions. */
export function everyChildPays(fee: Pick<FeeStructure, 'frequency' | 'feeType' | 'enrollmentTypes'>): boolean {
  if (fee.frequency === 'one_time' || CHOSEN.has(fee.feeType)) return false
  return !fee.enrollmentTypes?.length
}

export interface GradeCost {
  grade: string
  tuition: number
  exam: number
  other: number
  total: number
}

/** What a year at school costs in each grade, from the fees in use that every child pays. */
export function costByGrade(fees: readonly FeeStructure[], grades: readonly string[]): GradeCost[] {
  const paid = fees.filter(everyChildPays)
  return grades.map((grade) => {
    const out = { grade, tuition: 0, exam: 0, other: 0, total: 0 }
    for (const fee of paid) {
      if (!appliesToGrade(fee, grade)) continue
      const y = yearlyOf(fee)
      const g = feeGroupOf(fee)
      if (g === 'tuition') out.tuition += y
      else if (g === 'exam') out.exam += y
      else out.other += y
    }
    out.tuition = roundMoney(out.tuition)
    out.exam = roundMoney(out.exam)
    out.other = roundMoney(out.other)
    out.total = roundMoney(out.tuition + out.exam + out.other)
    return out
  })
}

export type SheetPer = 'year' | 'term' | 'month'
const PARTS: Record<SheetPer, number> = { year: 1, term: 3, month: 12 }

/**
 * A price sheet cell: the fee for one child of the grade per year, term or
 * month. Recurring fees split evenly; yearly and one-off fees are never
 * divided (a 600 library fee is "600 a year", not "50 a month").
 */
export function sheetCell(fee: FeeStructure, grade: string, per: SheetPer): { amount: number; whole: boolean } | null {
  if (!appliesToGrade(fee, grade)) return null
  const yearly = yearlyOf(fee)
  const recurring = fee.frequency === 'monthly' || fee.frequency === 'quarterly'
  if (per === 'year' || !recurring) return { amount: yearly, whole: per !== 'year' }
  return { amount: roundMoney(yearly / PARTS[per]), whole: false }
}

export interface UsageLine {
  feeStructureId?: string
  total: number
}
export interface UsageInvoice {
  id: string
  studentId?: string | null
  status: string
  grandTotal: number
  amountPaid: number
  lineItems?: readonly UsageLine[]
}

export interface FeeUsage {
  billed: number
  /** Each invoice's paid share applied to its lines: an estimate until the server allocates (edforge#1511). */
  paid: number
  invoices: number
  students: number
  drafts: number
  draftTotal: number
}

const emptyUsage = (): FeeUsage => ({ billed: 0, paid: 0, invoices: 0, students: 0, drafts: 0, draftTotal: 0 })

/** What each fee family billed in these invoices, keyed by `familyOf`. Cancelled invoices count nowhere. */
export function usageByFamily(invoices: readonly UsageInvoice[], fees: readonly FeeStructure[]): Map<string, FeeUsage> {
  const rootOf = new Map(fees.map((f) => [f.id, familyOf(f)]))
  const acc = new Map<string, FeeUsage & { inv: Set<string>; kids: Set<string>; draftInv: Set<string> }>()
  for (const inv of invoices) {
    if (inv.status === 'cancelled') continue
    const share = inv.grandTotal > 0 ? Math.min(1, inv.amountPaid / inv.grandTotal) : 0
    for (const line of inv.lineItems ?? []) {
      if (!line.feeStructureId) continue
      const root = rootOf.get(line.feeStructureId) ?? line.feeStructureId
      let u = acc.get(root)
      if (!u) {
        u = { ...emptyUsage(), inv: new Set(), kids: new Set(), draftInv: new Set() }
        acc.set(root, u)
      }
      if (inv.status === 'draft') {
        u.draftInv.add(inv.id)
        u.draftTotal += line.total
        continue
      }
      u.billed += line.total
      u.paid += line.total * share
      u.inv.add(inv.id)
      if (inv.studentId) u.kids.add(inv.studentId)
    }
  }
  const out = new Map<string, FeeUsage>()
  for (const [root, u] of acc) {
    out.set(root, { billed: roundMoney(u.billed), paid: roundMoney(u.paid), invoices: u.inv.size, students: u.kids.size, drafts: u.draftInv.size, draftTotal: roundMoney(u.draftTotal) })
  }
  return out
}

export type FeeStanding = 'in_use' | 'never_billed' | 'retired' | 'test'

export interface CatalogEntry {
  key: string
  /** The version a new bill uses: the active one when there is one. */
  fee: FeeStructure
  /** Every structure behind this row: copies and their earlier versions. */
  members: FeeStructure[]
  copies: number
  versions: FeeStructure[]
  standing: FeeStanding
  usage: FeeUsage
}

/**
 * One row per distinct fee of a year. Versions of a fee fold into their active
 * version (an earlier price is history, not a row); copies fold by
 * `catalogKey`. A fee with no active version is retired; a test-looking name
 * is a test record whatever it billed.
 */
export function catalogEntries(fees: readonly FeeStructure[], usage: ReadonlyMap<string, FeeUsage>): CatalogEntry[] {
  const families = new Map<string, FeeStructure[]>()
  for (const f of fees) {
    const root = familyOf(f)
    families.set(root, [...(families.get(root) ?? []), f])
  }
  const byKey = new Map<string, { fee: FeeStructure; members: FeeStructure[]; roots: Set<string> }>()
  for (const [root, members] of families) {
    const sorted = [...members].sort((a, b) => (b.version ?? 1) - (a.version ?? 1) || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
    const head = sorted.find((m) => m.isActive) ?? sorted[0]
    const key = `${head.isActive ? 'on' : 'off'}|${catalogKey(head)}`
    const hit = byKey.get(key)
    if (hit) {
      hit.members.push(...members)
      hit.roots.add(root)
      if ((head.createdAt ?? '') < (hit.fee.createdAt ?? '')) hit.fee = head
    } else byKey.set(key, { fee: head, members: [...members], roots: new Set([root]) })
  }
  return [...byKey.entries()].map(([key, e]) => {
    const u = [...e.roots].reduce<FeeUsage>((n, r) => {
      const x = usage.get(r)
      if (!x) return n
      return { billed: n.billed + x.billed, paid: n.paid + x.paid, invoices: n.invoices + x.invoices, students: n.students + x.students, drafts: n.drafts + x.drafts, draftTotal: n.draftTotal + x.draftTotal }
    }, emptyUsage())
    const versions = e.members.filter((m) => familyOf(m) === familyOf(e.fee)).sort((a, b) => (b.version ?? 1) - (a.version ?? 1))
    const standing: FeeStanding = looksLikeTest(e.fee.name) || looksLikeTest(e.fee.description) ? 'test' : !e.fee.isActive ? 'retired' : u.billed > 0 || u.drafts > 0 ? 'in_use' : 'never_billed'
    return { key, fee: e.fee, members: e.members, copies: e.roots.size, versions, standing, usage: { ...u, billed: roundMoney(u.billed), paid: roundMoney(u.paid), draftTotal: roundMoney(u.draftTotal) } }
  })
}

/** Grades of the school that no tuition fee in use covers. */
export function gradesWithoutTuition(entries: readonly CatalogEntry[], grades: readonly string[]): string[] {
  const tuition = entries.filter((e) => e.fee.isActive && e.standing !== 'test' && e.fee.feeType === 'tuition').map((e) => e.fee)
  return grades.filter((g) => !tuition.some((f) => appliesToGrade(f, g)))
}

/**
 * A fee's versions newest first. The server raises `version` on every edit,
 * not only on a price change, so the number shown is the place in this list.
 */
export function priceHistory<F extends Pick<FeeStructure, 'id' | 'version' | 'createdAt'>>(versions: readonly F[]): (F & { n: number })[] {
  const sorted = [...versions].sort((a, b) => (b.version ?? 0) - (a.version ?? 0) || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
  return sorted.map((v, i) => ({ ...v, n: sorted.length - i }))
}
