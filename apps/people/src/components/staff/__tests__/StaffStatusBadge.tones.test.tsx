/** One tone per staff status on every width (S13-02, audit §10.3). */
import { describe, expect, it } from 'vitest'
import { STATUS_TONE } from '../StaffStatusBadge'

describe('staff status tones', () => {
  it('suspended is danger and on leave neutral on the desktop badge, as in the directory', () => {
    expect(STATUS_TONE.suspended).toBe('danger')
    expect(STATUS_TONE.on_leave).toBe('neutral')
  })
})
