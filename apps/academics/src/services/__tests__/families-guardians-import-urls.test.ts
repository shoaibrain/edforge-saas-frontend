/**
 * Service-URL guard for the families, guardians and import slice: the
 * generic import (dry run, background job, undo), its jobs and saved mappings, the
 * guardian directory, family search, sibling dismissals and shared contacts.
 * Pins the exact URL and params each call sends.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/api', () => ({
  api: {},
  apiGet: vi.fn().mockResolvedValue({ items: [], hasMore: false, total: 0 }),
  apiPost: vi.fn().mockResolvedValue({}),
  apiPut: vi.fn().mockResolvedValue({}),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))

import { apiGet, apiPost, apiPut } from '../../lib/api'
import {
  dismissSiblingSuggestion,
  getEveryGuardian,
  getGuardianDirectory,
  getImportMappings,
  getSiblingDismissals,
  getStudentImportJob,
  getStudentImportJobs,
  linkSharedContact,
  previewStudentImport,
  saveImportMapping,
  searchFamilies,
  startStudentImport,
  undoStudentImport,
} from '../academics.service'

const get = apiGet as unknown as ReturnType<typeof vi.fn>
const post = apiPost as unknown as ReturnType<typeof vi.fn>
const put = apiPut as unknown as ReturnType<typeof vi.fn>

const SCHOOL = 'sch-1'
const ROWS = [{ firstName: 'Asha', lastName: 'Rai', birthDate: '2015-01-01', gender: 'female', gradeLevel: '3' }]

describe('generic import URLs', () => {
  beforeEach(() => vi.clearAllMocks())

  it('previewStudentImport → POST /academics/students/import with dryRun, and the year when admitting', async () => {
    await previewStudentImport({ students: ROWS, schoolId: SCHOOL })
    expect(post).toHaveBeenLastCalledWith('/academics/students/import', { students: ROWS, schoolId: SCHOOL, dryRun: true })
    await previewStudentImport({ students: ROWS, schoolId: SCHOOL, enrollInAcademicYearId: 'y83' })
    expect(post).toHaveBeenLastCalledWith('/academics/students/import', { students: ROWS, schoolId: SCHOOL, enrollInAcademicYearId: 'y83', dryRun: true })
  })

  it('undoStudentImport → POST /academics/students/import/jobs/:jobId/undo with the school and the row to start from', async () => {
    await undoStudentImport('job-1', { schoolId: SCHOOL, fromRow: 26 })
    expect(post).toHaveBeenCalledWith('/academics/students/import/jobs/job-1/undo', { schoolId: SCHOOL, fromRow: 26 })
  })

  it('startStudentImport → POST /academics/students/import with background and the year', async () => {
    await startStudentImport({ students: ROWS, schoolId: SCHOOL, enrollInAcademicYearId: 'y83' })
    expect(post).toHaveBeenCalledWith('/academics/students/import', { students: ROWS, schoolId: SCHOOL, enrollInAcademicYearId: 'y83', background: true })
  })

  it('getStudentImportJobs → GET /academics/students/import/jobs?schoolId=&limit=', async () => {
    await getStudentImportJobs(SCHOOL, 5)
    expect(get).toHaveBeenCalledWith('/academics/students/import/jobs', { schoolId: SCHOOL, limit: 5 })
  })

  it('getStudentImportJob → GET /academics/students/import/jobs/:jobId?schoolId=', async () => {
    await getStudentImportJob('job-1', SCHOOL)
    expect(get).toHaveBeenCalledWith('/academics/students/import/jobs/job-1', { schoolId: SCHOOL })
  })

  it('getImportMappings → GET /academics/schools/:s/import-mappings; saveImportMapping → PUT …/import-mappings/:source', async () => {
    await getImportMappings(SCHOOL)
    expect(get).toHaveBeenCalledWith(`/academics/schools/${SCHOOL}/import-mappings`)
    await saveImportMapping(SCHOOL, 'other', { columns: { fullName: 'Pupil', gradeLevel: 'Std' } })
    expect(put).toHaveBeenCalledWith(`/academics/schools/${SCHOOL}/import-mappings/other`, { columns: { fullName: 'Pupil', gradeLevel: 'Std' } })
  })
})

describe('guardian and family URLs', () => {
  beforeEach(() => vi.clearAllMocks())

  it('getGuardianDirectory → GET /academics/schools/:s/guardians with search, linkStatus, limit and cursor', async () => {
    await getGuardianDirectory(SCHOOL, { search: 'bina', linkStatus: 'missing', limit: 50, cursor: 'c2' })
    expect(get).toHaveBeenCalledWith(`/academics/schools/${SCHOOL}/guardians`, { search: 'bina', linkStatus: 'missing', limit: 50, cursor: 'c2' })
  })

  it('getEveryGuardian follows the cursor, 100 at a time, until the last page', async () => {
    get.mockResolvedValueOnce({ items: [{ key: 'a' }], hasMore: true, lastEvaluatedKey: 'c2', total: 2 }).mockResolvedValueOnce({ items: [{ key: 'b' }], hasMore: false, total: 2 })
    const all = await getEveryGuardian(SCHOOL)
    expect(all.map((g) => g.key)).toEqual(['a', 'b'])
    expect(get.mock.calls).toEqual([
      [`/academics/schools/${SCHOOL}/guardians`, { limit: 100 }],
      [`/academics/schools/${SCHOOL}/guardians`, { limit: 100, cursor: 'c2' }],
    ])
  })

  it('searchFamilies → GET /academics/schools/:s/families/search?q=&limit=&cursor=', async () => {
    await searchFamilies(SCHOOL, { q: '9801', limit: 20, cursor: 'c2' })
    expect(get).toHaveBeenCalledWith(`/academics/schools/${SCHOOL}/families/search`, { q: '9801', limit: 20, cursor: 'c2' })
  })

  it('getSiblingDismissals → GET, dismissSiblingSuggestion → POST /academics/schools/:s/sibling-dismissals', async () => {
    await getSiblingDismissals(SCHOOL)
    expect(get).toHaveBeenCalledWith(`/academics/schools/${SCHOOL}/sibling-dismissals`)
    await dismissSiblingSuggestion(SCHOOL, ['stu-1', 'stu-2'])
    expect(post).toHaveBeenCalledWith(`/academics/schools/${SCHOOL}/sibling-dismissals`, { studentIds: ['stu-1', 'stu-2'] })
  })

  it('linkSharedContact → POST /academics/schools/:s/contacts with the guardian rows', async () => {
    const members = [{ studentId: 'stu-1', guardianId: 'g-1' }, { studentId: 'stu-2', guardianId: 'g-2' }]
    await linkSharedContact(SCHOOL, members)
    expect(post).toHaveBeenCalledWith(`/academics/schools/${SCHOOL}/contacts`, { members })
  })
})
