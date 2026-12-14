import { readApiError } from '@edforge/api-client'
import type { SectionAttentionResponseDto as SetupAttention } from '@aibrains/shared-types'
import { apiGet } from '../lib/api'

export type {
  AttentionItemDto as AttentionItem,
  AttentionKind,
  AttentionSectionDto as AttentionSection,
  SectionAttentionResponseDto as SetupAttention,
} from '@aibrains/shared-types'

/**
 * null when the server cannot answer the question: no current year (404), or
 * a server that does not have the check yet (400 for an unknown view).
 */
export async function getSetupAttention(schoolId: string): Promise<SetupAttention | null> {
  try {
    return await apiGet<SetupAttention>('/academics/sections', { schoolId, view: 'attention' })
  } catch (err) {
    const status = readApiError(err).status
    if (status === 404 || status === 400) return null
    throw err
  }
}
