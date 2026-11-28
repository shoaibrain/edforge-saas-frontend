import { describe, expect, it } from 'vitest'
import { allowedStatusMoves, deleteEffectOf } from '../school-status'

describe('school status rules (proposal §5 rules 9 and 10)', () => {
  it('offers only the moves the server allows', () => {
    expect(allowedStatusMoves('setup')).toEqual(['active'])
    expect(allowedStatusMoves('active')).toEqual(['suspended', 'inactive', 'closed'])
    expect(allowedStatusMoves('suspended')).toEqual(['active'])
    expect(allowedStatusMoves('inactive')).toEqual(['active'])
    expect(allowedStatusMoves('closed')).toEqual([])
  })

  it('says what a delete does', () => {
    expect(deleteEffectOf('setup')).toBe('removed')
    expect(deleteEffectOf('active')).toBe('inactive')
    expect(deleteEffectOf('suspended')).toBe('inactive')
    expect(deleteEffectOf('inactive')).toBe('none')
    expect(deleteEffectOf('closed')).toBe('none')
  })
})
