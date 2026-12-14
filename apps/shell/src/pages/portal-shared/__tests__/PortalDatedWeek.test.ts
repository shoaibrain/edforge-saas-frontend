import { describe, expect, it } from 'vitest'
import { datedWeekFrom } from '../PortalDatedWeek'
import { itemsForStudent, type PortalTimetableItem } from '../../../hooks/usePortalTimetable'

const item = (over: Partial<PortalTimetableItem>): PortalTimetableItem => ({
  date: '2026-12-14', order: 1, classPeriodId: 'p1', periodName: 'P1', startTime: '09:00', endTime: '09:45',
  sectionId: 's1', sectionName: 'Sec', courseName: 'Maths', room: 'R1', ...over,
})

describe('datedWeekFrom', () => {
  it('drops non-school days and orders periods by start', () => {
    const items = [item({}), item({ date: '2026-12-15', classPeriodId: 'p0', startTime: '08:00', endTime: '08:40', periodName: 'P0' }), item({ date: '2026-12-19' })]
    const w = datedWeekFrom(items, ['2026-12-14', '2026-12-15', '2026-12-19'], ['2026-12-19'], 'en')
    expect(w.days.map((d) => d.id)).toEqual(['2026-12-14', '2026-12-15'])
    expect(w.periods.map((p) => p.id)).toEqual(['p0', 'p1'])
    expect(w.cells).toHaveLength(2)
  })
})

describe('itemsForStudent', () => {
  it('narrows to one child only when rows carry student ids', () => {
    const rows = [item({ studentId: 'a' }), item({ studentId: 'b' })]
    expect(itemsForStudent(rows, 'a')).toHaveLength(1)
    expect(itemsForStudent([item({})], 'a')).toHaveLength(1)
  })
})
