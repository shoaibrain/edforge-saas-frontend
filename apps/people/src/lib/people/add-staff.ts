/**
 * Add staff, as data: the form, what it checks, and the create it sends.
 * Classrooms always come later, from the profile. The sign-in role follows
 * the job on the server (Teacher for a teacher, Staff for office and support);
 * another one is given afterwards on the Access tab or in Users & Access.
 *
 * What a teacher teaches is carried in the staff title ("Pre-primary,
 * English"), the same place the lists read it from; a job title the operator
 * types follows it.
 */
import type { CreateStaffDto, CreateStaffWithUserDto, StaffRole } from '@aibrains/shared-types'

export type Gender = 'female' | 'male' | 'non_binary' | 'prefer_not_to_say'
export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'temporary' | 'volunteer'

export interface AddStaffForm {
  firstName: string
  middleName: string
  lastSurname: string
  gender?: Gender
  birthDate?: string
  /** Made from the initials; the digits are fixed when the form opens. */
  staffUniqueId: string
  job?: StaffRole
  title: string
  /** Subjects a teacher teaches. */
  subjects: string[]
  employmentType: EmploymentType
  hireDate: string
  email: string
  phone: string
  province: string
  municipality: string
  /** Ward and tole (PABSON) or street (elsewhere). */
  street: string
  /** "Name, relation and phone" in one line. */
  emergency: string
  /** Send the login now, or give it later from the profile. */
  sendLogin: boolean
  /** Open the profile's Work tab after saving, to pick classrooms. */
  classroomsNow: boolean
}

export function emptyAddStaffForm(today: string): AddStaffForm {
  return {
    firstName: '',
    middleName: '',
    lastSurname: '',
    staffUniqueId: '',
    title: '',
    subjects: [],
    employmentType: 'full_time',
    hireDate: today,
    email: '',
    phone: '',
    province: '',
    municipality: '',
    street: '',
    emergency: '',
    sendLogin: false,
    classroomsNow: false,
  }
}

/** Initials and four digits, e.g. "SR2047". `digits` is injectable for tests. */
export function staffIdFor(firstName: string, lastSurname: string, digits: string = String(Math.floor(1000 + Math.random() * 9000))): string {
  const initials = `${firstName.trim().charAt(0)}${lastSurname.trim().charAt(0)}`.toUpperCase()
  return initials ? `${initials}${digits}` : ''
}

/** A Nepali mobile: ten digits starting 97 or 98, with or without +977. */
export function isNepalMobile(phone: string): boolean {
  const d = phone.replace(/\D/g, '').replace(/^977/, '')
  return /^9[78]\d{8}$/.test(d)
}

/** "Bikram Rai, husband, 98510 33021" → name, relationship, phone. */
export function parseEmergency(line: string): { name: string; relationship: string; phone: string } | null {
  const phone = line.match(/\+?\d[\d\s-]{6,}\d/)?.[0]?.trim()
  const rest = (phone ? line.replace(phone, '') : line).split(/[,;·]/).map((s) => s.trim()).filter(Boolean)
  if (!phone || !rest[0]) return null
  return { name: rest[0], relationship: rest[1] ?? 'other', phone }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type AddStaffField = 'firstName' | 'lastSurname' | 'job' | 'email' | 'hireDate' | 'emergency' | 'phone'

/** The fields that stop the create, keyed to an i18n error. Empty when it can be sent. */
export function addStaffErrors(f: AddStaffForm, opts: { nepal?: boolean } = {}): Partial<Record<AddStaffField, string>> {
  const e: Partial<Record<AddStaffField, string>> = {}
  if (!f.firstName.trim()) e.firstName = 'required'
  if (!f.lastSurname.trim()) e.lastSurname = 'required'
  if (!f.job) e.job = 'pickJob'
  if (!f.email.trim()) e.email = 'required'
  else if (!EMAIL.test(f.email.trim())) e.email = 'email'
  if (!f.hireDate) e.hireDate = 'required'
  if (f.phone.trim() && (opts.nepal ? !isNepalMobile(f.phone) : f.phone.replace(/\D/g, '').length < 7)) e.phone = opts.nepal ? 'mobile' : 'phone'
  if (f.emergency.trim() && !parseEmergency(f.emergency)) e.emergency = 'emergency'
  return e
}

/** What the staff card and the lists show under the name: subjects, then a job title. */
export function titleOf(f: Pick<AddStaffForm, 'subjects' | 'title'>): string {
  return [f.subjects.join(', '), f.title.trim()].filter(Boolean).join(' · ')
}

/** The create to send: POST /staff, or POST /staff/with-user when the login goes now. */
export function toCreateStaff(f: AddStaffForm, schoolId: string, opts: { nepal?: boolean } = {}): CreateStaffDto | CreateStaffWithUserDto {
  const emergency = parseEmergency(f.emergency)
  const hasAddress = !!(f.province || f.municipality.trim() || f.street.trim())
  const address = !hasAddress
    ? undefined
    : opts.nepal
      ? [{ addressTypeDescriptor: 'home', province: f.province || undefined, municipality: f.municipality.trim() || undefined, streetNumberName: f.street.trim() || undefined, country: 'NPL' }]
      : [{ addressTypeDescriptor: 'home', stateAbbreviationDescriptor: f.province || undefined, city: f.municipality.trim() || undefined, streetNumberName: f.street.trim() || undefined }]
  const base: CreateStaffDto = {
    staffUniqueId: f.staffUniqueId.trim(),
    firstName: f.firstName.trim(),
    middleName: f.middleName.trim() || undefined,
    lastSurname: f.lastSurname.trim(),
    birthDate: f.birthDate || undefined,
    gender: f.gender,
    primarySchoolId: schoolId,
    role: f.job as StaffRole,
    employmentType: f.employmentType,
    hireDate: f.hireDate,
    email: f.email.trim(),
    phone: f.phone.trim() || undefined,
    title: titleOf(f) || undefined,
    addresses: address as CreateStaffDto['addresses'],
    emergencyContacts: emergency ? [emergency] : undefined,
  } as CreateStaffDto
  return f.sendLogin ? ({ ...base, createUserAccount: true, globalRole: 'TenantUser' } as CreateStaffWithUserDto) : base
}

/** Pronoun words for the rail and buttons, following the gender picked (they/them when none). */
export function pronounsOf(gender: Gender | undefined): 'she' | 'he' | 'they' {
  return gender === 'female' ? 'she' : gender === 'male' ? 'he' : 'they'
}

/** Same first and last name, ignoring case and spacing. */
export function sameName(a: { firstName: string; lastSurname: string }, b: { firstName: string; lastSurname: string }): boolean {
  const k = (x: { firstName: string; lastSurname: string }) => `${x.firstName.trim().toLowerCase()} ${x.lastSurname.trim().toLowerCase()}`
  return !!a.firstName.trim() && !!a.lastSurname.trim() && k(a) === k(b)
}
