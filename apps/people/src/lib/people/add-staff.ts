/**
 * Add staff, as data: the form, what it checks, and the create it sends.
 * Classrooms always come later, from the profile. The sign-in role follows
 * the job on the server (Teacher for a teacher, Staff for office and support);
 * another one is given afterwards on the Access tab or in Users & Access.
 */
import type { CreateStaffDto, CreateStaffWithUserDto, StaffRole } from '@aibrains/shared-types'

export type Gender = 'female' | 'male' | 'non_binary' | 'prefer_not_to_say'
export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'temporary' | 'volunteer'

export interface AddStaffForm {
  firstName: string
  lastSurname: string
  gender?: Gender
  birthDate?: string
  staffUniqueId: string
  /** The operator typed the staff ID: stop deriving it from the name. */
  idTouched: boolean
  job?: StaffRole
  title: string
  employmentType: EmploymentType
  hireDate: string
  email: string
  phone: string
  emergencyName: string
  emergencyRelation: string
  emergencyPhone: string
  /** Send the login now, or give it later from the profile. */
  sendLogin: boolean
}

export function emptyAddStaffForm(today: string): AddStaffForm {
  return {
    firstName: '',
    lastSurname: '',
    staffUniqueId: '',
    idTouched: false,
    title: '',
    employmentType: 'full_time',
    hireDate: today,
    email: '',
    phone: '',
    emergencyName: '',
    emergencyRelation: '',
    emergencyPhone: '',
    sendLogin: false,
  }
}

/** Initials and four digits, e.g. "SR2047". `digits` is injectable for tests. */
export function staffIdFor(firstName: string, lastSurname: string, digits: string = String(Math.floor(1000 + Math.random() * 9000))): string {
  const initials = `${firstName.trim().charAt(0)}${lastSurname.trim().charAt(0)}`.toUpperCase()
  return initials ? `${initials}${digits}` : ''
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type AddStaffField = 'firstName' | 'lastSurname' | 'job' | 'email' | 'hireDate' | 'staffUniqueId' | 'emergency' | 'phone'

/** The fields that stop the create, keyed to an i18n error. Empty when it can be sent. */
export function addStaffErrors(f: AddStaffForm): Partial<Record<AddStaffField, string>> {
  const e: Partial<Record<AddStaffField, string>> = {}
  if (!f.firstName.trim()) e.firstName = 'required'
  if (!f.lastSurname.trim()) e.lastSurname = 'required'
  if (!f.job) e.job = 'pickJob'
  if (!f.email.trim()) e.email = 'required'
  else if (!EMAIL.test(f.email.trim())) e.email = 'email'
  if (!f.hireDate) e.hireDate = 'required'
  if (!f.staffUniqueId.trim()) e.staffUniqueId = 'required'
  if (f.phone && f.phone.replace(/\D/g, '').length < 7) e.phone = 'phone'
  const someEmergency = !!(f.emergencyName.trim() || f.emergencyPhone.trim())
  if (someEmergency && !(f.emergencyName.trim() && f.emergencyPhone.trim())) e.emergency = 'emergency'
  return e
}

/** The create to send: POST /staff, or POST /staff/with-user when the login goes now. */
export function toCreateStaff(f: AddStaffForm, schoolId: string): CreateStaffDto | CreateStaffWithUserDto {
  const emergency = f.emergencyName.trim() && f.emergencyPhone.trim()
    ? [{ name: f.emergencyName.trim(), relationship: f.emergencyRelation.trim() || 'other', phone: f.emergencyPhone.trim() }]
    : undefined
  const base: CreateStaffDto = {
    staffUniqueId: f.staffUniqueId.trim(),
    firstName: f.firstName.trim(),
    lastSurname: f.lastSurname.trim(),
    birthDate: f.birthDate || undefined,
    gender: f.gender,
    primarySchoolId: schoolId,
    role: f.job as StaffRole,
    employmentType: f.employmentType,
    hireDate: f.hireDate,
    email: f.email.trim(),
    phone: f.phone.trim() || undefined,
    title: f.title.trim() || undefined,
    emergencyContacts: emergency as CreateStaffDto['emergencyContacts'],
  } as CreateStaffDto
  return f.sendLogin ? ({ ...base, createUserAccount: true, globalRole: 'TenantUser' } as CreateStaffWithUserDto) : base
}

/** Pronoun words for the rail and buttons, following the gender picked (they/them when none). */
export function pronounsOf(gender: Gender | undefined): 'she' | 'he' | 'they' {
  return gender === 'female' ? 'she' : gender === 'male' ? 'he' : 'they'
}
