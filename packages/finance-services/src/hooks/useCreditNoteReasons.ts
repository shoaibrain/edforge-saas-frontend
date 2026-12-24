/**
 * Why a credit note is given, and the school's own name for each reason. Off
 * until the server's next release, and while the school's switch is off: then
 * offer only the reasons the app already has.
 *
 * The types are the one local copy of edforge PR 2463 at
 * f7c7c233d51dcb002b4839ada3bfe0f2d5815c73. `unpublished-types.test.ts` fails
 * when @aibrains/shared-types has them: import those and delete these.
 */
import type { CreateCreditNoteDto } from '@aibrains/shared-types'
import { apiGet, apiPut } from '@edforge/api-client'
import { metaFor, seg, useKindRead, useKindWrite, type Access, type Id } from '@edforge/api-client/hooks'

export type CreditNoteReasonCode = CreateCreditNoteDto['type'] | 'sibling_discount' | 'charged_in_error'

export interface CreditNoteReasons {
  /** `label` is null until the school names it. */
  items: { code: CreditNoteReasonCode; label: string | null }[]
}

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
  return useKindWrite((labels: Partial<Record<CreditNoteReasonCode, string | null>>) => apiPut<CreditNoteReasons>(path(schoolId), { labels }, quiet), [creditNoteReasonKeys.school(schoolId)])
}
