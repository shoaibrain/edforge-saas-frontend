import type { SchoolStatus } from '@edforge/types'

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
