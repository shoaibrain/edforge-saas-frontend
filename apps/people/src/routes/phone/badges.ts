import { cantSignIn } from '@edforge/types'
import type { PersonRow } from '../../lib/people'

/** The one exception a row shows, or none. */
export function rowBadge(row: PersonRow, lead: boolean): { tone: 'danger' | 'warning' | 'neutral'; key: string } | undefined {
  if (row.today.kind === 'suspended') return { tone: 'danger', key: 'chips.suspended' }
  if (row.today.kind === 'left') return { tone: 'neutral', key: 'chips.left' }
  if (row.today.kind === 'leave' || row.today.kind === 'long') return { tone: 'neutral', key: 'chips.leave' }
  if (lead && cantSignIn(row.login)) return { tone: 'warning', key: 'staffList.phone.noSignIn' }
  if (row.isNew) return { tone: 'neutral', key: 'staffList.phone.new' }
  return undefined
}

