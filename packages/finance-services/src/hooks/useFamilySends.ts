/**
 * What the office sends to a family about money: a reminder of what they owe,
 * an invoice, a receipt, and whether each one reached them. The principal, the
 * accountant and an admin send; the vice principal only looks (rule R-9).
 *
 * The server has all of it from its next release. Offer Remind only while
 * `useFinanceSwitches` says `finRemindSend`, and sending an invoice or a
 * receipt only while it says `finDeliveryStatus`.
 *
 * The types are the one local copy of edforge PRs 2485 (reminders) at
 * 3590488408863c3ae5213630b73302899a313b9c, 2521 (invoices and receipts) at
 * b914fb5e4b4c9d58fc67b66106bc650d2fc189af and 2518 (switches) at
 * 5b67387f91f2f69e1efca78d74308384cb078960. `ReminderResult` also has `waiting`
 * and the WhatsApp list's reasons, as edforge uat returns them at
 * 6272420eb. `unpublished-types.test.ts` fails when @aibrains/shared-types has
 * them: import those and delete these.
 */
import { useState } from 'react'
import { apiGet, apiPost } from '@edforge/api-client'
import { metaFor, seg, useKindRead, useKindWrite, type Access, type Id } from '@edforge/api-client/hooks'
import { IdempotencyKeys } from '@edforge/api-client/idempotency'
import type { CollectionNote } from '@edforge/types'
import { collectionNoteKeys } from './useCollectionNotes'
import { paymentKeys } from './usePayments'

const quiet = metaFor()
const base = (schoolId: Id) => `/finance/schools/${seg(schoolId ?? '')}`

export const familySendKeys = {
  switches: (schoolId: Id) => ['finance-switches', schoolId] as const,
  delivery: (schoolId: Id, kind: MoneyPaper, ids: readonly string[]) => ['family-sends', schoolId, kind, ids] as const,
}

/** How many people it was queued for on each channel. Queued, not delivered. */
export interface Reach {
  inApp: number
  push: number
  whatsapp: number
}

/** `messaging_off`: the school doesn't send messages. `no_family`: nobody to send it to. */
type NotDelivered = 'messaging_off' | 'no_family' | 'messaging_unavailable'

/** A reminder can also fail because the school's WhatsApp list can't reach the family. */
type ReminderNotDelivered =
  | NotDelivered
  | 'no_consent' | 'consent_withdrawn' | 'consent_phone_changed' | 'no_phone' | 'phone_needs_country_code'
  | 'contact_restricted' | 'whatsapp_off' | 'skipped'

// ── Switches ────────────────────────────────────────────────────────────────

export interface FinanceSwitches {
  finRemindSend: boolean
  finDeliveryStatus: boolean
  /** Card at the counter. The server doesn't answer it yet, so card stays off until it does. */
  finCounterCard?: boolean
}

/** Which of these the school uses. For staff only: a family is refused. */
export function useFinanceSwitches(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: familySendKeys.switches(schoolId),
    fetch: async () => (await apiGet<{ switches: FinanceSwitches }>('/finance/flags/my', { schoolId }, quiet)).switches,
    ready: !!schoolId, canRead, staleTime: 5 * 60 * 1000, awaitsRelease: true,
  })
}

// ── Sending in batches ──────────────────────────────────────────────────────

/**
 * Sends `items` a batch at a time, each batch under its own key. The keys stay
 * until every batch is through, so trying again after a failure sends nothing twice.
 */
function useBatches<Item, Answer>(schoolId: Id, size: number, send: (batch: Item[], idempotencyKey: string) => Promise<Answer>) {
  const [keys] = useState(() => new IdempotencyKeys())
  return async (items: Item[]): Promise<Answer[]> => {
    const batches = Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size))
    const answers: Answer[] = []
    for (const batch of batches) {
      const sent = [schoolId, batch]
      try {
        answers.push(await send(batch, keys.keyFor(sent)))
      } catch (error) {
        keys.settle(sent, error)
        throw error
      }
    }
    batches.forEach((batch) => keys.settle([schoolId, batch]))
    return answers
  }
}

// ── Reminders ───────────────────────────────────────────────────────────────

/** What a reminder said. Amounts are in hundredths of the school's currency. */
export interface ReminderSaid {
  totalPaisa: number
  bills: { invoiceId: string; invoiceNumber: string; amountDuePaisa: number; dueDate?: string }[]
  reach?: Reach
}

/** A note on the account that is a reminder sent from here has `reminder`; one written by hand does not. */
export type AccountNote = CollectionNote & {
  /** `pending`: written down, and messaging has not answered yet. */
  reminder?: ReminderSaid & { delivery: 'pending' | 'queued' }
}

