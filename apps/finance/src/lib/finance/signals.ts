/**
 * Things worth a second look. Each is a "may be", shown and filterable,
 * never blocking: only a person cancels an invoice or voids a payment.
 */
import { normalisePeriodKey } from './periods'

export interface InvoiceForSignals {
  id: string
  studentId: string
  status: string
  billingPeriod?: string | null
  lineItems?: readonly { feeStructureId: string }[]
}

/**
 * Invoices that carry the same fee for the same student and billing period
 * as another non-cancelled invoice. Returns invoice id → the ids it repeats.
 */
export function sameFeeTwice(invoices: readonly InvoiceForSignals[]): Map<string, string[]> {
  const groups = new Map<string, string[]>()
  for (const inv of invoices) {
    if (inv.status === 'cancelled') continue
    const period = normalisePeriodKey(inv.billingPeriod ?? '')
    const fees = new Set((inv.lineItems ?? []).map((l) => l.feeStructureId).filter(Boolean))
    for (const fee of fees) {
      const key = `${inv.studentId}|${period}|${fee}`
      const list = groups.get(key) ?? []
      list.push(inv.id)
      groups.set(key, list)
    }
  }
  const out = new Map<string, string[]>()
  for (const ids of groups.values()) {
    if (ids.length < 2) continue
    for (const id of ids) {
      const others = new Set(out.get(id) ?? [])
      for (const other of ids) if (other !== id) others.add(other)
      out.set(id, [...others])
    }
  }
  return out
}

export interface PaymentForSignals {
  id: string
  amount: number
  status: string
  paidAt: string | null
  createdAt: string
  invoiceId?: string | null
  applications?: readonly { targetType: string; invoiceId?: string }[]
  metadata?: Record<string, unknown>
}

function invoiceIdsOf(p: PaymentForSignals): string[] {
  const fromApps = (p.applications ?? []).filter((a) => a.targetType === 'invoice' && a.invoiceId).map((a) => a.invoiceId as string)
  if (fromApps.length) return fromApps
  return p.invoiceId ? [p.invoiceId] : []
}

/** Money the school no longer holds (voided, cancelled, fully refunded, failed) is never one of a pair. */
const voided = (p: PaymentForSignals) => p.status !== 'completed' && p.status !== 'partially_refunded'

/** Pairs of payments on the same invoice for the same amount within `minutes`, neither voided. Payment id → its twin's id. */
export function samePaymentTwice(payments: readonly PaymentForSignals[], minutes = 15): Map<string, string> {
  const out = new Map<string, string>()
  // Recorded within minutes of each other: the moment of recording, not the (often date-only) paid day.
  const at = (p: PaymentForSignals) => Date.parse(p.createdAt) || Date.parse(p.paidAt ?? '') || 0
  const buckets = new Map<string, PaymentForSignals[]>()
  for (const p of payments) {
    if (voided(p)) continue
    for (const invoiceId of invoiceIdsOf(p)) {
      const key = `${invoiceId}|${p.amount}`
      const list = buckets.get(key) ?? []
      list.push(p)
      buckets.set(key, list)
    }
  }
  for (const list of buckets.values()) {
    const sorted = [...list].sort((a, b) => at(a) - at(b))
    for (let i = 1; i < sorted.length; i++) {
      const a = sorted[i - 1]
      const b = sorted[i]
      if (!a || !b || a.id === b.id || at(b) - at(a) > minutes * 60_000) continue
      if (!out.has(a.id)) out.set(a.id, b.id)
      if (!out.has(b.id)) out.set(b.id, a.id)
    }
  }
  return out
}

const TEST_WORDS = /\b(test|tests|testing|probe|smoke|demo|sample|dummy)\b/i
const TEST_PATTERNS = [/^zz\b/i, /\bimport_\d+/i, /#[a-z0-9]{5,}$/i]

/** A name (student, fee) that looks like trial data. Only a hint: the school clears it per record. */
export function looksLikeTest(name: string | null | undefined): boolean {
  if (!name) return false
  return TEST_WORDS.test(name) || TEST_PATTERNS.some((re) => re.test(name.trim()))
}
