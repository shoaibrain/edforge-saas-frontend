/**
 * Service-URL guard for the student list: `total=true` asks the server to
 * count every matching record, so pages and headlines read its count instead
 * of counting what the browser has loaded.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/api', () => ({ api: {}, apiGet: vi.fn().mockResolvedValue({ items: [], hasMore: false }) }))

import { apiGet } from '../../lib/api'
import { getStudents } from '../academics.service'

const get = apiGet as unknown as ReturnType<typeof vi.fn>

describe('student list URL', () => {
  beforeEach(() => vi.clearAllMocks())

  it('getStudents with total → GET /academics/students?total=true', async () => {
    await getStudents({ schoolId: 'sch-1', status: 'pending', limit: 1, total: true })
    expect(get).toHaveBeenCalledWith('/academics/students', { schoolId: 'sch-1', status: 'pending', limit: 1, total: true })
  })

  it('getStudents without total sends no total', async () => {
    await getStudents({ schoolId: 'sch-1', gradeLevel: '6', limit: 50, cursor: 'c1' })
    expect(get).toHaveBeenCalledWith('/academics/students', { schoolId: 'sch-1', gradeLevel: '6', limit: 50, cursor: 'c1' })
  })

  it('A1: asks the rows for their classrooms and term-to-date attendance in one read', async () => {
    await getStudents({ schoolId: 'sch-1', limit: 200, cursor: 'c2', total: true, sort: 'name', include: ['sections', 'attendanceRate'], academicYearId: 'y83', termId: 't2' })
    expect(get).toHaveBeenCalledWith('/academics/students', {
      schoolId: 'sch-1',
      limit: 200,
      cursor: 'c2',
      total: true,
      sort: 'name',
      include: 'sections,attendanceRate',
      academicYearId: 'y83',
      termId: 't2',
    })
  })

  it('A1: a reader without attendance:view asks for the classrooms alone', async () => {
    await getStudents({ schoolId: 'sch-1', limit: 200, include: ['sections'], academicYearId: 'y83' })
    expect(get).toHaveBeenCalledWith('/academics/students', { schoolId: 'sch-1', limit: 200, include: 'sections', academicYearId: 'y83' })
  })
})