/** The note a reminder wrote on the account. */
type ReminderRecorded = ReminderSaid & { noteId: string; sentAt: string; sentBy: string }

export type ReminderResult = { studentId: string } & (
  | ({ status: 'sent' | 'already_sent' } & ReminderRecorded)
  /** On the school's WhatsApp list. It hasn't reached the family: never show or count it as sent. */
  | ({ status: 'waiting' } & ReminderRecorded)
  /** One went out less than `quietDays` ago. */
  | { status: 'too_soon'; lastSentAt: string; nextAllowedOn: string }
  | { status: 'nothing_owed' | 'no_account' }
  | { status: 'not_delivered'; reason?: ReminderNotDelivered }
)

export interface RemindersSent {
  quietDays: number
  results: ReminderResult[]
}

/** Reminds the families of these students, one result for each, and writes each reminder on the student's account. */
export function useSendFeeReminders(schoolId: Id) {
  const send = useBatches(schoolId, 100, (studentIds: string[], idempotencyKey) => apiPost<RemindersSent>(`${base(schoolId)}/fee-reminders`, { studentIds, idempotencyKey }, quiet))
  return useKindWrite(async (studentIds: string[]): Promise<RemindersSent> => {
    const answers = await send(studentIds)
    return { quietDays: answers[0]?.quietDays ?? 0, results: answers.flatMap((answer) => answer.results) }
  }, [[...collectionNoteKeys.all, schoolId], paymentKeys.studentAccounts(schoolId ?? '')], { neverHeld: true })
}

// ── Invoices and receipts ───────────────────────────────────────────────────

export type MoneyPaper = 'invoice' | 'receipt'

/** An invoice by its id, or a receipt by its payment's id. */
export interface PaperToSend {
  kind: MoneyPaper
  id: string
}

export type PaperResult = PaperToSend & (
  | { status: 'sent' | 'already_sent'; messageId: string; sentAt: string; sentBy: string; reach?: Reach }
  | { status: 'not_found' }
  | { status: 'not_sendable'; reason: 'draft' | 'cancelled' | 'written_off' | 'paid' | 'not_completed' | 'no_receipt' | 'family_payment' }
  | { status: 'not_delivered'; reason?: NotDelivered }
)

/** Best first. A message has the state of the person it got furthest with, and a paper that of its best message. */
export type DeliveryState = 'read' | 'delivered' | 'sent' | 'queued' | 'failed' | 'not_sent'
interface Reached {
  state: DeliveryState
  at?: string
  reason?: string
}

export interface PaperDelivery extends PaperToSend, Omit<Reached, 'reason'> {
  /** False: messaging didn't answer. Say it was sent, and nothing about whether it arrived. */
  deliveryKnown: boolean
  /** Newest first. Empty when it was never sent. */
  messages: {
    messageId: string
    sentAt: string
    sentBy: string
    state: DeliveryState
    at: string
    /** `push` delivered means the push service took it, not that the phone showed it. */
    people: (Reached & { name: string; channels: Partial<Record<keyof Reach, Reached>> })[]
  }[]
}

/** The most papers the server takes in one request, sending or asking. */
const PAPERS = 50

/** Sends invoices and receipts to the families they belong to, one result for each. Pressing it again later sends another copy. */
export function useSendPapers(schoolId: Id) {
  const send = useBatches(schoolId, PAPERS, (items: PaperToSend[], idempotencyKey) => apiPost<{ results: PaperResult[] }>(`${base(schoolId)}/billing-messages`, { items, idempotencyKey }, quiet))
  return useKindWrite(async (items: PaperToSend[]) => (await send(items)).flatMap((answer) => answer.results), [['family-sends', schoolId]], { neverHeld: true })
}

/** Whether these invoices, or the receipts of these payments, were sent and reached anyone. */
export function usePaperDelivery(schoolId: Id, kind: MoneyPaper, ids: readonly string[], { canRead }: Access = {}) {
  return useKindRead({
    queryKey: familySendKeys.delivery(schoolId, kind, ids),
    fetch: async () => {
      const batches = Array.from({ length: Math.ceil(ids.length / PAPERS) }, (_, i) => ids.slice(i * PAPERS, (i + 1) * PAPERS))
      const pages = await Promise.all(batches.map((batch) => apiGet<{ items: PaperDelivery[] }>(`${base(schoolId)}/billing-messages`, { kind, ids: batch.join(',') }, quiet)))
      return pages.flatMap((page) => page.items ?? [])
    },
    ready: !!schoolId && ids.length > 0, canRead, awaitsRelease: true,
  })
}
