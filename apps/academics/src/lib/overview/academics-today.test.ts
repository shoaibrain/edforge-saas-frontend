import { describe, expect, it } from 'vitest'
import type { AttendanceOverviewResponse } from '../../services/academics.service'
import { classroomsToday, comingUp, roomCode } from './academics-today'

type Section = AttendanceOverviewResponse['sectionCompletion']['sections'][number]
const sec = (o: Partial<Section> & { sectionId: string }): Section => ({
  sectionNumber: 'A',
  courseName: 'Grade 1',
  studentCount: 20,
  recordedCount: 0,
  isComplete: false,
  ...o,
})
const overview = (sections: Section[], extra: Partial<AttendanceOverviewResponse> = {}) =>
  ({ sectionCompletion: { totalSections: sections.length, sectionsWithAttendance: 0, sections }, ...extra }) as AttendanceOverviewResponse
const href = (id: string, taken: boolean) => `/c/${id}${taken ? '' : '?mark'}`

describe('roomCode', () => {
  it('keeps the name from its first digit, else the name', () => {
    expect(roomCode('Grade 7 A')).toBe('7 A')
    expect(roomCode('Nursery Rose')).toBe('Nursery Rose')
  })
})

describe('classroomsToday', () => {
  it('is null while either read is pending, or when the overview could not count classrooms', () => {
    expect(classroomsToday(undefined, [], false, href)).toBeNull()
    expect(classroomsToday(overview([sec({ sectionId: 'a' })]), undefined, false, href)).toBeNull()
    const unavailable = { sectionCompletion: { totalSections: 0, sectionsWithAttendance: 0, sections: [], unavailable: true } } as unknown as AttendanceOverviewResponse
    expect(classroomsToday(unavailable, [], false, href)).toBeNull()
  })

  it('draws the open classrooms expected today, natural-sorted, with who attended only once taken', () => {
    const rooms = classroomsToday(
      overview([
        sec({ sectionId: 'g10', courseName: 'Grade 10', isComplete: true, presentCount: 18 }),
        sec({ sectionId: 'g2', courseName: 'Grade 2', presentCount: 5 }),
        sec({ sectionId: 'off', courseName: 'Grade 3', expected: false }),
        sec({ sectionId: 'closed', courseName: 'Grade 4' }),
      ]),
      [{ sectionId: 'g10' }, { sectionId: 'g2', sectionName: 'Grade 2 Blue' }, { sectionId: 'off' }, { sectionId: 'closed', isActive: false }],
      false,
      href,
    )!
    expect(rooms.map((r) => r.id)).toEqual(['g2', 'g10'])
    expect(rooms[0]).toMatchObject({ name: 'Grade 2 Blue', code: '2 Blue', grade: 'Grade 2', present: null, taken: false, href: '/c/g2?mark' })
    expect(rooms[1]).toMatchObject({ name: 'Grade 10 A', grade: 'Grade 10', present: 18, taken: true, students: 20, href: '/c/g10' })
  })

  it('counts only the daily-register classrooms under a once-a-day policy', () => {
    const rooms = classroomsToday(
      overview([sec({ sectionId: 'a', keepsDailyRegister: true }), sec({ sectionId: 'b', courseName: 'Grade 2' })], {
        effectiveMode: 'daily_presence',
      } as Partial<AttendanceOverviewResponse>),
      [{ sectionId: 'a' }, { sectionId: 'b' }],
      false,
      href,
    )!
    expect(rooms.map((r) => r.id)).toEqual(['a'])
  })

  it("keeps the overview's own list when the classroom list fails", () => {
    expect(classroomsToday(overview([sec({ sectionId: 'a' })]), undefined, true, href)!.map((r) => r.id)).toEqual(['a'])
  })
})

describe('comingUp', () => {
  const today = '2083-05-10'
  it('merges calendar blocks and upcoming exams, soonest first, once each, at most four', () => {
    const items = comingUp(
      today,
      [
        { blockId: 'b1', blockName: 'Sports day', startDate: '2083-05-20', endDate: '2083-05-20' },
        { blockId: 'b2', blockName: 'Winter break', startDate: '2083-05-01', endDate: '2083-05-15' },
        { blockId: 'b3', blockName: 'Past', startDate: '2083-04-01', endDate: '2083-04-02' },
        { blockId: 'b4', blockName: 'Terminal exam', startDate: '2083-05-25', endDate: '2083-05-30' },
      ],
      [
        { examId: 'e1', examName: 'Terminal Exam', status: 'scheduled', startDate: '2083-05-25', endDate: '2083-05-30' },
        { examId: 'e2', examName: 'Draft', status: 'draft', startDate: '2083-05-12' },
        { examId: 'e3', examName: 'Unit test', status: 'scheduled', startDate: '2083-05-11' },
        { examId: 'e4', examName: 'Begun', status: 'ongoing', startDate: '2083-05-01' },
        { examId: 'e5', examName: 'Final', status: 'scheduled', startDate: '2083-07-01' },
      ],
    )
    expect(items.map((i) => i.title)).toEqual(['Winter break', 'Unit test', 'Sports day', 'Terminal exam'])
    expect(items[0]).toEqual({ id: 'block:b2', title: 'Winter break', start: today, end: '2083-05-15' })
    expect(items[2].end).toBeUndefined()
  })
})
