import { describe, expect, it } from 'vitest'
import { parseClassroomSearch } from './classroom-search'

describe('parseClassroomSearch', () => {
  it('opens Take attendance from the old attendance links', () => {
    expect(parseClassroomSearch({ tab: 'progress', view: 'attendance' })).toMatchObject({ tab: 'progress', mode: 'attendance' })
    expect(parseClassroomSearch({ tab: 'attendance' })).toMatchObject({ tab: 'progress', mode: 'attendance' })
  })

  it('opens the Marks lens from the old gradebook links', () => {
    const fromView = parseClassroomSearch({ tab: 'progress', view: 'gradebook' })
    expect(fromView).toMatchObject({ tab: 'progress', lens: undefined, mode: undefined })
    expect(parseClassroomSearch({ tab: 'grades', lens: 'register' })).toMatchObject({ tab: 'progress', lens: undefined })
  })

  it('keeps the Progress state and drops anything invalid', () => {
    const s = parseClassroomSearch({ tab: 'progress', lens: 'register', focus: 'blank', term: 'abc', date: '2026-11-17', mode: 'attendance' })
    expect(s).toMatchObject({ tab: 'progress', lens: 'register', focus: 'blank', term: 'abc', date: '2026-11-17', mode: 'attendance' })
    expect(parseClassroomSearch({ tab: 'nope', lens: 'x', date: '17/11/2026', mode: 'publish', student: 'not-a-uuid' })).toEqual({
      tab: undefined,
      roster: undefined,
      focus: undefined,
      grade: undefined,
      student: undefined,
      mode: undefined,
      term: undefined,
      lens: undefined,
      date: undefined,
      assessment: undefined,
      item: undefined,
      type: undefined,
    })
  })

  it('keeps the marks and finalize steps', () => {
    expect(parseClassroomSearch({ tab: 'progress', mode: 'marks', assessment: 'cw:abc' })).toMatchObject({ mode: 'marks', assessment: 'cw:abc' })
    expect(parseClassroomSearch({ tab: 'progress', mode: 'finalize' })).toMatchObject({ mode: 'finalize' })
  })

  it('does not turn a People step into attendance', () => {
    expect(parseClassroomSearch({ tab: 'people', mode: 'add', view: 'attendance' })).toMatchObject({ tab: 'people', mode: 'add' })
  })

  it('opens the stream by default and Progress with view=progress, only without a workspace', () => {
    expect(parseClassroomSearch({}).view).toBeUndefined()
    expect(parseClassroomSearch({ view: 'stream' }).view).toBeUndefined()
    expect(parseClassroomSearch({ view: 'progress' })).toMatchObject({ view: 'progress', tab: undefined })
    expect(parseClassroomSearch({ view: 'progress', tab: 'people' }).view).toBeUndefined()
  })
})
