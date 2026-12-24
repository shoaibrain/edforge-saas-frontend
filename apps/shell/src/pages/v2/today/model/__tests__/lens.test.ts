import { describe, expect, it } from 'vitest'
import { chooseLens } from '../lens'

describe('chooseLens', () => {
  it('gives admins and principals the leader lens with money', () => {
    expect(chooseLens(['admin'])).toEqual({ lens: 'leader', persona: 'admin', money: true })
    expect(chooseLens(['principal'])).toEqual({ lens: 'leader', persona: 'principal', money: true })
  })

  it('gives the vice principal the leader lens without money (R-9)', () => {
    expect(chooseLens(['vice-principal'])).toEqual({ lens: 'leader', persona: 'vice-principal', money: false })
  })

  it('gives each drawn persona its own lens', () => {
    for (const p of ['teacher', 'accountant', 'nurse', 'counselor', 'staff', 'parent', 'student'] as const) {
      expect(chooseLens([p])?.lens).toBe(p)
    }
  })

  it('takes the first persona with a lens when a person is several', () => {
    expect(chooseLens(['warden', 'teacher'])?.persona).toBe('teacher')
    expect(chooseLens(['teacher', 'principal'])?.persona).toBe('principal')
  })

  it('gives no lens where none is drawn', () => {
    for (const p of ['librarian', 'warden', 'driver', 'helper', 'caretaker'] as const) expect(chooseLens([p])).toBeNull()
    expect(chooseLens([])).toBeNull()
  })
})
