/**
 * CORE-0.F01 — student, guardian, family, portal-account and enrollment
 * lifecycle requests from the Academics service, checked against the API-B
 * route list and the shared-types schemas the controllers validate with.
 * Routes whose controller takes an inline body type are checked for method
 * and path only.
 */
import { describe, it, beforeEach, vi } from 'vitest'
import {
  createStudentSchema,
  updateStudentSchema,
  studentDescriptorPatchSchema,
  createParentAccountSchema,
  createStudentAccountSchema,
  createFamilySchema,
  updateFamilySchema,
  addFamilyMemberSchema,
  withdrawStudentSchema,
  transferStudentSchema,
} from '@aibrains/shared-types'
import { captureRequests, sentBy, expectRouted, expectBody, type CapturedRequest } from './harness'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }))
vi.mock('@edforge/auth', () => ({
  getIdToken: async () => `e30.${btoa('{"custom:tenantId":"tenant-contract"}')}.sig`,
}))

import * as academics from '../../apps/academics/src/services/academics.service'

const SCHOOL = '5d2f8e11-2c4b-4b8a-8f0e-3c9a7b6d5e02'
const OTHER_SCHOOL = '9c8b7a6d-5e4f-4a3b-8c2d-1e0f9a8b7c03'
const STUDENT = '3e4f5a6b-7c8d-4e9f-8a1b-2c3d4e5f6a04'
const USER = '0b6c1a52-4d39-4f7e-9a51-7a3f2c1d0e01'
const YEAR = 'year-contract-1'
const FAMILY = 'fam-contract-1'
const JOB = 'job-contract-1'

let captured: CapturedRequest[]
beforeEach(() => {
  captured = captureRequests()
})

describe('academics.service — student record', () => {
  it('getStudents', async () => {
    expectRouted(
      await sentBy(captured, () => academics.getStudents({ schoolId: SCHOOL, gradeLevel: '5', limit: 50 } as never)),
      '/academics/students',
    )
  })

  it('getStudent', async () => {
    expectRouted(await sentBy(captured, () => academics.getStudent(STUDENT, SCHOOL)), '/academics/students/{studentId}')
  })

  it('getStudentProfile', async () => {
    expectRouted(
      await sentBy(captured, () => academics.getStudentProfile(STUDENT, SCHOOL)),
      '/academics/students/{studentId}/profile',
    )
  })

  it('createStudent', async () => {
    const req = await sentBy(captured, () =>
      academics.createStudent({
        firstName: 'Synthetic',
        lastName: 'Student',
        dateOfBirth: '2015-03-10',
        gender: 'female',
        schoolId: SCHOOL,
        currentGradeLevel: '5',
        guardians: [
          {
            relationship: 'mother',
            firstName: 'Synthetic',
            lastName: 'Guardian',
            email: 'synthetic.guardian@example.test',
            isPrimary: true,
            hasPortalAccess: false,
            canPickup: true,
          },
        ],
      } as never),
    )
    expectRouted(req, '/academics/students')
    expectBody(req, createStudentSchema)
  })

  it('updateStudent', async () => {
    const req = await sentBy(captured, () =>
      academics.updateStudent(STUDENT, { preferredName: 'Syn' } as never, SCHOOL),
    )
    expectRouted(req, '/academics/students/{studentId}')
    expectBody(req, updateStudentSchema)
  })

  it('updateStudentDescriptors', async () => {
    const req = await sentBy(captured, () =>
      academics.updateStudentDescriptors(STUDENT, {
        sexDescriptor: 'uri://ed-fi.org/SexDescriptor#Female',
        isTransferred: false,
      }),
    )
    expectRouted(req, '/academics/students/{studentId}/descriptors')
    expectBody(req, studentDescriptorPatchSchema)
  })

  it('deleteStudent', async () => {
    expectRouted(await sentBy(captured, () => academics.deleteStudent(STUDENT, SCHOOL)), '/academics/students/{studentId}')
  })

  it('checkDuplicateStudents', async () => {
    expectRouted(
      await sentBy(captured, () =>
        academics.checkDuplicateStudents({
          firstName: 'Synthetic',
          lastName: 'Student',
          dateOfBirth: '2015-03-10',
          schoolId: SCHOOL,
        }),
      ),
      '/academics/students/check-duplicate',
    )
  })

  it('importStudentsCsv', async () => {
    expectRouted(
      await sentBy(captured, () => academics.importStudentsCsv({ students: [{ firstName: 'Syn' }], schoolId: SCHOOL })),
      '/academics/students/import',
    )
  })

  it('previewIemisImport', async () => {
    expectRouted(
      await sentBy(captured, () => academics.previewIemisImport({ schoolId: SCHOOL, rows: [] } as never)),
      '/academics/students/import/iemis',
    )
  })

  it('startIemisImport', async () => {
    expectRouted(
      await sentBy(captured, () => academics.startIemisImport({ schoolId: SCHOOL, rows: [] } as never)),
      '/academics/students/import/iemis',
    )
  })

  it('getIemisImportJob', async () => {
    expectRouted(
      await sentBy(captured, () => academics.getIemisImportJob(JOB)),
      '/academics/students/import/iemis/jobs/{jobId}',
    )
  })
})

