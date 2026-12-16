/**
 * Follow-up (edforge#1875): the words for a ranked account, the drafted reminder
 * and the promise date limits. Words come from i18n keys per reason code; the
 * score is for ordering on the server and is never shown.
 */
import type { CollectionPromise, FollowUp, FollowUpPriority, FollowUpReason, FollowUpReasonCode, PromiseState } from '@edforge/types'

type Translate = (key: string, options?: Record<string, unknown>) => string

/** The most telling reasons first; a reason the server sends that this list does not know is dropped. */
const REASON_ORDER: readonly FollowUpReasonCode[] = [
  'PLAN_BROKEN',
  'PROMISE_BROKEN',
  'DAYS_LATE',
  'NEVER_PAID',
  'NO_RECENT_PAYMENT',
  'PREVIOUS_DUES',
  'HIGH_BALANCE',
  'PROMISE_PENDING',
  'ON_PLAN',
  'ON_AGREEMENT',
  'REMINDED_RECENTLY',
]

export const PROMISE_MAX_DAYS = 90

export function topReasons(followUp: FollowUp | undefined, count = 2): FollowUpReason[] {
  if (!followUp) return []
  const known = followUp.reasons.filter((r) => REASON_ORDER.includes(r.code))
  return known.sort((a, b) => REASON_ORDER.indexOf(a.code) - REASON_ORDER.indexOf(b.code) || b.points - a.points).slice(0, count)
}

/** "78 days late", "Has never paid", "Reminded 2 days ago": `value` is days for the codes that carry one. `date` names the promised day. */
export function reasonWords(
  t: Translate,
  reason: FollowUpReason,
  promise?: Pick<CollectionPromise, 'promisedDate'> & { dateLabel?: string },
): string {
  const count = reason.value ?? 0
  return t(`followUp.reason.${reason.code}`, { count, days: count, date: promise?.dateLabel ?? promise?.promisedDate ?? '' })
}

export const hasFollowUp = (followUp: FollowUp | undefined): followUp is FollowUp => !!followUp && followUp.priority !== 'none'
export const priorityOf = (followUp: FollowUp | undefined): FollowUpPriority | null => (hasFollowUp(followUp) ? followUp.priority : null)

export const PROMISE_STATES_SHOWN: readonly PromiseState[] = ['pending', 'kept', 'broken']
export const promiseChipState = (p: CollectionPromise | undefined): 'pending' | 'kept' | 'broken' | null =>
  p && (PROMISE_STATES_SHOWN as readonly string[]).includes(p.state) ? (p.state as 'pending' | 'kept' | 'broken') : null

export const planChipState = (p: { state: string } | undefined): 'active' | 'completed' | 'broken' | null =>
  p && (p.state === 'active' || p.state === 'completed' || p.state === 'broken') ? p.state : null

export interface ReminderFacts {
  family: string
  amount: string
  oldestDue?: string
  school: string
  paymentLink?: string
  brokenPromise?: boolean
}

/** The message a person reads, taps and sends; nothing is sent automatically. English and Nepali come from the same keys. */
export function reminderDraft(t: Translate, lng: 'en' | 'ne', f: ReminderFacts): string {
  const o = { lng, family: f.family, amount: f.amount, date: f.oldestDue ?? '', school: f.school }
  const lines = [t(f.oldestDue ? 'followUp.draft.withDate' : 'followUp.draft.plain', o)]
  if (f.brokenPromise) lines.push(t('followUp.draft.brokenPromise', o))
  if (f.paymentLink) lines.push(t('followUp.draft.link', { ...o, link: f.paymentLink }))
  lines.push(t('followUp.draft.close', o))
  return lines.join('\n')
}

export function whatsappLink(phone: string | undefined, text: string): string | null {
  const digits = (phone ?? '').replace(/\D/g, '')
  return digits ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : null
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Today to 90 days on, as the server accepts (`COLLECTION_PROMISE_DATE_INVALID` otherwise). `today` is the school's day, YYYY-MM-DD. */
export function promiseDateRange(today: string): { min: string; max: string } {
  const [y, m, d] = today.split('-').map(Number)
  const end = new Date(y, m - 1, d + PROMISE_MAX_DAYS)
  return { min: today, max: ymd(end) }
}

export function promiseDateValid(date: string, today: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const { min, max } = promiseDateRange(today)
  return date >= min && date <= max
}
