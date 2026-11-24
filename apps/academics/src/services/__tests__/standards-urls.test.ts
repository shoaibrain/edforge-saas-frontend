/**
 * Service-URL guard for the learning standards routes: each asserts the exact
 * URL, query and body the backend serves (content-standards.controller,
 * learning-standards.controller, standards-import.controller,
 * course-standards-migration.controller). Every route takes `schoolId` in the
 * query, where the permission guard reads it.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/api', () => ({
  api: {},
  apiGet: vi.fn().mockResolvedValue({ items: [] }),
  apiPost: vi.fn().mockResolvedValue({}),
}))

import { apiGet, apiPost } from '../../lib/api'
import {
  createContentStandard,
  getContentStandards,
  getLearningStandards,
  getStandardsCoverage,
  importLearningStandards,
  migrateCourseStandards,
} from '../standards.service'

const get = apiGet as unknown as ReturnType<typeof vi.fn>
const post = apiPost as unknown as ReturnType<typeof vi.fn>
const SCHOOL = '11111111-1111-1111-1111-111111111111'
const FRAMEWORK = '55555555-5555-5555-5555-555555555555'

describe('standards URLs', () => {
  beforeEach(() => vi.clearAllMocks())

  it('getContentStandards → GET /academics/content-standards?schoolId', async () => {
    await getContentStandards(SCHOOL)
    expect(get).toHaveBeenCalledWith('/academics/content-standards', { schoolId: SCHOOL })
  })

  it('getLearningStandards → GET /academics/learning-standards?schoolId (every framework, filtered in the browser)', async () => {
    await getLearningStandards(SCHOOL)
    expect(get).toHaveBeenCalledWith('/academics/learning-standards', { schoolId: SCHOOL })
  })

  it('getStandardsCoverage → GET /academics/learning-standards/coverage?schoolId&academicYearId', async () => {
    await getStandardsCoverage(SCHOOL, 'y-1')
    expect(get).toHaveBeenCalledWith('/academics/learning-standards/coverage', { schoolId: SCHOOL, academicYearId: 'y-1' })
  })

  it('createContentStandard → POST /academics/content-standards?schoolId= { title, version }', async () => {
    await createContentStandard(SCHOOL, { title: 'National Curriculum Framework', version: '2076' })
    expect(post).toHaveBeenCalledWith(`/academics/content-standards?schoolId=${SCHOOL}`, { title: 'National Curriculum Framework', version: '2076' })
  })

  it('importLearningStandards → POST /academics/content-standards/:id/import?schoolId= with the CSV and dryRun', async () => {
    await importLearningStandards(SCHOOL, FRAMEWORK, { format: 'csv', csv: 'code,description\nS1,Reads', dryRun: true })
    expect(post).toHaveBeenCalledWith(`/academics/content-standards/${FRAMEWORK}/import?schoolId=${SCHOOL}`, {
      format: 'csv',
      csv: 'code,description\nS1,Reads',
      dryRun: true,
    })
  })

  it('migrateCourseStandards → POST /academics/courses/standards/migrate?schoolId=, a dry run without confirm', async () => {
    await migrateCourseStandards(SCHOOL, { detail: true })
    expect(post).toHaveBeenCalledWith(`/academics/courses/standards/migrate?schoolId=${SCHOOL}`, { detail: true })
    await migrateCourseStandards(SCHOOL, { confirm: true, detail: true })
    expect(post).toHaveBeenLastCalledWith(`/academics/courses/standards/migrate?schoolId=${SCHOOL}`, { confirm: true, detail: true })
  })
})
