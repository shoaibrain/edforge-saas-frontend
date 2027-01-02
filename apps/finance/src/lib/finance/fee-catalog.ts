/**
 * The fee catalog as a price list: what one bill of a fee comes to, what each
 * fee billed, and where it stands (in use, never billed, retired, a test
 * record, a copy).
 *
 * A fee's versions (a price change makes a new one, `versionParentId` = the
 * first) are one fee here; copies (the same fee made more than once) collapse
 * by `catalogKey` like Bill students does.
 */
import type { FeeStructure } from '@edforge/types'
import { roundMoney } from '../../utils/amount'
import { catalogKey } from '../../components/billing/generate-invoice/catalog'
import { looksLikeTest } from './signals'

export const BILLS_A_YEAR: Record<FeeStructure['frequency'], number> = { monthly: 12, quarterly: 4, annual: 1, one_time: 1 }

export function familyOf(fee: Pick<FeeStructure, 'id' | 'versionParentId'>): string {
  return fee.versionParentId ?? fee.id
}

/** One bill of this fee, tax included. */
export function perBill(fee: Pick<FeeStructure, 'amount' | 'taxType' | 'taxRate'>): number {
  const tax = fee.taxType && fee.taxType !== 'none' ? Number(fee.taxRate) || 0 : 0
  return roundMoney((Number(fee.amount) || 0) * (1 + tax / 100))
}

export function appliesToGrade(fee: Pick<FeeStructure, 'gradeLevels'>, grade: string): boolean {
  return !fee.gradeLevels?.length || fee.gradeLevels.includes(grade)
}

/** One fee family's year, as `GET …/fee-structures/usage` sends it (`feeStructureUsageItemSchema`). */
export interface FeeUsageItem {
  familyId: string
  feeStructureIds: readonly string[]
  invoices: number
  students: number
  billed: number
  paid: number
  drafts: number
  draftTotal: number
  /** Active agreements today covering the fee's type; absent when agreements could not be read. */
  agreements?: number
  neverBilled: boolean
}

export interface FeeUsage {
  billed: number
  /** Each invoice's paid amount spread over its lines by the server: an estimate per fee. */
  paid: number
  invoices: number
  students: number
  drafts: number
  draftTotal: number
  /** Agreements in force that bill this fee's type instead; undefined when the server could not say. */
  agreements?: number
}

const emptyUsage = (): FeeUsage => ({ billed: 0, paid: 0, invoices: 0, students: 0, drafts: 0, draftTotal: 0 })

/** The server's usage items, reachable from every fee structure id each one covers (versions, copies, a replaced fee). */
export function usageById(items: readonly FeeUsageItem[]): Map<string, FeeUsageItem> {
  const out = new Map<string, FeeUsageItem>()
  for (const item of items) for (const id of [item.familyId, ...(item.feeStructureIds ?? [])]) if (id) out.set(id, item)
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
  /** What it billed this year; null when the server's usage is not in, so nothing is said about it. */
  usage: FeeUsage | null
}

/**
 * One row per distinct fee of a year. Versions of a fee fold into their active
 * version (an earlier price is history, not a row); copies fold by
 * `catalogKey`. A fee with no active version is retired; a test-looking name
 * is a test record whatever it billed. `usage` is the server's (usageById);
 * without it a fee is never called never billed.
 */
export function catalogEntries(fees: readonly FeeStructure[], usage: ReadonlyMap<string, FeeUsageItem> | null): CatalogEntry[] {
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
    // Each server family once, however many of its ids (and copies) this row holds.
    const items = usage ? [...new Set(e.members.map((m) => usage.get(m.id) ?? usage.get(familyOf(m))).filter((x): x is FeeUsageItem => !!x))] : []
    const unknownAgreements = items.length === 0 || items.some((x) => x.agreements === undefined)
    const u: FeeUsage | null = usage && items.length > 0
      ? {
          ...items.reduce<FeeUsage>(
            (n, x) => ({ billed: n.billed + x.billed, paid: n.paid + x.paid, invoices: n.invoices + x.invoices, students: n.students + x.students, drafts: n.drafts + x.drafts, draftTotal: n.draftTotal + x.draftTotal }),
            emptyUsage(),
          ),
          agreements: unknownAgreements ? undefined : items.reduce((n, x) => n + (x.agreements ?? 0), 0),
        }
      : null
    const versions = e.members.filter((m) => familyOf(m) === familyOf(e.fee)).sort((a, b) => (b.version ?? 1) - (a.version ?? 1))
    // A fee the server does not list is never called never billed: only its `neverBilled` says so.
    const neverBilled = !!u && items.length > 0 && items.every((x) => x.neverBilled)
    const standing: FeeStanding = looksLikeTest(e.fee.name) || looksLikeTest(e.fee.description) ? 'test' : !e.fee.isActive ? 'retired' : neverBilled ? 'never_billed' : 'in_use'
    return { key, fee: e.fee, members: e.members, copies: e.roots.size, versions, standing, usage: u && { ...u, billed: roundMoney(u.billed), paid: roundMoney(u.paid), draftTotal: roundMoney(u.draftTotal) } }
  })
}
