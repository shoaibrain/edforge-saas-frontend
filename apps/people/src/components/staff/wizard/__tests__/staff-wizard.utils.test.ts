/**
 * POST /staff/with-user: the server generates the invite's temporary password
 * (and refuses an admin-chosen one once invite-only accounts are on), so the
 * wizard never sends one.
 */
import { describe, it, expect } from 'vitest'
import { transformWizardDataToStaffDto } from '../staff-wizard.utils'

const wizard = {
  staffUniqueId: 'STF-1',
  firstName: 'Robin',
  lastSurname: 'Example',
  primarySchoolId: 'school-hill',
  role: 'teacher',
  hireDate: '2026-11-24',
  email: 'robin@school.example',
  createUserAccount: true,
  globalRole: 'TenantUser',
}

describe('transformWizardDataToStaffDto with a login', () => {
  it('asks for the login without a temporary password', () => {
    const dto = transformWizardDataToStaffDto({ ...wizard, temporaryPassword: 'chosen-by-admin' })
    expect(dto).toMatchObject({ createUserAccount: true, globalRole: 'TenantUser', email: 'robin@school.example' })
    expect(dto).not.toHaveProperty('temporaryPassword')
  })
})
