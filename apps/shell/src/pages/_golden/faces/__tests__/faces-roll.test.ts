import { describe, expect, it } from 'vitest'
import { facesRoll } from '../roll'

describe('Faces golden roll (locked academics-classes-rollcall, Grade 8 B)', () => {
  it('seats 16 of 17 in roll order, with Zoe Morris on leave off the seats', () => {
    const roll = facesRoll('default')
    expect(roll).toHaveLength(16)
    expect(roll.map((e) => e.name)).not.toContain('Zoe Morris')
    expect(roll[0].name).toBe('Ethan Carter')
  })

  it('draws Owen Wright late at 10:12 AM and Simon Myers absent, as the default frame', () => {
    const roll = facesRoll('default')
    expect(roll.find((e) => e.name === 'Owen Wright')).toMatchObject({ attendanceEventCategoryDescriptor: 'Tardy', arrivalTime: '2027-02-10T10:12:00-07:00' })
    expect(roll.find((e) => e.name === 'Simon Myers')?.attendanceEventCategoryDescriptor).toBe('Unexcused Absence')
  })

  it('changing reopens with Simon Myers late at 10:46 AM; notes marks Naomi and Wyatt; empty has nobody', () => {
    expect(facesRoll('changing').find((e) => e.name === 'Simon Myers')).toMatchObject({ attendanceEventCategoryDescriptor: 'Tardy', arrivalTime: '2027-02-10T10:46:00-07:00' })
    const notes = facesRoll('notes')
    expect(notes.find((e) => e.name === 'Naomi Thompson')?.note).toBe('Absent yesterday')
    expect(notes.find((e) => e.name === 'Wyatt Campbell')?.note).toBe('Family note')
    expect(facesRoll('empty')).toEqual([])
  })
})
