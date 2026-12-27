import { describe, expect, it } from 'vitest'
import { roomText } from './room-text'

describe('roomText', () => {
  const numbered = (room: string) => `Room ${room}`
  it('says "Room" once', () => {
    expect(roomText('203', numbered)).toBe('Room 203')
    expect(roomText('203A', numbered)).toBe('Room 203A')
    expect(roomText('Room 203', numbered)).toBe('Room 203')
    expect(roomText('Science lab', numbered)).toBe('Science lab')
  })
})
