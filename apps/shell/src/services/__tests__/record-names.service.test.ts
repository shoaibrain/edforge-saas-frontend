/**
 * Route-shape guard for the by-id name lookups the audit trail uses: exact
 * paths and params, and the name each response yields.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/api', () => ({ apiGet: vi.fn() }))

import { apiGet } from '../../lib/api'
import { getCourseName, getRecordName, getSectionName, getStaffName, getStudentName } from '../record-names.service'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

beforeEach(() => vi.clearAllMocks())

describe('record name routes', () => {
  it('GETs /staff/{staffId} and joins the first name and surname', async () => {
    mock(apiGet).mockResolvedValue({ firstName: 'Rowan', lastSurname: 'Example' })
    await expect(getStaffName('staff-1')).resolves.toBe('Rowan Example')
    expect(apiGet).toHaveBeenLastCalledWith('/staff/staff-1')
  })

  it('GETs /academics/students/{studentId} with the school when known', async () => {
    mock(apiGet).mockResolvedValue({ fullName: 'Avery Example', firstName: 'Avery', lastName: 'Example' })
    await expect(getStudentName('stu-1', 'school-hill')).resolves.toBe('Avery Example')
    expect(apiGet).toHaveBeenLastCalledWith('/academics/students/stu-1', { schoolId: 'school-hill' })
    await getStudentName('stu-1')
    expect(apiGet).toHaveBeenLastCalledWith('/academics/students/stu-1', undefined)
  })

  it('GETs /academics/courses/{courseId} in its school', async () => {
    mock(apiGet).mockResolvedValue({ courseName: 'Mathematics' })
    await expect(getCourseName('course-math', 'school-hill')).resolves.toBe('Mathematics')
    expect(apiGet).toHaveBeenLastCalledWith('/academics/courses/course-math', { schoolId: 'school-hill' })
  })

  it('GETs /academics/sections/{sectionId} in its school, falling back to number and course', async () => {
    mock(apiGet).mockResolvedValue({ sectionName: 'Class 7 Blue', sectionNumber: '7B', courseName: 'Science' })
    await expect(getSectionName('sec-7b', 'school-hill')).resolves.toBe('Class 7 Blue')
    expect(apiGet).toHaveBeenLastCalledWith('/academics/sections/sec-7b', { schoolId: 'school-hill' })
    mock(apiGet).mockResolvedValue({ sectionNumber: '7B', courseName: 'Science' })
    await expect(getSectionName('sec-7b', 'school-hill')).resolves.toBe('7B Science')
  })

  it('reads no course or classroom without its school', async () => {
    await expect(getRecordName({ kind: 'course', id: 'course-math' })).resolves.toBeNull()
    await expect(getRecordName({ kind: 'section', id: 'sec-7b' })).resolves.toBeNull()
    expect(apiGet).not.toHaveBeenCalled()
  })
})
