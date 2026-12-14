import { describe, expect, it } from 'vitest'
import { setupStatus, type SetupFacts } from '../status'

const ready: SetupFacts = {
  hasCurrentYear: true,
  enabledGrades: ['1', '2', '3'],
  classrooms: 4,
  profile: { bell: { name: 'Regular day' }, gradeBells: [] },
  rooms: 2,
}

describe('setupStatus (SET-B1)', () => {
  it('is ready on every step when each read says so', () => {
    expect(setupStatus(ready)).toEqual({ year: 'done', classes: 'done', day: 'done', rooms: 'done' })
  })

  it('has not started anything for a new school', () => {
    expect(setupStatus({ hasCurrentYear: false, enabledGrades: [], classrooms: null, profile: null, rooms: 0 })).toEqual({
      year: 'todo',
      classes: 'todo',
      day: 'todo',
      rooms: 'todo',
    })
  })

  it('asks to check classes when there are fewer classrooms than grades, or the count is unknown', () => {
    expect(setupStatus({ ...ready, classrooms: 2 }).classes).toBe('check')
    expect(setupStatus({ ...ready, classrooms: 0 }).classes).toBe('check')
    expect(setupStatus({ ...ready, classrooms: null }).classes).toBe('check')
    expect(setupStatus({ ...ready, classrooms: 3 }).classes).toBe('done')
  })

  it('asks to check classes that exist with no grades saved', () => {
    expect(setupStatus({ ...ready, enabledGrades: [], classrooms: 5 }).classes).toBe('check')
  })

  it('counts the school day ready when shifts cover every enabled grade', () => {
    const shifts = [{ gradeLevels: ['1', '2'] }, { gradeLevels: ['3'] }]
    expect(setupStatus({ ...ready, profile: { bell: null, gradeBells: shifts } }).day).toBe('done')
  })

  it('asks to check the school day when a grade has no shift', () => {
    expect(setupStatus({ ...ready, profile: { bell: null, gradeBells: [{ gradeLevels: ['1'] }] } }).day).toBe('check')
    expect(setupStatus({ ...ready, enabledGrades: [], profile: { bell: null, gradeBells: [{ gradeLevels: ['1'] }] } }).day).toBe('check')
  })

  it('treats no bell and no shifts, or no calendar row today, as not started', () => {
    expect(setupStatus({ ...ready, profile: { bell: null, gradeBells: [] } }).day).toBe('todo')
    expect(setupStatus({ ...ready, profile: { bell: null } }).day).toBe('todo')
    expect(setupStatus({ ...ready, profile: null }).day).toBe('todo')
  })

  it('reads rooms and the year from their own reads', () => {
    expect(setupStatus({ ...ready, rooms: 0 }).rooms).toBe('todo')
    expect(setupStatus({ ...ready, hasCurrentYear: false }).year).toBe('todo')
  })

  it('reads the live bells on a holiday, when today\'s profile has no bell (#1062)', () => {
    const holiday = { ...ready, profile: { bell: null, gradeBells: [] } }
    expect(setupStatus(holiday).day).toBe('todo')
    expect(setupStatus({ ...holiday, liveBells: [{ gradeLevels: ['1', '2'] }, { gradeLevels: ['3'] }] }).day).toBe('done')
    expect(setupStatus({ ...holiday, liveBells: [{ gradeLevels: ['1'] }] }).day).toBe('check')
    expect(setupStatus({ ...holiday, liveBells: [{ gradeLevels: [] }] }).day).toBe('done')
  })
})
