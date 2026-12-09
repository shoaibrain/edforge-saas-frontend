/** One tone per staff status on every width (S13-02, audit §10.3). */
import { describe, expect, it } from 'vitest'
import { STATUS_TONE } from '../StaffStatusBadge'
import { rowBadge } from '../../../routes/phone/badges'
import type { PersonRow } from '../../../lib/people'

const row = (today: PersonRow['today'], login?: PersonRow['login']) => ({ today, login, isNew: false }) as unknown as PersonRow

describe('staff status tones', () => {
  it('suspended is danger and on leave neutral on the desktop badge, as on the phone row', () => {
    expect(STATUS_TONE.suspended).toBe('danger')
    expect(rowBadge(row({ kind: 'suspended' } as PersonRow['today']), false)?.tone).toBe('danger')
    expect(STATUS_TONE.on_leave).toBe('neutral')
    expect(rowBadge(row({ kind: 'leave' } as PersonRow['today']), false)?.tone).toBe('neutral')
  })
})
