import { describe, expect, it } from 'vitest'
import type { TimetablePeriodDto } from '@edforge/types/scheduling'
import { teacherLoadRows, teacherNames, timetableBlocks } from '../timetable'

const period = (over: Partial<TimetablePeriodDto>): TimetablePeriodDto => ({
  classPeriodId: 'p1',
  order: 1,
  sectionId: 's1',
  sectionName: 'Class 6 A',
  periodName: 'Period 1',
  startTime: '10:00',
  endTime: '10:45',
  room: '8',
  courseName: 'English',
  staff: [],
  cover: null,
  attendanceTaken: null,
  ...over,
})

describe('the whole-school day', () => {
  it("groups classes by period in the server's order, with each period's own name and times", () => {
    const blocks = timetableBlocks([
      period({ classPeriodId: 'p2', order: 2, periodName: 'Period 2', startTime: '10:45', endTime: '11:30', sectionName: 'Class 6 B' }),
      period({ classPeriodId: 'p1', order: 1, sectionName: 'Class 7 A' }),
    ])
    expect(blocks.map((b) => [b.key, b.order, b.name, b.start, b.end, b.classes.map((c) => c.sectionName)])).toEqual([
      ['p1', 1, 'Period 1', '10:00', '10:45', ['Class 7 A']],
      ['p2', 2, 'Period 2', '10:45', '11:30', ['Class 6 B']],
    ])
  })

  it('sorts the classes in a period by name, not by arrival order', () => {
    const blocks = timetableBlocks([
      period({ sectionId: 'z', sectionName: 'Class 9 B' }),
      period({ sectionId: 'a', sectionName: 'Class 9 A' }),
    ])
    expect(blocks[0].classes.map((c) => c.sectionName)).toEqual(['Class 9 A', 'Class 9 B'])
  })

  it('uses the classroom name when the period has no name, and keeps the seconds out of the time', () => {
    const blocks = timetableBlocks([period({ periodName: null, startTime: '12:00:00', endTime: '13:00:00' })])
    expect([blocks[0].name, blocks[0].start, blocks[0].end]).toEqual(['Class 6 A', '12:00', '13:00'])
  })

  it('has nothing to show without classes', () => {
    expect(timetableBlocks([])).toEqual([])
  })
})

describe("the server's teacher load", () => {
  it('puts the busiest teacher first, then by name', () => {
    expect(
      teacherLoadRows([
        { staffId: 's1', name: 'Anita', periods: 4, covering: 0 },
        { staffId: 's2', name: 'Bikash', periods: 6, covering: 1 },
        { staffId: 's3', name: 'Chandra', periods: 4, covering: 0 },
      ]).map((r) => r.name),
    ).toEqual(['Bikash', 'Anita', 'Chandra'])
  })

  it('counts covering once, as the server sent it, and falls back to the id when unnamed', () => {
    const rows = teacherLoadRows([{ staffId: 's1', periods: 3, covering: 2 }, { staffId: 's2', name: 'Bikash', periods: 3, covering: 0 }])
    expect(rows.map((r) => [r.name ?? r.staffId, r.periods, r.covering])).toEqual([
      ['Bikash', 3, 0],
      ['s1', 3, 2],
    ])
  })

  it('names the primary teacher first and leaves an unnamed colleague out', () => {
    expect(
      teacherNames({
        staff: [
          { role: 'co', staffId: 'a', name: 'Anita' },
          { role: 'primary', staffId: 'b', name: 'Bikash' },
          { role: 'staff', staffId: 'c' },
        ],
      }),
    ).toBe('Bikash, Anita')
  })
})
