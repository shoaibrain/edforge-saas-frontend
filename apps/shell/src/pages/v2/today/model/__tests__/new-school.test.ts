import { describe, expect, it } from 'vitest'
import { SETUP_STEPS, newSchoolView, setupCopy, thenSentence, type SetupStep } from '../new-school'

const having = (...done: SetupStep[]) => Object.fromEntries(SETUP_STEPS.map((s) => [s, done.includes(s)])) as Record<SetupStep, boolean>
const all = having(...SETUP_STEPS)
const facts = { today: '2026-08-12', firstDay: '2026-08-24', ranBefore: false }

describe('newSchoolView', () => {
  it('is empty with only the school details, and asks for the year', () => {
    const view = newSchoolView({ ...facts, firstDay: null, has: having('details') })
    expect(view).toMatchObject({ view: 'empty', next: 'year', done: ['details'] })
    expect(view && 'later' in view && thenSentence(view.later)).toBe('Then grades and classes, the school day, staff, students, the timetable and fees.')
  })

  it('is part-way while any step has no records', () => {
    expect(newSchoolView({ ...facts, has: having('details', 'year', 'classes', 'day') })).toMatchObject({ view: 'part-way', next: 'staff', later: ['students', 'timetable', 'fees'] })
  })

  it('counts down once every step has records', () => {
    expect(newSchoolView({ ...facts, has: all })).toEqual({ view: 'countdown' })
  })

  it('is the first morning on the first day, whatever is left', () => {
    expect(newSchoolView({ ...facts, today: '2026-08-24', has: having('details', 'year') })).toEqual({ view: 'first-morning' })
  })

  it('gives way to the ordinary Today from the next day, and for a school that ran before', () => {
    expect(newSchoolView({ ...facts, today: '2026-08-25', has: all })).toBeNull()
    expect(newSchoolView({ ...facts, ranBefore: true, has: having('details') })).toBeNull()
  })
})

describe('setupCopy', () => {
  it.each([
    [3, 'All 3 classes have a homeroom teacher, and no students yet.'],
    [1, '1 of 3 classes have a homeroom teacher, and there are no students yet.'],
  ])('with %i homeroom teachers for 3 classes, says only that', (homerooms, line) => {
    expect(setupCopy('students', [], 'admin', 'Alder Ridge', 3, homerooms)?.line).toBe(line)
  })
})
