import { describe, expect, it } from 'vitest'
import { childForCrew, familyMayFollow } from '../privacy'

describe('childForCrew', () => {
  it('keeps only the first name and the face', () => {
    const child = { studentId: 'ethan', firstName: 'Ethan', lastName: 'Brooks', address: '12 Cedar', guardianPhone: '555', photoUrl: 'p.jpg' }
    expect(childForCrew(child)).toEqual({ studentId: 'ethan', firstName: 'Ethan', photoUrl: 'p.jpg' })
  })
})

describe('familyMayFollow', () => {
  const trip = { startedAt: '2027-02-10T07:30:00-07:00' }
  const at = (t: string) => new Date(`2027-02-10T${t}:00-07:00`)

  it('follows only the parent\'s own child', () => {
    expect(familyMayFollow('ethan', ['ethan'], trip, at('08:00'))).toBe(true)
    expect(familyMayFollow('maya', ['ethan'], trip, at('08:00'))).toBe(false)
  })

  it('follows only inside the trip window: from its start until the server stops answering the trip', () => {
    expect(familyMayFollow('ethan', ['ethan'], trip, at('07:00'))).toBe(false)
    expect(familyMayFollow('ethan', ['ethan'], trip, at('07:30'))).toBe(true)
    expect(familyMayFollow('ethan', ['ethan'], null, at('08:56'))).toBe(false)
    expect(familyMayFollow('ethan', ['ethan'], undefined, at('08:00'))).toBe(false)
    expect(familyMayFollow('ethan', ['ethan'], { startedAt: 'not a time' }, at('08:00'))).toBe(false)
  })
})
