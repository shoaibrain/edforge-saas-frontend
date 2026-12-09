import type { SchoolStatus } from '@edforge/types'
import type { StatusTone } from '@edforge/ui'

/**
 * The status moves the server allows (proposal §5 rule 9). Closed is final
 * except that it can be archived; an opened school can be archived and an
 * archived one restored (#1628 R4B-8). A school still setting up is deleted,
 * not archived.
 */
const MOVES: Record<SchoolStatus, SchoolStatus[]> = {
  setup: ['active'],
  active: ['suspended', 'inactive', 'closed', 'archived'],
  suspended: ['active', 'archived'],
  inactive: ['active', 'archived'],
  closed: ['archived'],
  archived: ['active'],
}

/** The copy for a move: making an archived school active again is "Restore". */
export function moveCopyKey(from: SchoolStatus, move: SchoolStatus): string {
  return from === 'archived' && move === 'active' ? 'restore' : move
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
  archived: 'neutral',
}
