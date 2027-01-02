import { describe, expect, it } from 'vitest'
import { ownRooms } from '../comingUpItems'

const slot = (teacherUserId: string, location?: string) => ({ teacherUserId, location })

describe('meeting rooms', () => {
  it('says own rooms only when each of several teachers sits in a room of their own', () => {
    expect(ownRooms([slot('a', 'Room 1'), slot('a', 'Room 1'), slot('b', 'Room 2')])).toBe(true)
  })

  it('says nothing for one teacher, a shared hall or a time with no place', () => {
    expect(ownRooms([slot('a', 'Room 1')])).toBe(false)
    expect(ownRooms([slot('a', 'Hall'), slot('b', 'Hall')])).toBe(false)
    expect(ownRooms([slot('a', 'Room 1'), slot('b')])).toBe(false)
    expect(ownRooms([])).toBe(false)
  })
})