describe('academics.service — guardians and portal accounts', () => {
  it('createParentAccount', async () => {
    const req = await sentBy(captured, () =>
      academics.createParentAccount({
        email: 'synthetic.parent@example.test',
        firstName: 'Synthetic',
        lastName: 'Parent',
        schoolId: SCHOOL,
        studentId: STUDENT,
        guardianId: 'grd-contract-1',
      }),
    )
    expectRouted(req, '/users/parent-accounts')
    expectBody(req, createParentAccountSchema)
  })

  it('createStudentAccount', async () => {
    const req = await sentBy(captured, () =>
      academics.createStudentAccount({
        email: 'synthetic.student@example.test',
        firstName: 'Synthetic',
        lastName: 'Student',
        schoolId: SCHOOL,
        studentId: STUDENT,
      }),
    )
    expectRouted(req, '/users/student-accounts')
    expectBody(req, createStudentAccountSchema)
  })

  it('linkGuardianToUser', async () => {
    expectRouted(
      await sentBy(captured, () =>
        academics.linkGuardianToUser(
          STUDENT,
          { userId: USER, guardianEmail: 'synthetic.parent@example.test' },
          SCHOOL,
        ),
      ),
      '/academics/students/{studentId}/link-guardian',
    )
  })
})

describe('academics.service — families', () => {
  it('getStudentFamily', async () => {
    expectRouted(
      await sentBy(captured, () => academics.getStudentFamily(STUDENT, SCHOOL)),
      '/academics/students/{studentId}/family',
    )
  })

  it('listFamilies', async () => {
    expectRouted(
      await sentBy(captured, () => academics.listFamilies(SCHOOL, { namePrefix: 'Syn' })),
      '/academics/schools/{schoolId}/families',
    )
  })

  it('getFamilyMembers', async () => {
    expectRouted(
      await sentBy(captured, () => academics.getFamilyMembers(SCHOOL, FAMILY)),
      '/academics/schools/{schoolId}/families/{familyId}/members',
    )
  })

  it('createFamily', async () => {
    const req = await sentBy(captured, () =>
      academics.createFamily(SCHOOL, {
        schoolId: SCHOOL,
        name: 'Synthetic Family',
        primaryContact: { name: 'Synthetic Guardian', phone: '9800000000' },
      }),
    )
    expectRouted(req, '/academics/schools/{schoolId}/families')
    expectBody(req, createFamilySchema)
  })

  it('updateFamily', async () => {
    const req = await sentBy(captured, () => academics.updateFamily(SCHOOL, FAMILY, { notes: 'Two siblings' }))
    expectRouted(req, '/academics/schools/{schoolId}/families/{familyId}')
    expectBody(req, updateFamilySchema)
  })

  it('deactivateFamily', async () => {
    expectRouted(
      await sentBy(captured, () => academics.deactivateFamily(SCHOOL, FAMILY)),
      '/academics/schools/{schoolId}/families/{familyId}',
    )
  })

  it('addFamilyMember', async () => {
    const req = await sentBy(captured, () => academics.addFamilyMember(SCHOOL, FAMILY, { studentId: STUDENT }))
    expectRouted(req, '/academics/schools/{schoolId}/families/{familyId}/members')
    expectBody(req, addFamilyMemberSchema)
  })

  it('removeFamilyMember', async () => {
    expectRouted(
      await sentBy(captured, () => academics.removeFamilyMember(SCHOOL, FAMILY, STUDENT)),
      '/academics/schools/{schoolId}/families/{familyId}/members/{studentId}',
    )
  })
})

describe('academics.service — enrollment lifecycle', () => {
  it.fails('withdrawStudent [UNROUTED] posts to …/enrollments/{studentId}/withdraw; the backend route is …/students/{studentId}/withdraw', async () => {
    const req = await sentBy(captured, () =>
      academics.withdrawStudent(SCHOOL, YEAR, STUDENT, {
        withdrawalDate: '2026-11-01',
        reason: 'Family relocated',
        exitWithdrawTypeDescriptor: 'uri://ed-fi.org/ExitWithdrawTypeDescriptor#Transferred',
      }),
    )
    expectBody(req, withdrawStudentSchema)
    expectRouted(req, '/academics/schools/{schoolId}/years/{yearId}/students/{studentId}/withdraw')
  })

  it.fails('transferStudent [UNROUTED] posts to …/enrollments/{studentId}/transfer; the backend route is …/students/{studentId}/transfer', async () => {
    const req = await sentBy(captured, () =>
      academics.transferStudent(SCHOOL, YEAR, STUDENT, { newSchoolId: OTHER_SCHOOL, effectiveDate: '2026-11-01' }),
    )
    expectBody(req, transferStudentSchema)
    expectRouted(req, '/academics/schools/{schoolId}/years/{yearId}/students/{studentId}/transfer')
  })

  it('markNoShow', async () => {
    expectRouted(
      await sentBy(captured, () => academics.markNoShow(SCHOOL, YEAR, STUDENT)),
      '/academics/schools/{schoolId}/years/{yearId}/students/{studentId}/no-show',
    )
  })
})
