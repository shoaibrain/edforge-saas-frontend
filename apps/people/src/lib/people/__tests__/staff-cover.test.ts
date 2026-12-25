import { describe, expect, it } from 'vitest'
import type { SectionTimetableResponseDto, TimetablePeriodDto } from '@aibrains/shared-types'
import { coversBySubstitute, staffCoverOf, uncoveredToday } from '../staff-cover'

const period = (over: Partial<TimetablePeriodDto>): TimetablePeriodDto => ({
  order: 1, classPeriodId: 'p1', periodName: 'Period 1', startTime: '09:30', endTime: '10:15', sectionId: 's1', sectionName: 'Grade 5 A', courseName: 'Spanish', room: 'Room 105',
  staff: [], cover: null, attendanceTaken: null, ...over,
})
const day = (periods: TimetablePeriodDto[], over: Partial<SectionTimetableResponseDto> = {}): SectionTimetableResponseDto =>
  ({ date: '2027-02-10', schoolId: 'school', isSchoolDay: true, bell: null, periods, ...over }) as SectionTimetableResponseDto
const opts = (out: string[] = []) => ({ labelOf: (p: TimetablePeriodDto) => p.sectionName.replace(/^Grade /, ''), now: '10:48', isOut: (id: string) => out.includes(id) })

describe('staffCoverOf', () => {
  it('lists the substitute of each of the person’s classes, once each', () => {
    const d = day([
      period({ sectionId: 'a', staff: [{ staffId: 'ryan', role: 'primary' }], cover: { substituteStaffId: 'py', substituteName: 'Paige Young', absentStaffId: 'ryan' }, sectionName: 'Grade 10 A', courseName: 'Science' }),
      period({ sectionId: 'b', order: 2, staff: [{ staffId: 'ryan', role: 'primary' }], cover: { substituteStaffId: 'wl', substituteName: 'Walter Lawson', absentStaffId: 'ryan' }, sectionName: 'Grade 11 B', courseName: 'Science' }),
      period({ sectionId: 'c', staff: [{ staffId: 'kyle', role: 'primary' }] }),
    ])
    const c = staffCoverOf(d, 'ryan', opts(['ryan']))!
    expect(c.teaches).toBe(true)
    expect(c.uncovered).toEqual([])
    expect(coversBySubstitute(c.covered).map((g) => [g.by, g.classes.map((x) => `${x.label} ${x.subject}`)])).toEqual([['Paige Young', ['10 A Science']], ['Walter Lawson', ['11 B Science']]])
  })

  it('a class whose teachers are all out and that has not ended needs a cover; one that ended does not', () => {
    const d = day([
      period({ sectionId: 'early', endTime: '10:15', staff: [{ staffId: 'paige', role: 'primary' }] }),
      period({ sectionId: 'art', classPeriodId: 'p2', periodName: 'Period 2', endTime: '11:00', courseName: 'Art', room: 'Room 107', sectionName: 'Grade 6 A', staff: [{ staffId: 'paige', role: 'primary' }] }),
      period({ sectionId: 'co', endTime: '12:00', staff: [{ staffId: 'paige', role: 'primary' }, { staffId: 'claire', role: 'co' }] }),
    ])
    const c = staffCoverOf(d, 'paige', opts(['paige']))!
    expect(c.uncovered).toEqual([{ sectionId: 'art', classPeriodId: 'p2', label: '6 A', subject: 'Art', period: 'Period 2', room: 'Room 107' }])
    expect(uncoveredToday([c, undefined])).toHaveLength(1)
  })

  it('takes the server’s coverNeeded for someone on leave with nobody named', () => {
    const d = day([period({ endTime: '15:00', staff: [{ staffId: 'al', role: 'primary' }], coverNeeded: { absentStaffId: 'al' } })])
    expect(staffCoverOf(d, 'al', opts(['al']))!.uncovered).toHaveLength(1)
  })

  it('says nothing when the timetable is unknown or the server could not read leave, and No classes when the person teaches none', () => {
    expect(staffCoverOf(undefined, 'x', opts())).toBeUndefined()
    expect(staffCoverOf(day([], { coverUnavailable: true }), 'x', opts())).toBeUndefined()
    expect(staffCoverOf(day([]), 'x', opts())).toEqual({ covered: [], uncovered: [], teaches: false })
  })

  it('keeps whether the person has classrooms apart from whether they teach today', () => {
    expect(staffCoverOf(day([]), 'x', { ...opts(), hasClassrooms: true })).toMatchObject({ teaches: false, hasClassrooms: true })
    expect(staffCoverOf(day([]), 'x', { ...opts(), hasClassrooms: false })).toMatchObject({ teaches: false, hasClassrooms: false })
  })
})
