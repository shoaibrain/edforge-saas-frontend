import { describe, expect, it } from 'vitest'
import { roomLabel } from '../room-label'

describe('roomLabel', () => {
  const label = (room: string) => `Room ${room}`
  it('adds the word to a bare number and never doubles it', () => {
    expect(roomLabel('107', label)).toBe('Room 107')
    expect(roomLabel('Room 107', label)).toBe('Room 107')
    expect(roomLabel('Roomy Hall', label)).toBe('Room Roomy Hall')
  })
})
