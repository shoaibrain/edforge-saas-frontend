/**
 * Sends a fee reminder to a family, or to many at once (edforge #2359). Each
 * one goes to the family's app and is written on the student's account, where
 * `useCollectionNotes` reads it back. The vice principal sends none (rule R-9).
 *
 * The server has this from its next release, behind three switches that go on
 * together: `finRemindSend`, `acadFeeReminders` and `acadSystemMessages`. Offer
 * no reminder while the school's `acadFeeReminders` or `acadSystemMessages` is off.
 *
 * The types are the one local copy of edforge PR 2485 at
 * b945c55e04d87d44ceb326754c3d3e690024f4e4. `unpublished-types.test.ts` fails
 * when @aibrains/shared-types has them: import those and delete these.
 */
import { useState } from 'react'
import { apiPost } from '@edforge/api-client'
import { metaFor, seg, useKindWrite, type Id } from '@edforge/api-client/hooks'
import { IdempotencyKeys } from '@edforge/api-client/idempotency'
import type { CollectionNote } from '@edforge/types'
import { collectionNoteKeys } from './useCollectionNotes'
import { paymentKeys } from './usePayments'

/** What a reminder said. Amounts are in hundredths of the school's currency. */
export interface ReminderSaid {
  totalPaisa: number
  bills: { invoiceId: string; invoiceNumber: string; amountDuePaisa: number; dueDate?: string }[]
  /** How many people it was queued for on each channel. Queued, not delivered. */
  reach: { inApp: number; push: number; whatsapp: number }
}

/** A note on the account that is a reminder sent from here has `reminder`; one written by hand does not. */
export type AccountNote = CollectionNote & { reminder?: ReminderSaid }

export type ReminderResult = { studentId: string } & (
  | ({ status: 'sent' | 'already_sent'; noteId: string; sentAt: string; sentBy: string } & ReminderSaid)
  /** One went out less than `quietDays` ago. */
  | { status: 'too_soon'; lastSentAt: string; nextAllowedOn: string }
  | { status: 'nothing_owed' | 'no_account' }
  | { status: 'not_delivered'; reason: 'messaging_off' | 'no_family' | 'messaging_unavailable' }
)

export interface RemindersSent {
  quietDays: number
  results: ReminderResult[]
}

/** The most accounts the server takes in one request. */
const BATCH = 100

/**
 * Reminds the families of these students, one result for each. Trying again
 * after a failure reminds nobody twice: those already reminded come back as
 * `already_sent` or `too_soon`.
 */
export function useSendFeeReminders(schoolId: Id) {
  const [keys] = useState(() => new IdempotencyKeys())
  return useKindWrite(async (studentIds: string[]): Promise<RemindersSent> => {
    const batches = Array.from({ length: Math.ceil(studentIds.length / BATCH) }, (_, i) => studentIds.slice(i * BATCH, (i + 1) * BATCH))
    const all: RemindersSent = { quietDays: 0, results: [] }
    for (const batch of batches) {
      const sent = [schoolId, batch]
      try {
        const answer = await apiPost<RemindersSent>(`/finance/schools/${seg(schoolId ?? '')}/fee-reminders`, { studentIds: batch, idempotencyKey: keys.keyFor(sent) }, metaFor())
        all.quietDays = answer.quietDays
        all.results.push(...answer.results)
      } catch (error) {
        keys.settle(sent, error)
        throw error
      }
    }
    // Kept until every batch is through, so trying again repeats no batch.
    batches.forEach((batch) => keys.settle([schoolId, batch]))
    return all
  }, [[...collectionNoteKeys.all, schoolId], paymentKeys.studentAccounts(schoolId ?? '')])
}
