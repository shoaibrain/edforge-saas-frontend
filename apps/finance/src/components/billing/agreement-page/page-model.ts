/**
 * The agreement page's own arithmetic: what the standard fees it replaces
 * would cost each child over its term (an estimate until edforge#1488), how
 * to read and then pick the payments that landed on the invoices it priced,
 * and the next steps.
 */
import { schoolDayOf } from '@edforge/date-utils'
import type { AgreementDetail, FeeStructure, Payment } from '@edforge/types'
import { readPaymentTargets } from '@edforge/types'
import { roundMoney } from '../../../utils/amount'
import { concession, isVoided, sharesOf, standardForTerm, type CalendarKind, type Concession, type StandardLine } from '../../../lib/finance'

export interface ChildStandard {
  studentId: string
  name: string
  grade?: string
  studentNumber?: string
  share: number
  standard: number
  off: Concession
  lines: StandardLine[]
  paid: number
  owed: number
  billed: number
}

export interface PageStandard {
  children: ChildStandard[]
  standard: number
  agreed: number
  off: Concession
  /** Some child had no standard fee for a covered type, or more than one route. */
  partial: boolean
}

export function pageStandard(detail: AgreementDetail, structures: readonly FeeStructure[], calendar: CalendarKind): PageStandard {
  const students = detail.students ?? detail.studentIds.map((studentId) => ({ studentId, resolved: false }))
  const std = standardForTerm(
    structures,
    students.map((s) => ({ studentId: s.studentId, grade: 'gradeLevel' in s ? s.gradeLevel : undefined })),
    detail.coveredFeeTypes,
    detail.effectiveFrom,
    detail.effectiveTo,
    calendar,
  )
  const shares = sharesOf(detail.terms)
  const children = students.map((s) => {
    const own = std.students.find((x) => x.studentId === s.studentId)
    const share = shares.get(s.studentId) ?? 0
    const p = 'progress' in s ? s.progress : undefined
    return {
      studentId: s.studentId,
      name: ('name' in s && s.name) || '',
      grade: 'gradeLevel' in s ? s.gradeLevel : undefined,
      studentNumber: 'studentNumber' in s ? s.studentNumber : undefined,
      share,
      standard: own?.total ?? 0,
      off: concession(share, own?.total ?? 0),
      lines: own?.lines ?? [],
      paid: p?.paid ?? 0,
      owed: p?.outstanding ?? 0,
      billed: p?.billed ?? 0,
    }
  })
  const agreed = roundMoney(children.reduce((n, c) => n + c.share, 0))
  const partial = children.some((c) => c.lines.length < detail.coveredFeeTypes.length || c.lines.some((l) => l.several))
  return { children, standard: std.total, agreed, off: concession(agreed, std.total), partial }
}

export interface AgreementPayment {
  id: string
  receiptNumber?: string
  at: string
  amount: number
  method: string
  studentId?: string
}

/**
 * How to find the payments on the agreement's invoices without reading the
 * school's whole payment list: one payment-list search per billed child, by
 * student number, else name. The list has no studentId filter (a term may
 * match other children too; `paymentsOn` keeps only this agreement's
 * invoices). A term under two letters, or one starting RCP/INV, would not
 * search by student, so it is not used; such a child counts as `missing`.
 */
export function paymentSearchesOf(detail: AgreementDetail | undefined): { terms: string[]; missing: number } {
  const invoices = detail?.relatedInvoices ?? []
  if (!detail || invoices.length === 0) return { terms: [], missing: 0 }
  const billed = invoices.every((i) => i.studentId) ? invoices.map((i) => i.studentId!) : detail.studentIds
  const usable = (v: string | undefined) => {
    const term = v?.trim() ?? ''
    return [...term].length >= 2 && !/^(rcp|inv)/i.test(term) ? term : undefined
  }
  const terms = new Set<string>()
  let missing = 0
  for (const id of new Set(billed)) {
    const ref = detail.students?.find((s) => s.studentId === id)
    const term = usable(ref?.studentNumber) ?? usable(ref?.name)
    if (term) terms.add(term)
    else missing++
  }
  return { terms: [...terms], missing }
}

/** Payments that landed on the invoices the agreement priced, newest first; voided ones left out. */
export function paymentsOn(detail: AgreementDetail, payments: readonly Payment[]): AgreementPayment[] {
  const ids = new Set((detail.relatedInvoices ?? []).map((i) => i.invoiceId))
  const out: AgreementPayment[] = []
  for (const p of payments) {
    if (isVoided(p)) continue
    const targets = readPaymentTargets(p)
    const onAgreement = targets ? targets.filter((t) => t.kind === 'invoice' && ids.has(t.invoiceId)) : p.invoiceId && ids.has(p.invoiceId) ? [{ amount: p.amount, studentId: undefined }] : []
    if (onAgreement.length === 0) continue
    out.push({
      id: p.id,
      receiptNumber: p.receiptNumber ?? undefined,
      at: schoolDayOf(p.paidAt ?? p.createdAt) ?? '',
      amount: roundMoney(onAgreement.reduce((n, t) => n + t.amount, 0)),
      method: p.gateway,
      studentId: onAgreement[0]?.studentId,
    })
  }
  return out.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
}

export type NextStep = { kind: 'collect'; amount: number; student?: string } | { kind: 'bill'; amount: number } | { kind: 'billed' } | { kind: 'ends'; on: string; daysLeft: number } | { kind: 'runs'; on: string } | { kind: 'approve' }

export function nextSteps(detail: AgreementDetail, std: PageStandard, today: string): NextStep[] {
  if (detail.status === 'draft') return [{ kind: 'approve' }]
  if (detail.status !== 'active' || today > detail.effectiveTo) return []
  const steps: NextStep[] = []
  const owing = std.children.filter((c) => c.owed > 0)
  const owed = roundMoney(owing.reduce((n, c) => n + c.owed, 0))
  if (owed > 0) steps.push({ kind: 'collect', amount: owed, student: owing.length === 1 ? owing[0]!.name : undefined })
  const toBill = roundMoney(Math.max(0, std.agreed - std.children.reduce((n, c) => n + c.billed, 0)))
  steps.push(toBill > 0 ? { kind: 'bill', amount: toBill } : { kind: 'billed' })
  const daysLeft = Math.max(0, Math.round((Date.parse(detail.effectiveTo) - Date.parse(today)) / 86_400_000))
  // Renewal only matters inside the ending window; before that the end date is enough.
  steps.push(daysLeft <= 30 ? { kind: 'ends', on: detail.effectiveTo, daysLeft } : { kind: 'runs', on: detail.effectiveTo })
  return steps
}
