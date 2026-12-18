/**
 * Service-URL guard for the course rules, impact, usage, grade-level rules,
 * the isActive and archived PATCH and the archived list: each asserts the
 * exact URL and params the backend serves (courses.controller,
 * grade-level-rules.controller).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/api', () => ({
  api: {},
  apiGet: vi.fn().mockResolvedValue({}),
  apiPost: vi.fn().mockResolvedValue({ errors: [], warnings: [] }),
  apiPatch: vi.fn().mockResolvedValue({}),
}))

import { apiGet, apiPatch, apiPost } from '../../lib/api'
import {
  getCourseCodeAvailability,
  getCourseImpact,
  getCourseUsage,
  getCourses,
  getGradeLevelRules,
  updateCourse,
  validateCourse,
} from '../academics.service'

const get = apiGet as unknown as ReturnType<typeof vi.fn>
const post = apiPost as unknown as ReturnType<typeof vi.fn>
const patch = apiPatch as unknown as ReturnType<typeof vi.fn>
const SCHOOL = '11111111-1111-1111-1111-111111111111'

describe('course URLs', () => {
  beforeEach(() => vi.clearAllMocks())

  it('validateCourse → POST /academics/courses/validate with the school at the top level', async () => {
    const body = { mode: 'create' as const, schoolId: SCHOOL, course: { courseCode: 'NCF-MATH-G68', gradeLevels: ['6'] } }
    await validateCourse(body)
    expect(post).toHaveBeenCalledWith('/academics/courses/validate', body)
  })

  it('getCourseCodeAvailability → GET /academics/courses/code-availability?schoolId&code', async () => {
    await getCourseCodeAvailability(SCHOOL, 'NCF-MATH-G68')
    expect(get).toHaveBeenCalledWith('/academics/courses/code-availability', { schoolId: SCHOOL, code: 'NCF-MATH-G68' })
  })

  it('getCourseImpact → GET /academics/courses/:id/impact?schoolId', async () => {
    await getCourseImpact('c-1', SCHOOL)
    expect(get).toHaveBeenCalledWith('/academics/courses/c-1/impact', { schoolId: SCHOOL })
  })

  it('getCourseUsage → GET /academics/courses/usage?schoolId&academicYearId (school-wide, not per course)', async () => {
    get.mockResolvedValueOnce({ items: [] })
    await getCourseUsage(SCHOOL, 'y-1')
    expect(get).toHaveBeenCalledWith('/academics/courses/usage', { schoolId: SCHOOL, academicYearId: 'y-1' })
  })

  it('getCourseUsage refuses an answer without items (a course read in place of the usage list)', async () => {
    get.mockResolvedValueOnce({ courseId: 'usage', courseName: 'Algebra' })
    await expect(getCourseUsage(SCHOOL, 'y-1')).rejects.toThrow('without items')
  })

  it('getGradeLevelRules → GET /academics/grade-level-rules?schoolId', async () => {
    await getGradeLevelRules(SCHOOL)
    expect(get).toHaveBeenCalledWith('/academics/grade-level-rules', { schoolId: SCHOOL })
  })

  it('updateCourse with isActive → PATCH /academics/courses/:id?schoolId= { isActive }', async () => {
    await updateCourse('c-1', SCHOOL, { isActive: false })
    expect(patch).toHaveBeenCalledWith(`/academics/courses/c-1?schoolId=${SCHOOL}`, { isActive: false })
  })

  it('updateCourse with archived → PATCH /academics/courses/:id?schoolId= { archived } (archive and unarchive)', async () => {
    await updateCourse('c-1', SCHOOL, { archived: true })
    expect(patch).toHaveBeenCalledWith(`/academics/courses/c-1?schoolId=${SCHOOL}`, { archived: true })
    await updateCourse('c-1', SCHOOL, { archived: false })
    expect(patch).toHaveBeenLastCalledWith(`/academics/courses/c-1?schoolId=${SCHOOL}`, { archived: false })
  })

  it("getCourses passes archived as the list's own param ('true' lists only archived courses)", async () => {
    await getCourses({ schoolId: SCHOOL, archived: 'true', limit: 200 })
    expect(get).toHaveBeenCalledWith('/academics/courses', { schoolId: SCHOOL, archived: 'true', limit: 200 })
  })

  it('the course count reads one row with the filters; the first page carries total', async () => {
    await getCourses({ schoolId: SCHOOL, isActive: true, limit: 1 })
    expect(get).toHaveBeenCalledWith('/academics/courses', { schoolId: SCHOOL, isActive: true, limit: 1 })
  })
})
