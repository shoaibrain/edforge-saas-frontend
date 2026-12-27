/**
 * Why a credit note is given, and the school's own name for each reason. Off
 * until the server's next release, and while the school's switch is off: then
 * offer only the reasons the app already has.
 */
import type { CreditNoteReason, CreditNoteReasonsResponse } from '@aibrains/shared-types'
import { apiGet, apiPut } from '@edforge/api-client'
import { metaFor, seg, useKindRead, useKindWrite, type Access, type Id } from '@edforge/api-client/hooks'

export type CreditNoteReasonCode = CreditNoteReason['code']
/** `label` is null until the school names it. */
export type CreditNoteReasons = CreditNoteReasonsResponse

export const creditNoteReasonKeys = {
  school: (schoolId: Id) => ['credit-note-reasons', schoolId] as const,
}

const quiet = metaFor()
const path = (schoolId: Id) => `/finance/schools/${seg(schoolId ?? '')}/credit-note-reasons`

export function useCreditNoteReasons(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: creditNoteReasonKeys.school(schoolId),
    fetch: () => apiGet<CreditNoteReasons>(path(schoolId), undefined, quiet),
    ready: !!schoolId, canRead, awaitsRelease: true,
  })
}

/** Names reasons, up to 60 characters each. One left out keeps its name; null takes the name away. */
export function useNameCreditNoteReasons(schoolId: Id) {
  return useKindWrite((labels: Partial<Record<CreditNoteReasonCode, string | null>>) => apiPut<CreditNoteReasons>(path(schoolId), { labels }, quiet), [creditNoteReasonKeys.school(schoolId)], { neverHeld: true })
}
