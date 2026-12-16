import { describe, expect, it } from 'vitest'
import { replaceTeacherInStaff, staffOf } from './replace-teacher'

const tor = (staffId: string) => ({ staffId, classroomPosition: 'TeacherOfRecord' as const })
const asst = (staffId: string) => ({ staffId, classroomPosition: 'AssistantTeacher' as const })

describe('replaceTeacherInStaff', () => {
  it('puts the new teacher in the leaving teacher of record place', () => {
    const r = replaceTeacherInStaff([tor('a'), asst('c')], 'a', 'b')
    expect(r).toEqual({ kind: 'ok', staff: [tor('b'), asst('c')], primaryTeacherId: 'b', promoted: false })
  })

  it('keeps the position of a leaving assistant', () => {
    const r = replaceTeacherInStaff([tor('a'), asst('c')], 'c', 'b')
    expect(r).toMatchObject({ kind: 'ok', staff: [tor('a'), asst('b')], primaryTeacherId: 'a' })
  })

  it('promotes a new teacher already on the classroom when the teacher of record leaves', () => {
    const r = replaceTeacherInStaff([tor('a'), asst('b')], 'a', 'b')
    expect(r).toEqual({ kind: 'ok', staff: [tor('b')], primaryTeacherId: 'b', promoted: true })
  })

  it('only removes a leaving assistant when the new teacher is already there', () => {
    const r = replaceTeacherInStaff([tor('b'), asst('a')], 'a', 'b')
    expect(r).toEqual({ kind: 'ok', staff: [tor('b')], primaryTeacherId: 'b', promoted: false })
  })

  it('reports a classroom the teacher is not on', () => {
    expect(replaceTeacherInStaff([tor('a')], 'x', 'b')).toEqual({ kind: 'absent' })
    expect(replaceTeacherInStaff([tor('a')], 'a', 'a')).toEqual({ kind: 'absent' })
  })
})

describe('staffOf', () => {
  it('reads staff[] without begin dates', () => {
    expect(staffOf({ staff: [{ ...tor('a'), beginDate: '2026-01-01' }] })).toEqual([tor('a')])
  })

  it('falls back to the teacher ids on an older classroom', () => {
    expect(staffOf({ primaryTeacherId: 'a', coTeacherIds: ['c'] })).toEqual([tor('a'), asst('c')])
  })
})
