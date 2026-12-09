/**
 * The year's open classrooms come from `GET /academics/sections/summary` with
 * their classwork (#1628 R4B-2): one read, the same set the Classrooms list
 * shows. The classwork count is never a made-up zero.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/api', () => ({ apiGet: vi.fn() }))

import { apiGet } from '../../lib/api'
import { classroomsWithoutClasswork, getYearClassrooms, type YearClassroom } from '../home.service'

const get = apiGet as unknown as ReturnType<typeof vi.fn>

const classwork = (hasAnyThisTerm: boolean | null) => ({
  byStatus: null, byType: null, dueNext7Days: null, topicsCount: null, lastPublishedAt: null, hasAnyThisTerm,
})
const room = (sectionId: string, work: YearClassroom['classwork']): YearClassroom => ({
  sectionId, sectionNumber: '1', sectionName: sectionId, courseName: null, courseCode: null, currentEnrollment: 30, ...(work !== undefined && { classwork: work }),
})

describe('getYearClassrooms', () => {
  beforeEach(() => get.mockReset())

  it('reads the year from the classroom summary with classwork, and maps each classroom', async () => {
    get.mockResolvedValue({
      schoolId: 's1', date: '2026-12-07', termId: null,
      items: [
        { sectionId: 'a', sectionName: 'Grade 1 A', courseName: 'Grade 1', studentCount: 32, attendance: { recordedCount: 0, byStatus: {}, state: 'not_started' }, gradebook: null, classwork: classwork(false) },
        { sectionId: 'b', sectionNumber: '2', courseCode: 'SCI', studentCount: 0, attendance: { recordedCount: 0, byStatus: {}, state: 'empty' }, gradebook: null },
      ],
    })
    const rooms = await getYearClassrooms('s1', 'ay1')
    expect(get).toHaveBeenCalledWith('/academics/sections/summary', { schoolId: 's1', academicYearId: 'ay1', include: 'classwork' }, undefined)
    expect(rooms).toEqual([
      { sectionId: 'a', sectionNumber: '', sectionName: 'Grade 1 A', courseName: 'Grade 1', courseCode: null, currentEnrollment: 32, classwork: classwork(false) },
      { sectionId: 'b', sectionNumber: '2', sectionName: null, courseName: null, courseCode: 'SCI', currentEnrollment: 0 },
    ])
  })
})

describe('classroomsWithoutClasswork', () => {
  it('counts the classrooms whose term has no classwork', () => {
    expect(classroomsWithoutClasswork([room('a', classwork(false)), room('b', classwork(true)), room('c', classwork(false))])).toBe(2)
  })

  it('counts only the known ones, and only those asked for', () => {
    const rooms = [room('a', classwork(false)), room('b', classwork(null)), room('c', null), room('d', undefined), room('e', classwork(false))]
    expect(classroomsWithoutClasswork(rooms)).toBe(2)
    expect(classroomsWithoutClasswork(rooms, new Set(['a', 'b']))).toBe(1)
  })

  it('is null, not zero, when no classroom’s classwork is known', () => {
    expect(classroomsWithoutClasswork(undefined)).toBeNull()
    expect(classroomsWithoutClasswork([room('a', null), room('b', undefined), room('c', classwork(null))])).toBeNull()
    expect(classroomsWithoutClasswork([room('a', classwork(false))], new Set(['z']))).toBeNull()
  })

  it('is zero when every known classroom has classwork', () => {
    expect(classroomsWithoutClasswork([room('a', classwork(true))])).toBe(0)
  })
})
