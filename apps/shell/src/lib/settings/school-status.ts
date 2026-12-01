import type { SchoolStatus } from '@edforge/types'
import type { StatusTone } from '@edforge/ui'

/** The status moves the server allows (proposal §5 rule 9). Closed is final. */
const MOVES: Record<SchoolStatus, SchoolStatus[]> = {
  setup: ['active'],
  active: ['suspended', 'inactive', 'closed'],
  suspended: ['active'],
  inactive: ['active'],
  closed: [],
}

export function allowedStatusMoves(status: SchoolStatus): SchoolStatus[] {
  return MOVES[status] ?? []
}

/** What DELETE /schools/:id does (rule 10): removed for good, made inactive, or refused. */
export type DeleteEffect = 'removed' | 'inactive' | 'none'

export function deleteEffectOf(status: SchoolStatus): DeleteEffect {
  if (status === 'setup') return 'removed'
  if (status === 'active' || status === 'suspended') return 'inactive'
  return 'none'
}

/** A school's status as a badge tone (colour by role, plan §2.4): Setting up, Inactive and Closed are neutral. */
export const SCHOOL_STATUS_TONE: Record<string, StatusTone> = {
  active: 'success',
  setup: 'neutral',
  suspended: 'warning',
  inactive: 'neutral',
  closed: 'neutral',
}
