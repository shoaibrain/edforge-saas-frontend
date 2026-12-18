/**
 * Review repeats, as pure rules: every student and fee billed more than once
 * in the year (the rule Needs you, the account and Bill students share), the
 * copy kept and what can happen to each other copy, and the band's counts.
 */
import type { Invoice } from '@edforge/types'
import type { StatusWordTone } from '@edforge/ui'
import { copyVerdicts, repeatedFees, type CopyHold } from '../../../lib/finance'
import { gradeOf } from '../invoices-month/invoice-view'

export interface RepeatCopy {
  invoice: Invoice
  kept: boolean
  /** Why the copy stays; absent for one that can be cancelled. The kept copy has none. */
  hold?: CopyHold
  otherFees: string[]
}

export interface RepeatPair {
  key: string
  studentId: string
  studentName: string
  grade?: string
  feeName: string
  /** The kept copy and the others, oldest first. */
  copies: RepeatCopy[]
  /** The other copies' amount for this fee. */
  extraAmount: number
}

export interface RepeatsReview {
  pairs: RepeatPair[]
  students: number
  /** Extra copies, each invoice once however many of its fees repeat. */
  extras: number
  /** Extra copies that can be cancelled, each once. */
  cancellable: Invoice[]
  held: Record<CopyHold, number>
  /** The repeated fees each extra copy carries, by invoice id. */
  copyFees: Map<string, string[]>
}

const at = (i: Invoice) => i.issuedDate ?? i.createdAt ?? ''

export function reviewRepeats(invoices: readonly Invoice[], onceFees: ReadonlySet<string>, approver: boolean): RepeatsReview {
  const byStudent = new Map<string, Invoice[]>()
  for (const inv of invoices) {
    if (!inv.studentId) continue
    const list = byStudent.get(inv.studentId) ?? []
    list.push(inv)
    byStudent.set(inv.studentId, list)
  }

  const pairs: RepeatPair[] = []
  const extras = new Map<string, { invoice: Invoice; hold?: CopyHold; fees: string[] }>()
  for (const [studentId, mine] of byStudent) {
    const byId = new Map(mine.map((i) => [i.id, i]))
    const repeats = repeatedFees(mine, onceFees)
    if (repeats.length === 0) continue
    const verdicts = copyVerdicts(repeats, approver)
    for (const r of repeats) {
      const kept = byId.get(r.keep.id)!
      const others = r.extras.map((e) => byId.get(e.id)!)
      const copies = [kept, ...others]
        .sort((a, b) => (at(a) === at(b) ? a.invoiceNumber.localeCompare(b.invoiceNumber) : at(a) < at(b) ? -1 : 1))
        .map((invoice): RepeatCopy => {
          if (invoice === kept) return { invoice, kept: true, otherFees: [] }
          const v = verdicts.get(invoice.id)!
          return { invoice, kept: false, hold: v.hold, otherFees: v.otherFees }
        })
      for (const invoice of others) {
        const fees = extras.get(invoice.id)?.fees ?? []
        extras.set(invoice.id, { invoice, hold: verdicts.get(invoice.id)!.hold, fees: [...fees, r.name] })
      }
      pairs.push({
        key: `${studentId}|${r.feeStructureId}|${kept.id}`,
        studentId,
        studentName: kept.studentName,
        grade: gradeOf(kept),
        feeName: r.name,
        copies,
        extraAmount: r.extraAmount,
      })
    }
  }

  const held: Record<CopyHold, number> = { paid: 0, otherFees: 0, approver: 0 }
  const cancellable: Invoice[] = []
  for (const { invoice, hold } of extras.values()) {
    if (hold) held[hold] += 1
    else cancellable.push(invoice)
  }
  return {
    pairs: pairs.sort((a, b) => a.studentName.localeCompare(b.studentName) || a.feeName.localeCompare(b.feeName)),
    students: new Set(pairs.map((p) => p.studentId)).size,
    extras: extras.size,
    cancellable,
    held,
    copyFees: new Map([...extras].map(([id, e]) => [id, e.fees])),
  }
}

/** The copies of a pair that can be cancelled. */
export function cancellableOf(pair: RepeatPair): Invoice[] {
  return pair.copies.filter((c) => !c.kept && !c.hold).map((c) => c.invoice)
}

/** What happens to one copy, in the words and tone its row shows. */
export function copyVerdict(c: RepeatCopy, k: (key: string, o?: Record<string, unknown>) => string): { tone: StatusWordTone; label: string; sub?: string } {
  if (c.kept) return { tone: 'success', label: k(c.invoice.amountPaid > 0 ? 'keptPaid' : 'keptOldest') }
  if (!c.hold) return { tone: 'danger', label: k('cancel') }
  if (c.hold === 'paid') return { tone: 'warning', label: k('holdPaid'), sub: k('holdPaidSub') }
  if (c.hold === 'otherFees') return { tone: 'warning', label: k('holdOtherFees', { fees: c.otherFees.map((f) => f || k('unnamed')).join(', ') }), sub: k('holdOtherFeesSub') }
  return { tone: 'warning', label: k('holdApprover'), sub: k('holdApproverSub') }
}
