/**
 * CORE-0.F01 — staff requests from the People and Academics services, checked
 * against the API-B route list and the shared-types schemas the identity
 * staff controllers validate with.
 */
import { describe, it, beforeEach, vi } from 'vitest'
import {
  createStaffSchema,
  createStaffWithUserSchema,
  updateStaffSchema,
  createStaffAssignmentSchema,
  updateStaffAssignmentSchema,
  updateEmploymentStatusSchema,
  createCredentialSchema,
  updateCredentialSchema,
  createStaffTrainingSchema,
  updateStaffTrainingSchema,
  createLeaveRequestSchema,
  approveLeaveSchema,
  rejectLeaveSchema,
  cancelLeaveSchema,
} from '@aibrains/shared-types'
import { captureRequests, sentBy, expectRouted, expectBody, type CapturedRequest } from './harness'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }))
vi.mock('@edforge/auth', () => ({
  getIdToken: async () => `e30.${btoa('{"custom:tenantId":"tenant-contract"}')}.sig`,
}))

import { staffService as staff } from '../../apps/people/src/services/staff.service'
import * as schoolStaff from '../../apps/academics/src/services/staff.service'

const STAFF = '7a1e4c2b-9d3f-4e6a-8b5c-1f2e3d4c5b01'
const SCHOOL = '5d2f8e11-2c4b-4b8a-8f0e-3c9a7b6d5e02'
const ASSIGNMENT = 'asg-contract-1'
const CREDENTIAL = 'cred-contract-1'
const TRAINING = 'trn-contract-1'
const LEAVE = 'lv-contract-1'

const newStaff = {
  staffUniqueId: 'SYN-0001',
  firstName: 'Synthetic',
  lastSurname: 'Teacher',
  primarySchoolId: SCHOOL,
  role: 'teacher' as const,
  employmentType: 'full_time' as const,
  hireDate: '2026-04-14',
  email: 'synthetic.teacher@example.test',
}

let captured: CapturedRequest[]
beforeEach(() => {
  captured = captureRequests()
})

describe('people staff.service — staff record', () => {
  it('createStaff', async () => {
    const req = await sentBy(captured, () => staff.createStaff(newStaff))
    expectRouted(req, '/staff')
    expectBody(req, createStaffSchema)
  })

  it('createStaffWithUser', async () => {
    const req = await sentBy(captured, () =>
      staff.createStaffWithUser({ ...newStaff, createUserAccount: true, globalRole: 'TenantUser' }),
    )
    expectRouted(req, '/staff/with-user')
    expectBody(req, createStaffWithUserSchema)
  })

  it('getStaff', async () => {
    expectRouted(await sentBy(captured, () => staff.getStaff(STAFF)), '/staff/{staffId}')
  })

  it('updateStaff', async () => {
    const req = await sentBy(captured, () => staff.updateStaff(STAFF, { title: 'Senior Teacher' }))
    expectRouted(req, '/staff/{staffId}')
    expectBody(req, updateStaffSchema)
  })

  it('deleteStaff', async () => {
    expectRouted(await sentBy(captured, () => staff.deleteStaff(STAFF)), '/staff/{staffId}')
  })

  it('listStaff', async () => {
    expectRouted(await sentBy(captured, () => staff.listStaff({ schoolId: SCHOOL, limit: 25 })), '/staff')
  })

  it('searchStaff', async () => {
    expectRouted(await sentBy(captured, () => staff.searchStaff('synthetic')), '/staff/search/{term}')
  })

  it('getStaffByEmail', async () => {
    expectRouted(await sentBy(captured, () => staff.getStaffByEmail('synthetic.teacher@example.test')), '/staff/by-email')
  })
})

describe('people staff.service — assignments and employment', () => {
  it('getStaffAssignments', async () => {
    expectRouted(await sentBy(captured, () => staff.getStaffAssignments(STAFF)), '/staff/{staffId}/assignments')
  })

  it('createAssignment', async () => {
    const req = await sentBy(captured, () =>
      staff.createAssignment(STAFF, {
        schoolId: SCHOOL,
        role: 'teacher',
        beginDate: '2026-04-14',
        fullTimeEquivalency: 1,
        isPrimary: false,
      }),
    )
    expectRouted(req, '/staff/{staffId}/assignments')
    expectBody(req, createStaffAssignmentSchema)
  })

  it('updateAssignment', async () => {
    const req = await sentBy(captured, () =>
      staff.updateAssignment(STAFF, ASSIGNMENT, { positionTitle: 'Class Teacher', fullTimeEquivalency: 0.5 }),
    )
    expectRouted(req, '/staff/{staffId}/assignments/{assignmentId}')
    expectBody(req, updateStaffAssignmentSchema)
  })

  it('removeAssignment', async () => {
    expectRouted(
      await sentBy(captured, () => staff.removeAssignment(STAFF, ASSIGNMENT)),
      '/staff/{staffId}/assignments/{assignmentId}',
    )
  })

  it.fails('updateEmploymentStatus [LC-03] sends POST where the backend route is PATCH', async () => {
    const req = await sentBy(captured, () =>
      staff.updateEmploymentStatus(STAFF, { employmentStatus: 'terminated', effectiveDate: '2026-11-01' }),
    )
    expectBody(req, updateEmploymentStatusSchema)
    expectRouted(req, '/staff/{staffId}/employment-status')
  })

  it('getEmploymentHistory', async () => {
    expectRouted(
      await sentBy(captured, () => staff.getEmploymentHistory(STAFF)),
      '/staff/{staffId}/employment-history',
    )
  })
})

