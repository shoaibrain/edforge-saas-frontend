/**
 * Service-URL guard for the students slice: list sort, the historical read,
 * duplicate candidates, merge (dry run and apply), admission, re-enroll and
 * movements. Pins the exact URL and params each call sends.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/api', () => ({
  api: {},
  apiGet: vi.fn().mockResolvedValue({ items: [], hasMore: false }),
  apiPost: vi.fn().mockResolvedValue({}),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))

import { apiGet, apiPost } from '../../lib/api'
import { admitStudent, getDuplicateCandidates, getMovements, getStudentAtSchool, getStudents, mergeStudents, reEnrollStudent } from '../academics.service'
import type { AdmissionBody } from '../../types/wave1'

const get = apiGet as unknown as ReturnType<typeof vi.fn>
const post = apiPost as unknown as ReturnType<typeof vi.fn>

const SCHOOL = 'sch-1'
const YEAR = 'y83'
const STUDENT = 'stu-1'

describe('student service URLs', () => {
  beforeEach(() => vi.clearAllMocks())

  it('getStudents with a sort → GET /academics/students?sort=', async () => {
    await getStudents({ schoolId: SCHOOL, limit: 200, total: true, sort: 'name' })
    expect(get).toHaveBeenCalledWith('/academics/students', { schoolId: SCHOOL, limit: 200, total: true, sort: 'name' })
  })

  it('a search goes as search=, which the server matches against guardian phones too', async () => {
    await getStudents({ schoolId: SCHOOL, searchTerm: '9801', limit: 200 })
    expect(get).toHaveBeenCalledWith('/academics/students', { schoolId: SCHOOL, search: '9801', limit: 200 })
  })

  it('getStudentAtSchool → GET /academics/students/:id?schoolId=', async () => {
    await getStudentAtSchool(STUDENT, SCHOOL)
    expect(get).toHaveBeenCalledWith(`/academics/students/${STUDENT}`, { schoolId: SCHOOL })
  })

  it('getDuplicateCandidates → GET /academics/students/duplicate-candidates, with the cursor for the next page', async () => {
    await getDuplicateCandidates(SCHOOL)
    expect(get).toHaveBeenLastCalledWith('/academics/students/duplicate-candidates', { schoolId: SCHOOL, limit: 50 })
    await getDuplicateCandidates(SCHOOL, 'c2')
    expect(get).toHaveBeenLastCalledWith('/academics/students/duplicate-candidates', { schoolId: SCHOOL, limit: 50, cursor: 'c2' })
  })

  it('mergeStudents → POST /academics/students/:survivorId/merge with the duplicate in the body', async () => {
    await mergeStudents(STUDENT, { schoolId: SCHOOL, duplicateStudentId: 'stu-2', dryRun: true })
    expect(post).toHaveBeenLastCalledWith(`/academics/students/${STUDENT}/merge`, { schoolId: SCHOOL, duplicateStudentId: 'stu-2', dryRun: true })
    await mergeStudents(STUDENT, { schoolId: SCHOOL, duplicateStudentId: 'stu-2', reason: 'Same child' })
    expect(post).toHaveBeenLastCalledWith(`/academics/students/${STUDENT}/merge`, { schoolId: SCHOOL, duplicateStudentId: 'stu-2', reason: 'Same child' })
  })

  it('admitStudent → POST /academics/schools/:s/years/:y/admissions with the body as given', async () => {
    const body: AdmissionBody = {
      requestId: '00000000-0000-4000-8000-000000000001',
      student: { firstName: 'Asha', lastName: 'Rai', dateOfBirth: '2017-05-01', gender: 'female', schoolId: SCHOOL, currentGradeLevel: '4' } as AdmissionBody['student'],
      enrollment: { gradeLevel: '4', enrollmentType: 'new', enrollmentDate: '2026-11-18' } as AdmissionBody['enrollment'],
      family: { familyId: 'fam-1' },
    }
    await admitStudent(SCHOOL, YEAR, body)
    expect(post).toHaveBeenCalledWith(`/academics/schools/${SCHOOL}/years/${YEAR}/admissions`, body)
  })

  it('reEnrollStudent → POST /academics/schools/:s/years/:y/students/:id/re-enroll', async () => {
    await reEnrollStudent(SCHOOL, YEAR, STUDENT, { gradeLevel: '5', entryDate: '2026-11-18', enrollmentType: 'returning' })
    expect(post).toHaveBeenCalledWith(`/academics/schools/${SCHOOL}/years/${YEAR}/students/${STUDENT}/re-enroll`, { gradeLevel: '5', entryDate: '2026-11-18', enrollmentType: 'returning' })
  })

  it('getMovements → GET /academics/schools/:s/movements?from&to&limit, with the cursor for the next page', async () => {
    await getMovements(SCHOOL, { from: '2026-04-14', to: '2026-11-18' })
    expect(get).toHaveBeenLastCalledWith(`/academics/schools/${SCHOOL}/movements`, { from: '2026-04-14', to: '2026-11-18', limit: 200 })
    await getMovements(SCHOOL, { from: '2026-04-14', to: '2026-11-18', cursor: 'c2' })
    expect(get).toHaveBeenLastCalledWith(`/academics/schools/${SCHOOL}/movements`, { from: '2026-04-14', to: '2026-11-18', limit: 200, cursor: 'c2' })
  })
})
