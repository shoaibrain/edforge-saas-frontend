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
})
