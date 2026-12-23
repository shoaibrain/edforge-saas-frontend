import { describe, expect, it } from 'vitest'
import type { Persona } from '@edforge/abac'
import { childForCrew, familyMayFollow, healthDetailFor, visibleHealthVisit, type HealthVisit } from '../privacy'

const visit: HealthVisit = {
  studentId: 'ashley',
  since: '2027-02-10T10:20:00-07:00',
  next: 'father-collects',
  reason: 'headache',
  treatment: 'rest',
  temperatures: [{ at: '2027-02-10T10:25:00-07:00', celsius: 37.6 }],
  doses: [{ at: '2027-02-10T10:30:00-07:00', medicine: 'acetaminophen', amount: '250 mg' }],
  told: ['father'],
}

const MEDICAL = ['reason', 'treatment', 'temperatures', 'doses', 'told']

describe('healthDetailFor', () => {
  it('shows the full visit only to the nurse, and to the warden at night', () => {
    expect(healthDetailFor(['nurse'], 'day')).toBe('full')
    expect(healthDetailFor(['warden'], 'night')).toBe('full')
    expect(healthDetailFor(['warden'], 'day')).toBe('summary')
  })

  it('gives leaders who, since when and what next', () => {
    for (const p of ['admin', 'principal', 'vice-principal'] as Persona[]) {
      expect(healthDetailFor([p], 'day')).toBe('summary')
      expect(healthDetailFor([p], 'night')).toBe('summary')
    }
  })

  it('tells a teacher who teaches the child only that the student is in the health room or back', () => {
    expect(healthDetailFor(['teacher'], 'day', { teachesChild: true })).toBe('presence')
  })

  it('tells a teacher who doesn\'t teach the child nothing', () => {
    expect(healthDetailFor(['teacher'], 'day', { teachesChild: false })).toBe('none')
    expect(healthDetailFor(['teacher'], 'day')).toBe('none')
  })

  it('shows nothing to anyone else', () => {
    for (const p of ['parent', 'student', 'driver', 'helper', 'accountant', 'counselor', 'staff'] as Persona[]) {
      expect(healthDetailFor([p], 'day'), p).toBe('none')
    }
  })
})

describe('visibleHealthVisit', () => {
  it('drops every medical field below full', () => {
    for (const detail of ['summary', 'presence'] as const) {
      const out = visibleHealthVisit(visit, detail)
      for (const k of MEDICAL) expect(out?.visit, `${detail} ${k}`).not.toHaveProperty(k)
    }
    expect(visibleHealthVisit(visit, 'summary')?.visit).toEqual({ studentId: 'ashley', since: visit.since, next: 'father-collects', back: undefined })
    expect(visibleHealthVisit(visit, 'presence')?.visit).toEqual({ studentId: 'ashley', back: undefined })
  })

  it('keeps the whole visit for the nurse and returns nothing for none', () => {
    expect(visibleHealthVisit(visit, 'full')?.visit).toBe(visit)
    expect(visibleHealthVisit(visit, 'none')).toBeNull()
  })
})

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
