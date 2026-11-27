import { describe, expect, it } from 'vitest'
import { addStaffErrors, emptyAddStaffForm, isNepalMobile, parseEmergency, pronounsOf, sameName, staffIdFor, titleOf, toCreateStaff, type AddStaffForm } from '..'

const filled = (over: Partial<AddStaffForm> = {}): AddStaffForm => ({
  ...emptyAddStaffForm('2026-11-27'),
  firstName: ' Sunita ',
  lastSurname: 'Rai',
  staffUniqueId: 'SR2047',
  job: 'teacher',
  subjects: ['English'],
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
    expect(addStaffErrors(emptyAddStaffForm('2026-11-27'))).toEqual({ firstName: 'required', lastSurname: 'required', job: 'pickJob', email: 'required' })
    expect(addStaffErrors(filled())).toEqual({})
    expect(addStaffErrors(filled({ email: 'sunita@' })).email).toBe('email')
    expect(addStaffErrors(filled({ phone: '12' })).phone).toBe('phone')
    expect(addStaffErrors(filled({ emergency: 'Bikram Rai' })).emergency).toBe('emergency')
  })

  it('checks a Nepali mobile where the school is PABSON', () => {
    expect(isNepalMobile('98412 30000')).toBe(true)
    expect(isNepalMobile('+977 9761234567')).toBe(true)
    expect(isNepalMobile('98412 30')).toBe(false)
    expect(addStaffErrors(filled({ phone: '98412 30' }), { nepal: true }).phone).toBe('mobile')
  })

  it('reads one emergency line as name, relation and phone', () => {
    expect(parseEmergency('Bikram Rai, husband, 98510 33021')).toEqual({ name: 'Bikram Rai', relationship: 'husband', phone: '98510 33021' })
    expect(parseEmergency('Bikram Rai')).toBeNull()
  })

  it('sends POST /staff without a login and /staff/with-user with one, never classrooms', () => {
    const plain = toCreateStaff(filled({ middleName: 'Kumari', title: 'Head of English', emergency: 'Bikram Rai, husband, 98510 33021', province: 'Bagmati', municipality: 'Lalitpur', street: 'Ward 9, Pulchowk' }), 'sch', { nepal: true })
    expect(plain).toMatchObject({ firstName: 'Sunita', middleName: 'Kumari', primarySchoolId: 'sch', role: 'teacher', title: 'English · Head of English', employmentType: 'full_time', hireDate: '2026-11-27' })
    expect(plain).not.toHaveProperty('createUserAccount')
    expect((plain as { emergencyContacts?: unknown[] }).emergencyContacts).toEqual([{ name: 'Bikram Rai', relationship: 'husband', phone: '98510 33021' }])
    expect((plain as { addresses?: unknown[] }).addresses).toEqual([{ addressTypeDescriptor: 'home', province: 'Bagmati', municipality: 'Lalitpur', streetNumberName: 'Ward 9, Pulchowk', country: 'NPL' }])
    expect(toCreateStaff(filled({ sendLogin: true }), 'sch')).toMatchObject({ createUserAccount: true, globalRole: 'TenantUser' })
  })

  it('puts subjects before a job title, and matches names loosely', () => {
    expect(titleOf({ subjects: ['Pre-primary', 'English'], title: '' })).toBe('Pre-primary, English')
    expect(sameName({ firstName: ' sabina', lastSurname: 'THAPA ' }, { firstName: 'Sabina', lastSurname: 'Thapa' })).toBe(true)
    expect(sameName({ firstName: '', lastSurname: '' }, { firstName: '', lastSurname: '' })).toBe(false)
  })

  it('uses they/them unless a gender is picked', () => {
    expect(pronounsOf(undefined)).toBe('they')
    expect(pronounsOf('female')).toBe('she')
  })
})
