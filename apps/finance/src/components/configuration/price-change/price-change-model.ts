/**
 * Change price, as rules: the months a new price can start from, whether the
 * server can honour that start today, and what changes for families.
 *
 * Today a price change makes version 2 at once and billing doesn't read
 * effective dates (edforge#1512). So until that lands only "from the next
 * bill" is sent, and only while nothing of this fee is billed for that month
 * or later; any later month is a stub. Invoices already issued keep their
 * price either way.
 */
import type { Agreement, FeeStructure } from '@edforge/types'
import { familyOf, perBill } from '../../../lib/finance'
import { roundMoney } from '../../../utils/amount'

export interface PriceInvoice {
  id: string
  studentId?: string | null
  status: string
  issuedDate?: string | null
  grandTotal: number
  lineItems?: readonly { feeStructureId?: string; total: number }[]
}

export interface StartOption {
  /** 0–11 in the school year. */
  index: number
  /** The month's first day (ISO). */
  day: string
  /** The next month: the only start the server can honour today. */
  next: boolean
}

/** The months still to come this year, the next one first; at most four. */
export function startOptions(monthStarts: readonly string[], today: string): StartOption[] {
  const out: StartOption[] = []
  monthStarts.forEach((day, index) => {
    if (day > today && out.length < 4) out.push({ index, day, next: out.length === 0 })
  })
  return out
}

function familyIds(fee: FeeStructure, fees: readonly FeeStructure[]): Set<string> {
  const root = familyOf(fee)
  return new Set(fees.filter((f) => familyOf(f) === root).map((f) => f.id).concat(fee.id))
}

const carries = (inv: PriceInvoice, ids: Set<string>) => (inv.lineItems ?? []).some((l) => !!l.feeStructureId && ids.has(l.feeStructureId))

export interface PriceEffect {
  /** Issued invoices of this fee: they keep their price. */
  issued: number
  /** Drafts still at the old price. */
  drafts: number
  draftTotal: number
  /** Children billed this fee this year. */
  children: number
  /** Children whose agreement covers this fee type: they keep their agreed amount. */
  onAgreement: number
  /** Bills of this fee left this year from the start month. */
  billsLeft: number
  /** Per bill, tax included. */
  before: number
  after: number
  /** About what the year brings in more (or less) from the start month. */
  extra: number
  percent: number
  /** Invoices already made for the start month or later: the change can't be "from" then today. */
  billedAhead: number
}

export function priceEffect(input: {
  fee: FeeStructure
  fees: readonly FeeStructure[]
  invoices: readonly PriceInvoice[]
  agreements: readonly Pick<Agreement, 'status' | 'coveredFeeTypes' | 'studentIds' | 'effectiveFrom' | 'effectiveTo'>[]
  newAmount: number
  start: StartOption | undefined
  today: string
}): PriceEffect {
  const { fee, invoices, newAmount, start, today } = input
  const ids = familyIds(fee, input.fees)
  const mine = invoices.filter((i) => i.status !== 'cancelled' && carries(i, ids))
  const issued = mine.filter((i) => i.status !== 'draft')
  const drafts = mine.filter((i) => i.status === 'draft')
  const kids = new Set(issued.map((i) => i.studentId).filter((s): s is string => !!s))
  const covering = input.agreements.filter((a) => a.status === 'active' && a.effectiveFrom <= today && a.effectiveTo >= today && a.coveredFeeTypes.includes(fee.feeType))
  const onAgreement = new Set(covering.flatMap((a) => a.studentIds)).size
  const months = fee.frequency === 'monthly' ? 12 : fee.frequency === 'quarterly' ? 4 : 1
  const billsLeft = !start ? 0 : fee.frequency === 'monthly' ? 12 - start.index : fee.frequency === 'quarterly' ? [0, 3, 6, 9].filter((m) => m >= start.index).length : start.index === 0 ? 1 : 0
  const before = perBill(fee)
  const after = perBill({ ...fee, amount: newAmount })
  const billedAhead = start ? issued.filter((i) => (i.issuedDate ?? '') >= start.day).length : 0
  return {
    issued: issued.length,
    drafts: drafts.length,
    draftTotal: roundMoney(drafts.reduce((n, i) => n + (i.lineItems ?? []).filter((l) => l.feeStructureId && ids.has(l.feeStructureId)).reduce((m, l) => m + l.total, 0), 0)),
    children: kids.size,
    onAgreement,
    billsLeft: Math.min(billsLeft, months),
    before,
    after,
    extra: roundMoney((after - before) * Math.min(billsLeft, months) * Math.max(0, kids.size - onAgreement)),
    percent: before > 0 ? Math.round(((after - before) / before) * 1000) / 10 : 0,
    billedAhead,
  }
}

export type PriceBlock = 'amount' | 'same' | 'reason' | 'later' | 'billedAhead' | 'inactive'

/** Why the change can't be sent now, or null. "later" and "billedAhead" wait on edforge#1512. */
export function priceBlock(input: { fee: FeeStructure; newAmount: number; reason: string; start: StartOption | undefined; effect: PriceEffect }): PriceBlock | null {
  if (!input.fee.isActive) return 'inactive'
  if (!(input.newAmount > 0) || input.newAmount > 10_000_000 || Math.round(input.newAmount * 100) !== input.newAmount * 100) return 'amount'
  if (input.newAmount === input.fee.amount) return 'same'
  if (input.reason.trim().length < 5) return 'reason'
  if (!input.start || !input.start.next) return 'later'
  if (input.effect.billedAhead > 0) return 'billedAhead'
  return null
}

/** The first day of each month of the school year, as ISO dates. */
export function monthStarts(months: readonly { year: number; month: number }[], kind: 'bs' | 'ad', toAd: (y: number, m: number, d: number) => string): string[] {
  return months.map((m) => {
    if (kind === 'bs') {
      try {
        return toAd(m.year, m.month, 1)
      } catch {
        // Outside the converter's range: the Gregorian month below.
      }
    }
    return `${m.year}-${String(m.month).padStart(2, '0')}-01`
  })
}