describe('people staff.service — credentials, trainings, leave', () => {
  it('getStaffCredentials', async () => {
    expectRouted(await sentBy(captured, () => staff.getStaffCredentials(STAFF)), '/staff/{staffId}/credentials')
  })

  it('addCredential', async () => {
    const req = await sentBy(captured, () =>
      staff.addCredential(STAFF, {
        credentialIdentifier: 'LIC-SYN-1',
        credentialTypeDescriptor: 'license',
        issuanceDate: '2020-01-15',
        issuingOrganization: 'Synthetic Board',
        name: 'Teaching License',
        verificationStatus: 'pending',
        isRenewable: false,
        renewalReminderDays: 30,
      }),
    )
    expectRouted(req, '/staff/{staffId}/credentials')
    expectBody(req, createCredentialSchema)
  })

  it('updateCredential', async () => {
    const req = await sentBy(captured, () => staff.updateCredential(STAFF, CREDENTIAL, { expirationDate: '2030-01-15' }))
    expectRouted(req, '/staff/{staffId}/credentials/{credentialId}')
    expectBody(req, updateCredentialSchema)
  })

  it('deleteCredential', async () => {
    expectRouted(
      await sentBy(captured, () => staff.deleteCredential(STAFF, CREDENTIAL)),
      '/staff/{staffId}/credentials/{credentialId}',
    )
  })

  it('getStaffTrainings', async () => {
    expectRouted(await sentBy(captured, () => staff.getStaffTrainings(STAFF)), '/staff/{staffId}/trainings')
  })

  it('addStaffTraining', async () => {
    const req = await sentBy(captured, () =>
      staff.addStaffTraining(STAFF, {
        trainingTitle: 'Inclusive Classrooms',
        trainingType: 'inclusion',
        trainingProvider: 'Synthetic Institute',
        startDate: '2026-05-01',
        durationHours: 6,
        status: 'scheduled',
      }),
    )
    expectRouted(req, '/staff/{staffId}/trainings')
    expectBody(req, createStaffTrainingSchema)
  })

  it('updateStaffTraining', async () => {
    const req = await sentBy(captured, () => staff.updateStaffTraining(STAFF, TRAINING, { status: 'completed' }))
    expectRouted(req, '/staff/{staffId}/trainings/{trainingId}')
    expectBody(req, updateStaffTrainingSchema)
  })

  it('deleteStaffTraining', async () => {
    expectRouted(
      await sentBy(captured, () => staff.deleteStaffTraining(STAFF, TRAINING)),
      '/staff/{staffId}/trainings/{trainingId}',
    )
  })

  it('getLeaveRequests', async () => {
    expectRouted(await sentBy(captured, () => staff.getLeaveRequests(STAFF)), '/staff/{staffId}/leave')
  })

  it('createLeaveRequest', async () => {
    const req = await sentBy(captured, () =>
      staff.createLeaveRequest(STAFF, {
        leaveType: 'sick',
        startDate: '2026-06-01',
        endDate: '2026-06-02',
        durationType: 'full_day',
      }),
    )
    expectRouted(req, '/staff/{staffId}/leave')
    expectBody(req, createLeaveRequestSchema)
  })

  it('approveLeaveRequest', async () => {
    const req = await sentBy(captured, () => staff.approveLeaveRequest(STAFF, LEAVE, { approvalNotes: 'ok' }))
    expectRouted(req, '/staff/{staffId}/leave/{leaveId}/approve')
    expectBody(req, approveLeaveSchema)
  })

  it('rejectLeaveRequest', async () => {
    const req = await sentBy(captured, () =>
      staff.rejectLeaveRequest(STAFF, LEAVE, { rejectionReason: 'Exam week coverage' }),
    )
    expectRouted(req, '/staff/{staffId}/leave/{leaveId}/reject')
    expectBody(req, rejectLeaveSchema)
  })

  it('cancelLeaveRequest', async () => {
    const req = await sentBy(captured, () =>
      staff.cancelLeaveRequest(STAFF, LEAVE, { cancellationReason: 'Plans changed' }),
    )
    expectRouted(req, '/staff/{staffId}/leave/{leaveId}/cancel')
    expectBody(req, cancelLeaveSchema)
  })
})

describe('academics staff.service', () => {
  it('getSchoolStaff', async () => {
    expectRouted(await sentBy(captured, () => schoolStaff.getSchoolStaff(SCHOOL)), '/schools/{schoolId}/staff')
  })

  it('getSchoolStaffPage', async () => {
    expectRouted(
      await sentBy(captured, () => schoolStaff.getSchoolStaffPage(SCHOOL, { role: 'teacher', limit: 50 })),
      '/schools/{schoolId}/staff',
    )
  })

  it('searchStaff', async () => {
    expectRouted(await sentBy(captured, () => schoolStaff.searchStaff('synthetic')), '/staff/search/{term}')
  })

  it('getStaffMember', async () => {
    expectRouted(await sentBy(captured, () => schoolStaff.getStaffMember(STAFF)), '/staff/{staffId}')
  })
})
