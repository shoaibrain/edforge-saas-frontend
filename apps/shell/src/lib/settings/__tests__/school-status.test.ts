import { describe, expect, it } from 'vitest'
import { allowedStatusMoves, deleteEffectOf, moveCopyKey } from '../school-status'

describe('school status rules (proposal §5 rules 9 and 10)', () => {
  it('offers only the moves the server allows', () => {
    expect(allowedStatusMoves('setup')).toEqual(['active'])
    expect(allowedStatusMoves('active')).toEqual(['suspended', 'inactive', 'closed', 'archived'])
    expect(allowedStatusMoves('suspended')).toEqual(['active', 'archived'])
    expect(allowedStatusMoves('inactive')).toEqual(['active', 'archived'])
    expect(allowedStatusMoves('closed')).toEqual(['archived'])
    expect(allowedStatusMoves('archived')).toEqual(['active'])
  })

  it('calls making an archived school active again Restore (R4B-8)', () => {
    expect(moveCopyKey('archived', 'active')).toBe('restore')
    expect(moveCopyKey('suspended', 'active')).toBe('active')
    expect(moveCopyKey('active', 'archived')).toBe('archived')
  })

  it('says what a delete does', () => {
    expect(deleteEffectOf('setup')).toBe('removed')
    expect(deleteEffectOf('active')).toBe('inactive')
    expect(deleteEffectOf('suspended')).toBe('inactive')
    expect(deleteEffectOf('inactive')).toBe('none')
    expect(deleteEffectOf('closed')).toBe('none')
  })
})
