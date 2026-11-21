/**
 * Change terms, as figures: what version 1 left to bill, what version 2
 * prices for that part, and the PATCH that writes it. Invoices already issued
 * keep their prices: a fixed total's version 2 gives each child what was
 * billed so far plus their share of the new price for the rest.
 */
import type { AgreementDetail, FeeStructure, UpdateAgreementDto } from '@edforge/types'
import { concession, standardForTerm, type CalendarKind } from '../../../lib/finance'
import { roundMoney } from '../../../utils/amount'
import { cellKey } from '../agreements/wizard-types'
import { splitTotal } from '../agreement-new/new-model'

/** Change an agreement's terms: from its next bill, or from a chosen day. */
export type ChangeFrom = 'next' | 'date'

/** An unsaved Change terms form: who, which fees, the price, and from when. */
export interface ChangeDraft {
  from: ChangeFrom
  /** For `date`: the first day version 2 applies. */
  fromDate: string
  studentIds: string[]
  feeTypes: string[]
  /** fixed_total: the new price for the part still to bill. */
  rest: number
  /** per_student: `${studentId}|${feeType}` → amount for the whole term. */
  cells: Record<string, number>
  why: string
}

export const MIN_CHANGE_REASON = 5

const billedOf = (d: AgreementDetail, id: string) => d.students?.find((s) => s.studentId === id)?.progress?.billed ?? 0

/** Version 1 as a starting draft: its children, fees and what it still has to bill. */
export function draftOf(detail: AgreementDetail, today: string): ChangeDraft {
  const t = detail.terms
  const cells: Record<string, number> = {}
  if (t.agreementType === 'per_student') for (const l of t.lines) if (l.feeType) cells[cellKey(l.studentId, l.feeType)] = l.amount
  const rest = roundMoney((detail.students ?? []).reduce((n, s) => n + (s.progress?.notYetBilled ?? 0), 0))
  return { from: 'next', fromDate: today, studentIds: [...detail.studentIds], feeTypes: [...detail.coveredFeeTypes], rest, cells, why: '' }
}

export interface ChangeChild {
  studentId: string
  /** Billed so far under version 1; it stays. */
  billed: number
  /** Version 1's price for the rest, and version 2's. */
  restV1: number
  restV2: number
  /** Version 2's whole-term price for this child (what the PATCH sends). */
  totalV2: number
  /** Standard for the part still to bill, for the fees version 2 covers. */
  standardRest: number
}

export interface ChangeView {
  children: ChangeChild[]
  restV1: number
  restV2: number
  totalV1: number
  totalV2: number
  standardRest: number
  /** Version 2's year against standard for the rest plus what was billed. */
  offV2: ReturnType<typeof concession>
  /** Something differs from version 1. */
  changed: boolean
  /** Issued invoices dated on or after the chosen day: a change from that day waits on edforge#1489. */
  billedAfter: number
  blocks: Array<'unchanged' | 'children' | 'fees' | 'price' | 'date' | 'reason'>
  /** `patch` writes version 2 now (applies to every bill not yet issued); `pending` waits on A4. */
  action: 'patch' | 'pending'
}

