/**
 * Change terms, as figures: what version 1 left to bill, what version 2
 * prices for that part, and the PATCH that writes it. Invoices already issued
 * keep their prices. A fixed total bills a child's whole share on their first
 * invoice, and the server refuses a version that raises a billed child or adds
 * a fee type once anything is billed (AGREEMENT_REVERSION_AFTER_BILLING): so a
 * billed child keeps their version 1 share, and the new price for the rest is
 * shared among the children not billed yet.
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

/** The terms version people see ("Version 2"); `version` is the save counter the server checks. */
export function termsVersionOf(detail: Pick<AgreementDetail, 'termsVersion'>): number {
  return detail.termsVersion ?? 1
}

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
  /** A fixed total already billed this child's share: it stays as it is. */
  locked: boolean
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
  /** Children who can take a share of the rest (fixed total: not billed yet, or added now). */
  open: number
  blocks: Array<'unchanged' | 'children' | 'fees' | 'widen' | 'noOpen' | 'price' | 'date' | 'reason'>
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
    const v1Share = new Map(detail.terms.agreementType === 'fixed_total' ? detail.terms.allocation.map((a) => [a.studentId, a.amount]) : [])
    const isLocked = (id: string) => detail.studentIds.includes(id) && billedOf(detail, id) > 0 && restV1Of(id) <= 0.005
    const openIds = draft.studentIds.filter((id) => !isLocked(id))
    const shares = splitTotal(draft.rest, openIds.map(stdOf), 'standard')
    children = draft.studentIds.map((id) => {
      const billed = billedOf(detail, id)
      if (isLocked(id)) {
        return { studentId: id, billed, restV1: 0, restV2: 0, totalV2: roundMoney(v1Share.get(id) ?? billed), standardRest: stdOf(id), locked: true }
      }
      const share = shares[openIds.indexOf(id)] ?? 0
      return { studentId: id, billed, restV1: restV1Of(id), restV2: share, totalV2: roundMoney(billed + share), standardRest: stdOf(id), locked: false }
    })
  } else {
    children = draft.studentIds.map((id) => {
      const billed = billedOf(detail, id)
      const totalV2 = roundMoney(draft.feeTypes.reduce((n, ft) => n + (draft.cells[cellKey(id, ft)] ?? 0), 0))
      return { studentId: id, billed, restV1: restV1Of(id), restV2: roundMoney(Math.max(0, totalV2 - billed)), totalV2, standardRest: stdOf(id), locked: false }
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
  // Every child the server keeps needs a positive amount.
  const priceOk = children.every((c) => c.totalV2 > 0)
    && (fixed || draft.studentIds.every((id) => draft.feeTypes.every((ft) => (draft.cells[cellKey(id, ft)] ?? 0) > 0)))
  const open = children.filter((c) => !c.locked).length
  const widened = fixed && issued.length > 0 && draft.feeTypes.some((ft) => !detail.coveredFeeTypes.includes(ft))
  const restMoved = fixed && Math.abs(draft.rest - restV1) > 0.01

  const blocks: ChangeView['blocks'] = []
  if (!changed) blocks.push('unchanged')
  if (draft.studentIds.length === 0) blocks.push('children')
  if (draft.feeTypes.length === 0) blocks.push('fees')
  if (widened) blocks.push('widen')
  if (restMoved && open === 0) blocks.push('noOpen')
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
    open,
    blocks,
    // A day still to come, or one already billed, needs the server to apply version 2 from that day (edforge#1489).
    action: draft.from === 'date' && (billedAfter > 0 || draft.fromDate > today) ? 'pending' : 'patch',
  }
}

/** The PATCH body: only what changed, with agreementType and terms always together. */
export function changeDto(detail: AgreementDetail, draft: ChangeDraft, view: ChangeView): UpdateAgreementDto {
  const fixed = detail.terms.agreementType === 'fixed_total'
  const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x))
  const terms = fixed
    ? { agreementType: 'fixed_total' as const, totalAmount: view.totalV2, allocation: view.children.map((c) => ({ studentId: c.studentId, amount: c.totalV2 })) }
    : {
        agreementType: 'per_student' as const,
        lines: draft.studentIds.flatMap((id) => draft.feeTypes.map((feeType) => {
          // Keep a version 1 line's fee-structure pin.
          const pin = detail.terms.agreementType === 'per_student' ? detail.terms.lines.find((l) => l.studentId === id && l.feeType === feeType)?.feeStructureId : undefined
          return { studentId: id, feeType, amount: draft.cells[cellKey(id, feeType)] ?? 0, ...(pin && { feeStructureId: pin }) }
        })),
      }
  const note = `v${termsVersionOf(detail) + 1}: ${draft.why.trim()}`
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
