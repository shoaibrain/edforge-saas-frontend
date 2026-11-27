import { describe, expect, it } from 'vitest'
import { addStaffErrors, emptyAddStaffForm, pronounsOf, staffIdFor, toCreateStaff, type AddStaffForm } from '..'

const filled = (over: Partial<AddStaffForm> = {}): AddStaffForm => ({
  ...emptyAddStaffForm('2026-11-27'),
  firstName: ' Sunita ',
  lastSurname: 'Rai',
  staffUniqueId: 'SR2047',
  job: 'teacher',
  title: 'English',
  email: 'sunita.rai@school.np',
  phone: '98510 20470',
  ...over,
})

describe('add staff', () => {
  it('derives the staff ID from the initials', () => {
    expect(staffIdFor('sunita', 'rai', '2047')).toBe('SR2047')
    expect(staffIdFor('', '', '2047')).toBe('')
  })

  it('asks for a name, a job, a working email and a start day', () => {
    expect(addStaffErrors(emptyAddStaffForm('2026-11-27'))).toEqual({ firstName: 'required', lastSurname: 'required', job: 'pickJob', email: 'required', staffUniqueId: 'required' })
    expect(addStaffErrors(filled())).toEqual({})
    expect(addStaffErrors(filled({ email: 'sunita@' })).email).toBe('email')
    expect(addStaffErrors(filled({ phone: '12' })).phone).toBe('phone')
    expect(addStaffErrors(filled({ emergencyName: 'Bikram Rai' })).emergency).toBe('emergency')
  })

  it('sends POST /staff without a login and /staff/with-user with one, never classrooms', () => {
    const plain = toCreateStaff(filled({ emergencyName: 'Bikram Rai', emergencyRelation: 'husband', emergencyPhone: '98510 33021' }), 'sch')
    expect(plain).toMatchObject({ firstName: 'Sunita', primarySchoolId: 'sch', role: 'teacher', title: 'English', employmentType: 'full_time', hireDate: '2026-11-27' })
    expect(plain).not.toHaveProperty('createUserAccount')
    expect((plain as { emergencyContacts?: unknown[] }).emergencyContacts).toEqual([{ name: 'Bikram Rai', relationship: 'husband', phone: '98510 33021' }])
    expect(toCreateStaff(filled({ sendLogin: true }), 'sch')).toMatchObject({ createUserAccount: true, globalRole: 'TenantUser' })
  })

  it('uses they/them unless a gender is picked', () => {
    expect(pronounsOf(undefined)).toBe('they')
    expect(pronounsOf('female')).toBe('she')
  })
})