export function changeView(
  detail: AgreementDetail,
  draft: ChangeDraft,
  structures: readonly FeeStructure[],
  grades: ReadonlyMap<string, string | undefined>,
  kind: CalendarKind,
  today: string,
): ChangeView {
  const fixed = detail.terms.agreementType === 'fixed_total'
  const restFrom = draft.from === 'date' ? draft.fromDate : today > detail.effectiveFrom ? today : detail.effectiveFrom
  const std = restFrom < detail.effectiveTo
    ? standardForTerm(structures, draft.studentIds.map((id) => ({ studentId: id, grade: grades.get(id) })), draft.feeTypes, restFrom, detail.effectiveTo, kind)
    : { students: [], total: 0, taxed: [] }
  const stdOf = (id: string) => std.students.find((s) => s.studentId === id)?.total ?? 0
  const restV1Of = (id: string) => detail.students?.find((s) => s.studentId === id)?.progress?.notYetBilled ?? 0

  let children: ChangeChild[]
  if (fixed) {
    const shares = splitTotal(draft.rest, draft.studentIds.map(stdOf), 'standard')
    children = draft.studentIds.map((id, i) => {
      const billed = billedOf(detail, id)
      return { studentId: id, billed, restV1: restV1Of(id), restV2: shares[i] ?? 0, totalV2: roundMoney(billed + (shares[i] ?? 0)), standardRest: stdOf(id) }
    })
  } else {
    children = draft.studentIds.map((id) => {
      const billed = billedOf(detail, id)
      const totalV2 = roundMoney(draft.feeTypes.reduce((n, ft) => n + (draft.cells[cellKey(id, ft)] ?? 0), 0))
      return { studentId: id, billed, restV1: restV1Of(id), restV2: roundMoney(Math.max(0, totalV2 - billed)), totalV2, standardRest: stdOf(id) }
    })
  }
  const sum = (f: (c: ChangeChild) => number) => roundMoney(children.reduce((n, c) => n + f(c), 0))
  const totalV1 = detail.terms.agreementType === 'fixed_total' ? detail.terms.totalAmount : roundMoney(detail.terms.lines.reduce((n, l) => n + l.amount, 0))
  const restV1 = roundMoney((detail.students ?? []).reduce((n, s) => n + (s.progress?.notYetBilled ?? 0), 0))
  const totalV2 = sum((c) => c.totalV2)
  const billedTotal = sum((c) => c.billed)

  const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x))
  const v1Cells = draftOf(detail, today).cells
  const changed = !sameSet(draft.studentIds, detail.studentIds) || !sameSet(draft.feeTypes, detail.coveredFeeTypes)
    || (fixed ? Math.abs(draft.rest - restV1) > 0.01 : Object.keys({ ...v1Cells, ...draft.cells }).some((k) => (v1Cells[k] ?? 0) !== (draft.cells[k] ?? 0)))

  const issued = (detail.relatedInvoices ?? []).filter((i) => i.status !== 'draft' && i.status !== 'cancelled')
  const billedAfter = draft.from === 'date' ? issued.filter((i) => i.issuedDate.slice(0, 10) >= draft.fromDate).length : 0
  const dateOk = draft.from === 'next' || (!!draft.fromDate && draft.fromDate > detail.effectiveFrom && draft.fromDate <= detail.effectiveTo)
  const priceOk = fixed ? draft.rest > 0 || billedTotal > 0 : draft.studentIds.every((id) => draft.feeTypes.every((ft) => (draft.cells[cellKey(id, ft)] ?? 0) > 0))

  const blocks: ChangeView['blocks'] = []
  if (!changed) blocks.push('unchanged')
  if (draft.studentIds.length === 0) blocks.push('children')
  if (draft.feeTypes.length === 0) blocks.push('fees')
  if (!priceOk || !(totalV2 > 0)) blocks.push('price')
  if (!dateOk) blocks.push('date')
  if (draft.why.trim().length < MIN_CHANGE_REASON) blocks.push('reason')

  return {
    children,
    restV1,
    restV2: sum((c) => c.restV2),
    totalV1,
    totalV2,
    standardRest: std.total,
    offV2: concession(totalV2, roundMoney(billedTotal + std.total)),
    changed,
    billedAfter,
    blocks,
    action: billedAfter > 0 ? 'pending' : 'patch',
  }
}

/** The PATCH body: only what changed, with agreementType and terms always together. */
export function changeDto(detail: AgreementDetail, draft: ChangeDraft, view: ChangeView): UpdateAgreementDto {
  const fixed = detail.terms.agreementType === 'fixed_total'
  const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x))
  const terms = fixed
    ? { agreementType: 'fixed_total' as const, totalAmount: view.totalV2, allocation: view.children.map((c) => ({ studentId: c.studentId, amount: c.totalV2 })) }
    : { agreementType: 'per_student' as const, lines: draft.studentIds.flatMap((id) => draft.feeTypes.map((feeType) => ({ studentId: id, feeType, amount: draft.cells[cellKey(id, feeType)] ?? 0 }))) }
  const note = `v${detail.version + 1}: ${draft.why.trim()}`
  const notes = [detail.notes?.trim(), note].filter(Boolean).join('\n')
  return {
    version: detail.version,
    agreementType: detail.terms.agreementType,
    terms,
    ...(!sameSet(draft.studentIds, detail.studentIds) && { studentIds: draft.studentIds }),
    ...(!sameSet(draft.feeTypes, detail.coveredFeeTypes) && { coveredFeeTypes: draft.feeTypes }),
    // The server keeps no reason for a change; the notes carry it, newest last, within 500 characters.
    notes: notes.length > 500 ? notes.slice(notes.length - 500) : notes,
  }
}
