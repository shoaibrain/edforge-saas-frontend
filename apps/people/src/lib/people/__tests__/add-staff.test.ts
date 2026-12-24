import { describe, expect, it } from 'vitest'
import type { StaffResponseDto } from '@aibrains/shared-types'
import { addStaffErrors, emptyAddStaffForm, formFromStaff, isNepalMobile, parseEmergency, pronounsOf, sameName, staffIdFor, titleOf, toCreateStaff, toUpdateStaff, type AddStaffForm } from '..'

const filled = (over: Partial<AddStaffForm> = {}): AddStaffForm => ({
  ...emptyAddStaffForm('2026-11-27'),
  firstName: ' Sunita ',
  lastSurname: 'Rai',
  staffUniqueId: 'SR2047',
  job: 'teacher',
  subjects: ['English'],
  email: 'sunita.rai@school.example',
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
    expect(addStaffErrors(filled({ phone: '98412 30' }), { isPabson: true }).phone).toBe('mobile')
  })

  it('reads one emergency line as name, relation and phone', () => {
    expect(parseEmergency('Bikram Rai, husband, 98510 33021')).toEqual({ name: 'Bikram Rai', relationship: 'husband', phone: '98510 33021' })
    expect(parseEmergency('Bikram Rai')).toBeNull()
  })

  it('sends POST /staff without a login and /staff/with-user with one, never classrooms', () => {
    const plain = toCreateStaff(filled({ middleName: 'Kumari', title: 'Head of English', emergency: 'Bikram Rai, husband, 98510 33021', province: 'Bagmati', municipality: 'Lalitpur', street: 'Ward 9, Pulchowk' }), 'sch', { isPabson: true })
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

describe('edit staff', () => {
  const SUBJECTS = ['Pre-primary', 'English', 'Nepali', 'Maths', 'Science', 'Social studies', 'Computer']
  const record = (over: Record<string, unknown> = {}) =>
    ({
      staffId: '0b5c3e2a-7051-4c1e-9d2a-7f0b5c3e2a10',
      staffUniqueId: 'SR2047',
      firstName: 'Sunita',
      middleName: 'Kumari',
      lastSurname: 'Rai',
      gender: 'female',
      birthDate: '1990-04-12T00:00:00.000Z',
      role: 'teacher',
      title: 'English, Maths · Head of English',
      employmentType: 'part_time',
      employmentStatus: 'active',
      hireDate: '2024-04-14',
      email: 'sunita.rai@school.example',
      phone: '+977 9800001047',
      departmentId: '7f1c2a90-3b4d-4e5f-8a6b-1c2d3e4f5a6b',
      addresses: [{ addressTypeDescriptor: 'home', province: 'Bagmati', municipality: 'Lalitpur', streetNumberName: 'Pulchowk', wardNumber: '9', country: 'NPL' }],
      emergencyContacts: [
        { name: 'Bikram Rai', relationship: 'husband', phone: '98510 33021', email: 'bikram@example.np' },
        { name: 'Maya Rai', relationship: 'mother', phone: '98410 11111' },
      ],
      emisStaffId: '1234567890123456',
      maritalStatus: 'married',
      ...over,
    }) as unknown as StaffResponseDto

  it('reads the record back into the Add staff form', () => {
    const f = formFromStaff(record(), { isPabson: true, subjects: SUBJECTS })
    expect(f).toMatchObject({
      firstName: 'Sunita',
      middleName: 'Kumari',
      lastSurname: 'Rai',
      gender: 'female',
      birthDate: '1990-04-12',
      staffUniqueId: 'SR2047',
      job: 'teacher',
      subjects: ['English', 'Maths'],
      title: 'Head of English',
      employmentType: 'part_time',
      hireDate: '2024-04-14',
      email: 'sunita.rai@school.example',
      phone: '9800001047',
      province: 'Bagmati',
      municipality: 'Lalitpur',
      street: 'Pulchowk',
      emergency: 'Bikram Rai, husband, 98510 33021',
      departmentId: '7f1c2a90-3b4d-4e5f-8a6b-1c2d3e4f5a6b',
      emisStaffId: '1234567890123456',
      maritalStatus: 'married',
      appointmentType: '',
      sendLogin: false,
    })
    expect(parseEmergency(f.emergency)).toEqual({ name: 'Bikram Rai', relationship: 'husband', phone: '98510 33021' })
  })

  it('keeps the title the record holds, whether it reads as subjects or not', () => {
    for (const title of ['English, Maths', 'Head of English', 'Music, Dance', 'Music · Choir lead']) {
      expect(titleOf(formFromStaff(record({ title }), { subjects: SUBJECTS }))).toBe(title)
    }
    expect(formFromStaff(record({ title: 'English, Maths' }), { subjects: SUBJECTS }).subjects).toEqual(['English', 'Maths'])
    expect(formFromStaff(record({ title: 'Head of English' }), { subjects: SUBJECTS })).toMatchObject({ subjects: [], title: 'Head of English' })
    expect(formFromStaff(record({ role: 'admin_staff', title: 'English · Accounts' }), { subjects: SUBJECTS })).toMatchObject({ subjects: [], title: 'English · Accounts' })
    expect(formFromStaff(record(), { isPabson: false }).phone).toBe('+977 9800001047')
  })

  it('sends nothing when nothing changed', () => {
    const before = formFromStaff(record(), { isPabson: true, subjects: SUBJECTS })
    expect(toUpdateStaff(before, { ...before }, { isPabson: true })).toEqual({})
  })

  it('sends only the fields that changed, mapped the way the create maps them', () => {
    const before = formFromStaff(record(), { isPabson: true, subjects: SUBJECTS })
    const patch = toUpdateStaff(before, { ...before, firstName: ' Sunitaa ', subjects: ['English'], phone: '9761234567', appointmentType: 'permanent' }, { isPabson: true })
    expect(patch).toEqual({ firstName: 'Sunitaa', title: 'English · Head of English', phone: '9761234567', appointmentType: 'permanent' })
    expect(patch).not.toHaveProperty('role')
    expect(patch).not.toHaveProperty('staffUniqueId')
    expect(patch).not.toHaveProperty('primarySchoolId')
    expect(patch).not.toHaveProperty('employmentStatus')
    expect(toUpdateStaff(before, { ...before, hireDate: '2025-01-01' }, { isPabson: true })).toEqual({})
  })

  it('sends a changed start date only when it is editable', () => {
    const before = formFromStaff(record(), { isPabson: true, subjects: SUBJECTS })
    expect(toUpdateStaff(before, { ...before, hireDate: '2025-01-01' }, { isPabson: true, hireDateEditable: true })).toEqual({ hireDate: '2025-01-01' })
    expect(toUpdateStaff(before, { ...before }, { isPabson: true, hireDateEditable: true })).toEqual({})
  })

  it('rewrites the address and first emergency contact without losing what the form does not show', () => {
    const before = formFromStaff(record(), { isPabson: true, subjects: SUBJECTS })
    const patch = toUpdateStaff(before, { ...before, street: 'Jawalakhel', emergency: 'Bikram Rai, husband, 98510 44444' }, { isPabson: true })
    expect(patch.addresses).toEqual([{ addressTypeDescriptor: 'home', province: 'Bagmati', municipality: 'Lalitpur', streetNumberName: 'Jawalakhel', wardNumber: '9', country: 'NPL' }])
    expect(patch.emergencyContacts).toEqual([
      { name: 'Bikram Rai', relationship: 'husband', phone: '98510 44444', email: 'bikram@example.np' },
      { name: 'Maya Rai', relationship: 'mother', phone: '98410 11111' },
    ])
  })

  it('blanks free text with an empty string and lists with [], and leaves fields it cannot blank alone', () => {
    const before = formFromStaff(record(), { isPabson: true, subjects: SUBJECTS })
    const patch = toUpdateStaff(before, { ...before, middleName: ' ', phone: '', province: '', municipality: '', street: '', emergency: '', birthDate: undefined, emisStaffId: '' }, { isPabson: true })
    expect(patch).toEqual({ middleName: '', phone: '', addresses: [], emergencyContacts: [{ name: 'Maya Rai', relationship: 'mother', phone: '98410 11111' }] })
    const alone = formFromStaff(record({ emergencyContacts: [{ name: 'Bikram Rai', relationship: 'husband', phone: '98510 33021' }] }), { isPabson: true })
    expect(toUpdateStaff(alone, { ...alone, emergency: '' }, { isPabson: true })).toEqual({ emergencyContacts: [] })
  })

  it('checks the government staff ID is 16 digits', () => {
    expect(addStaffErrors(filled({ emisStaffId: '1234' })).emisStaffId).toBe('emis')
    expect(addStaffErrors(filled({ emisStaffId: '1234567890123456' })).emisStaffId).toBeUndefined()
    expect(addStaffErrors(filled({ emisStaffId: '' })).emisStaffId).toBeUndefined()
  })

  it('puts the department and the register fields on the create when given', () => {
    const dto = toCreateStaff(filled({ departmentId: '7f1c2a90-3b4d-4e5f-8a6b-1c2d3e4f5a6b', emisStaffId: '1234567890123456', nationality: 'NPL', maritalStatus: 'single', appointmentType: 'temporary', appointmentDate: '2026-01-15' }), 'sch', { isPabson: true })
    expect(dto).toMatchObject({ departmentId: '7f1c2a90-3b4d-4e5f-8a6b-1c2d3e4f5a6b', emisStaffId: '1234567890123456', nationality: 'NPL', maritalStatus: 'single', appointmentType: 'temporary', appointmentDate: '2026-01-15' })
    expect(toCreateStaff(filled(), 'sch')).not.toHaveProperty('departmentId')
  })
})
