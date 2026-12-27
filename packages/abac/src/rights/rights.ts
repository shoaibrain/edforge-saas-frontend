/**
 * Reading KIND_RIGHTS for one viewer: may they create the kind, what is their
 * one job in a record state, and what sits in their More. A viewer with
 * several personas gets the first job in persona order (leaders first; the
 * record's own person before anyone) and the union of their More items.
 */

import { KIND_RIGHTS, type Holder, type Job, type KindId } from './kinds'
import { isStaffPersona, type Persona } from './personas'

export interface RightsContext {
  personas: readonly Persona[]
  /** The record is about the viewer (their own staff record, their own leave). */
  self?: boolean
  /** A conversation among staff, which a staff member may leave. */
  colleagueGroup?: boolean
  /** A leader's supervised view of a conversation: read only. */
  supervised?: boolean
}

const DESTRUCTIVE = new Set([
  'start-leaving',
  'retire-course',
  'cancel-exam',
  'ask-to-void',
  'void-invoice',
  'ask-to-refund',
  'retire-bus',
  'remove',
  'cancel-request',
  'leave-conversation',
  'close-inquiry',
])

/** Requests the principal answers (R-9), so a viewer who is also the principal is never offered one. */
const ASKS_THE_PRINCIPAL = new Set(['propose-credit-note', 'ask-to-void', 'ask-to-refund'])

/** Nobody at the school holds nothing, `*all` included. */
function holders(ctx: RightsContext): Holder[] {
  if (ctx.personas.length === 0) return []
  const staff = ctx.personas.some(isStaffPersona)
  const out: Holder[] = []
  if (ctx.self && staff) out.push('self')
  out.push(...ctx.personas)
  if (staff) out.push('*staff')
  if (staff && ctx.colleagueGroup) out.push('colleague-group')
  out.push('*all')
  return out
}

export function canCreate(kind: KindId, ctx: RightsContext): boolean {
  if (ctx.supervised) return false
  const create = KIND_RIGHTS[kind].create
  return holders(ctx).some((h) => create.includes(h))
}

/** The viewer's one job on a record in `state`, or null (Home, Search and Back only). */
export function dockJob(kind: KindId, state: string | null | undefined, ctx: RightsContext): Job | null {
  if (ctx.supervised) return null
  const rules = KIND_RIGHTS[kind].job
  for (const h of holders(ctx)) {
    const byState = rules[h]
    if (!byState) continue
    const job = (state ? byState[state] : undefined) ?? byState.default
    if (job) return job
  }
  return null
}

/** The viewer's More items, each once, destructive ones last. */
export function moreActions(kind: KindId, ctx: RightsContext): string[] {
  if (ctx.supervised) return []
  const more = KIND_RIGHTS[kind].more
  const seen = new Set<string>()
  for (const h of holders(ctx)) for (const item of more[h] ?? []) seen.add(item)
  const approver = ctx.personas.includes('principal')
  const items = [...seen].filter((i) => !(approver && ASKS_THE_PRINCIPAL.has(i)))
  return [...items.filter((i) => !DESTRUCTIVE.has(i)), ...items.filter((i) => DESTRUCTIVE.has(i))]
}

/** Neither a job nor a More item: the record reads as text for this viewer. */
export function readsOnly(kind: KindId, state: string | null | undefined, ctx: RightsContext): boolean {
  return dockJob(kind, state, ctx) === null && moreActions(kind, ctx).length === 0
}
