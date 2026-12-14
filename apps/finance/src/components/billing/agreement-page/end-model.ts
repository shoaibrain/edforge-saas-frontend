import type { AgreementDetail, EndAgreementDto } from '@edforge/types'
import { settlement, type Settlement } from '../../../lib/finance'

export type EndWhen = 'term' | 'date' | 'mistake'
export type AheadChoice = 'refund' | 'keep'

/** An ending always says why; the history shows it. */
export const MIN_END_REASON = 5

export interface EndPlanInput {
  when: EndWhen
  /** Last day it applies, for `date`. */
  endsOn: string
  ahead: AheadChoice | null
  reason: string
  today: string
}

export type EndBlock = 'date' | 'mistake' | 'owed' | 'drafts' | 'ahead' | 'reason'

export interface EndPlan {
  settle: Settlement
  /** Paid ahead only counts when it ends before its own end. */
  aheadNeeded: boolean
  /** What still stands in the way, first one first. */
  blocks: EndBlock[]
  /** Open checklist items (owed, drafts, the paid-ahead choice). */
  open: number
  /**
   * `cancel` is the server's cancel today: a mistake, or an end today with
   * nothing paid ahead. A dated, scheduled or refunding end waits on edforge#1493.
   */
  action: 'cancel' | 'pending'
}

/** The body of the end contract (edforge#1768) for what the dialog collected. */
export function endContractBody(version: number, req: { when: EndWhen; endsOn: string | null; ahead: AheadChoice | null; reason: string; plan: Pick<EndPlan, 'aheadNeeded'> }): EndAgreementDto {
  return {
    version,
    mode: 'end',
    endMode: req.when === 'term' ? 'termEnd' : req.when === 'mistake' ? 'mistake' : 'date',
    ...(req.when === 'date' && req.endsOn ? { endsOn: req.endsOn } : {}),
    ...(req.plan.aheadNeeded && req.ahead ? { paidAhead: { action: req.ahead } } : {}),
    reason: req.reason,
  }
}

export function endPlan(detail: Pick<AgreementDetail, 'effectiveFrom' | 'effectiveTo' | 'relatedInvoices' | 'students'>, input: EndPlanInput): EndPlan {
  const { when, endsOn, ahead, reason, today } = input
  const dated = when === 'date'
  const settle = settlement(detail, dated ? endsOn : null, today)
  const dateOk = !dated || (!!endsOn && endsOn >= detail.effectiveFrom && endsOn < detail.effectiveTo)
  const aheadNeeded = dated && settle.paidAheadTotal > 0
  const owedOpen = when !== 'mistake' && settle.owedTotal > 0
  const draftsOpen = settle.drafts.length > 0
  const aheadOpen = aheadNeeded && !ahead
  const blocks: EndBlock[] = []
  if (!dateOk) blocks.push('date')
  if (when === 'mistake' && !settle.mistakeAllowed) blocks.push('mistake')
  if (owedOpen) blocks.push('owed')
  if (draftsOpen) blocks.push('drafts')
  if (aheadOpen) blocks.push('ahead')
  if (reason.trim().length < MIN_END_REASON) blocks.push('reason')
  const now = when === 'mistake' || (dated && endsOn === today && !aheadNeeded)
  return {
    settle,
    aheadNeeded,
    blocks,
    open: [owedOpen, draftsOpen, aheadOpen].filter(Boolean).length,
    action: now ? 'cancel' : 'pending',
  }
}
