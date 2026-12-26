/**
 * What a credit note is today, what the Credit notes band counts, and which
 * notes can be applied to an invoice. The server keeps an expired note
 * `active`; it refuses to apply it after its expiry date, so the page shows it
 * as expired from the school's today.
 */
import type { CreditNote } from '@edforge/types'
import { isCode } from '@edforge/api-client/errors'
import { CREDIT_NOTE_CREATE_TYPES } from '../../../lib/finance'
import { financeErrorMessage } from '../../../lib/finance-error-messages'

export type CreditNoteState = 'active' | 'upcoming' | 'expired' | 'applied' | 'cancelled'

export function stateOf(note: CreditNote, today: string): CreditNoteState {
  if (note.status !== 'active') return note.status
  if (note.expiryDate && note.expiryDate.slice(0, 10) < today) return 'expired'
  if (note.effectiveDate.slice(0, 10) > today) return 'upcoming'
  return 'active'
}

export const STATE_PILL: Record<CreditNoteState, string> = {
  active: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  upcoming: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  applied: 'bg-[rgb(var(--area-finance-soft))] text-[rgb(var(--area-finance-ink))]',
  expired: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
  cancelled: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
}

/** Cancelled or past its end: what remains can no longer be used. */
export function isEnded(state: CreditNoteState): boolean {
  return state === 'cancelled' || state === 'expired'
}

/** Refunds and adjustments are readable but never apply to an invoice. */
export function appliesToInvoices(note: CreditNote): boolean {
  return (CREDIT_NOTE_CREATE_TYPES as readonly string[]).includes(note.type)
}

export function appliedOf(note: CreditNote): number {
  return (note.appliedToInvoices ?? []).reduce((n, a) => n + a.amount, 0)
}

/** In effect today, of a type that applies, with something left. */
export function canApply(note: CreditNote, today: string): boolean {
  return stateOf(note, today) === 'active' && appliesToInvoices(note) && note.remainingAmount > 0
}

/** The student's notes that can go on this invoice today. */
export function applicableTo(notes: readonly CreditNote[], invoice: { studentId: string; currency?: string }, today: string): CreditNote[] {
  return notes.filter(
    (n) => n.studentId === invoice.studentId && (!invoice.currency || n.currency === invoice.currency) && canApply(n, today),
  )
}

export interface CreditNotesBand {
  /** Notes in effect today. */
  active: number
  students: number
  upcoming: number
  /** Left on notes in effect or still to start. */
  left: number
  /** Granted on those same notes. */
  granted: number
  applied: number
  /** Invoices the applications went to. */
  invoices: number
  fullyApplied: number
  ended: number
}

export function bandOf(notes: readonly CreditNote[], today: string): CreditNotesBand {
  const band: CreditNotesBand = { active: 0, students: 0, upcoming: 0, left: 0, granted: 0, applied: 0, invoices: 0, fullyApplied: 0, ended: 0 }
  const students = new Set<string>()
  const invoices = new Set<string>()
  for (const n of notes) {
    const state = stateOf(n, today)
    if (state === 'active' || state === 'upcoming') {
      if (state === 'active') {
        band.active++
        students.add(n.studentId)
      } else band.upcoming++
      band.left += n.remainingAmount
      band.granted += n.amount
    }
    if (state === 'applied') band.fullyApplied++
    if (state === 'expired' || state === 'cancelled') band.ended++
    band.applied += appliedOf(n)
    for (const a of n.appliedToInvoices ?? []) invoices.add(a.invoiceId)
  }
  band.students = students.size
  band.invoices = invoices.size
  return band
}

/** Plain words for a refusal to apply, cancel or create; null leaves the caller's fallback. */
export function creditNoteRefusal(err: unknown, t: (key: string) => string): string | null {
  if (isCode(err, 'CONCURRENT_UPDATE')) return t('creditNotes.refused.concurrent')
  if (isCode(err, 'CREDIT_NOTE_NOT_FOUND')) return t('creditNotes.refused.notFound')
  return financeErrorMessage(err, t)
}
