/**
 * Add staff and Edit staff, as data: one form, what it checks, the create it
 * sends, and — for an existing person — the form read back from the record
 * (`formFromStaff`) and the PATCH of only what changed (`toUpdateStaff`).
 * Classrooms always come later, from the profile. The sign-in role follows
 * the job on the server (Teacher for a teacher, Staff for office and support);
 * another one is given afterwards on the Access tab or in Users & Access.
 *
 * What a teacher teaches is carried in the staff title ("Pre-primary,
 * English"), the same place the lists read it from; a job title the operator
 * types follows it.
 */
import { isValidIemisStaffId } from '@aibrains/shared-types'
import { teaches } from './jobs'
import type { AppointmentType, CreateStaffDto, CreateStaffWithUserDto, MaritalStatus, StaffAddress, StaffEmergencyContact, StaffResponseDto, StaffRole, UpdateStaffDto } from '@aibrains/shared-types'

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
  /** The school's department, when it has any. */
  departmentId: string
  // Government register (CEHRD IEMIS Flash-II), PABSON only. '' = not given.
  emisStaffId: string
  nationality: string
  maritalStatus: MaritalStatus | ''
  appointmentType: AppointmentType | ''
  appointmentDate: string
  /** Edit only: what the record holds that the form doesn't show, kept when the address or emergency contact is rewritten. */
  kept?: { address?: StaffAddress; emergency?: StaffEmergencyContact[] }
}

/** The register option lists, as the retired edit modal had them (Sprint B.9). */
export const MARITAL_STATUSES: MaritalStatus[] = ['single', 'married', 'divorced', 'widowed', 'other', 'prefer_not_to_say']
export const APPOINTMENT_TYPES: AppointmentType[] = ['permanent', 'temporary', 'contract', 'honorary', 'volunteer']
/** ISO-3166 alpha-3; Nepal first as the pilot market. */
export const NATIONALITIES = ['NPL', 'IND', 'BTN', 'BGD', 'CHN', 'PAK', 'USA', 'GBR', 'AUS', 'CAN'] as const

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
    departmentId: '',
    emisStaffId: '',
    nationality: '',
    maritalStatus: '',
    appointmentType: '',
    appointmentDate: '',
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

export type AddStaffField = 'firstName' | 'lastSurname' | 'job' | 'email' | 'hireDate' | 'emergency' | 'phone' | 'emisStaffId'

/** The fields that stop the create, keyed to an i18n error. Empty when it can be sent. */
export function addStaffErrors(f: AddStaffForm, opts: { isPabson?: boolean } = {}): Partial<Record<AddStaffField, string>> {
  const e: Partial<Record<AddStaffField, string>> = {}
  if (!f.firstName.trim()) e.firstName = 'required'
  if (!f.lastSurname.trim()) e.lastSurname = 'required'
  if (!f.job) e.job = 'pickJob'
  if (!f.email.trim()) e.email = 'required'
  else if (!EMAIL.test(f.email.trim())) e.email = 'email'
  if (!f.hireDate) e.hireDate = 'required'
  if (f.phone.trim() && (opts.isPabson ? !isNepalMobile(f.phone) : f.phone.replace(/\D/g, '').length < 7)) e.phone = opts.isPabson ? 'mobile' : 'phone'
  if (f.emergency.trim() && !parseEmergency(f.emergency)) e.emergency = 'emergency'
  if (f.emisStaffId.trim() && !isValidIemisStaffId(f.emisStaffId.trim())) e.emisStaffId = 'emis'
  return e
}

/** What the staff card and the lists show under the name: subjects, then a job title. */
export function titleOf(f: Pick<AddStaffForm, 'subjects' | 'title'>): string {
  return [f.subjects.join(', '), f.title.trim()].filter(Boolean).join(' · ')
}

/** The record's own fields, from the form: shared by the create and the update so both read the form the same way. */
function recordOf(f: AddStaffForm, opts: { isPabson?: boolean }) {
  const emergency = parseEmergency(f.emergency)
  const hasAddress = !!(f.province || f.municipality.trim() || f.street.trim())
  const typed = opts.isPabson
    ? { addressTypeDescriptor: 'home' as const, province: f.province || undefined, municipality: f.municipality.trim() || undefined, streetNumberName: f.street.trim() || undefined, country: 'NPL' }
    : { addressTypeDescriptor: 'home' as const, stateAbbreviationDescriptor: f.province || undefined, city: f.municipality.trim() || undefined, streetNumberName: f.street.trim() || undefined }
  const addresses: StaffAddress[] | undefined = hasAddress ? [{ ...f.kept?.address, ...typed }] : undefined
  // The form shows the first emergency contact only; any others the record holds stay.
  const others = f.kept?.emergency?.slice(1) ?? []
  const emergencyContacts: StaffEmergencyContact[] | undefined = emergency
    ? [{ ...f.kept?.emergency?.[0], ...emergency }, ...others]
    : others.length ? others : undefined
  return {
    firstName: f.firstName.trim(),
    middleName: f.middleName.trim() || undefined,
    lastSurname: f.lastSurname.trim(),
    birthDate: f.birthDate || undefined,
    gender: f.gender,
    employmentType: f.employmentType,
    hireDate: f.hireDate,
    email: f.email.trim(),
    phone: f.phone.trim() || undefined,
    title: titleOf(f) || undefined,
    departmentId: f.departmentId || undefined,
    addresses,
    emergencyContacts,
    emisStaffId: f.emisStaffId.trim() || undefined,
    nationality: f.nationality || undefined,
    maritalStatus: f.maritalStatus || undefined,
    appointmentType: f.appointmentType || undefined,
    appointmentDate: f.appointmentDate || undefined,
  }
}

type RecordKey = keyof ReturnType<typeof recordOf>

/** The create to send: POST /staff, or POST /staff/with-user when the login goes now. */
export function toCreateStaff(f: AddStaffForm, schoolId: string, opts: { isPabson?: boolean } = {}): CreateStaffDto | CreateStaffWithUserDto {
  const record = Object.fromEntries(Object.entries(recordOf(f, opts)).filter(([, v]) => v !== undefined))
  const base = { ...record, staffUniqueId: f.staffUniqueId.trim(), primarySchoolId: schoolId, role: f.job as StaffRole } as CreateStaffDto
  return f.sendLogin ? ({ ...base, createUserAccount: true, globalRole: 'TenantUser' } as CreateStaffWithUserDto) : base
}

/**
 * Free text the update can blank with '' (the schema takes an empty string
 * there). Lists blank with []. The rest (dates, codes, ids) can't be blanked
 * through PATCH /staff, so clearing one leaves it as it was.
 */
const BLANKABLE: ReadonlySet<RecordKey> = new Set(['middleName', 'phone', 'title'])
const LISTS: ReadonlySet<RecordKey> = new Set(['addresses', 'emergencyContacts'])

/** Set once, when the person is added; PATCH /staff refuses it (STAFF_FIELD_NOT_EDITABLE). A rehire is a status change. */
const SET_ON_CREATE: ReadonlySet<RecordKey> = new Set(['hireDate'])

/**
 * PATCH /staff/:id with only what changed between the form as it was read
 * (`before`) and as it is now (`after`). The job, the staff ID, the school,
 * the start date, the employment status and the login are never sent from
 * here.
 */
export function toUpdateStaff(before: AddStaffForm, after: AddStaffForm, opts: { isPabson?: boolean } = {}): UpdateStaffDto {
  const was = recordOf(before, opts)
  const now = recordOf(after, opts)
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(now) as RecordKey[]) {
    if (SET_ON_CREATE.has(key) || JSON.stringify(was[key]) === JSON.stringify(now[key])) continue
    const value = now[key]
    if (value !== undefined) out[key] = value
    else if (BLANKABLE.has(key)) out[key] = ''
    else if (LISTS.has(key)) out[key] = []
  }
  return out as UpdateStaffDto
}

/**
 * Who the record is, as the Add staff form: the inverse of `toCreateStaff`.
 * A teacher's title is split back into subjects and a job title when it reads
 * as "Subjects · Job title", or is wholly known subjects, so that
 * `titleOf(formFromStaff(s))` is the title the record holds.
 */
export function formFromStaff(s: StaffResponseDto, opts: { isPabson?: boolean; subjects?: readonly string[] } = {}): AddStaffForm {
  const known = new Set(opts.subjects ?? [])
  const title = s.title?.trim() ?? ''
  let subjects: string[] = []
  let jobTitle = title
  if (teaches(s.role) && title) {
    const cut = title.indexOf(' · ')
    const head = cut >= 0 ? title.slice(0, cut) : title
    const list = head.split(', ').map((x) => x.trim()).filter(Boolean)
    if (cut >= 0 || (list.length > 0 && list.every((x) => known.has(x)))) {
      subjects = list
      jobTitle = cut >= 0 ? title.slice(cut + 3) : ''
    }
  }
  const address = s.addresses?.find((a) => a.addressTypeDescriptor === 'home') ?? s.addresses?.[0]
  const contacts = (s as { emergencyContacts?: StaffEmergencyContact[] }).emergencyContacts
  const first = contacts?.[0]
  const phone = (s.phone ?? '').trim()
  const day = (d?: string) => (d ? d.slice(0, 10) : '')
  return {
    firstName: s.firstName ?? '',
    middleName: s.middleName ?? '',
    lastSurname: s.lastSurname ?? '',
    gender: s.gender,
    birthDate: day(s.birthDate) || undefined,
    staffUniqueId: s.staffUniqueId ?? '',
    job: s.role,
    title: jobTitle,
    subjects,
    employmentType: s.employmentType ?? 'full_time',
    hireDate: day(s.hireDate),
    email: s.email ?? '',
    phone: opts.isPabson ? phone.replace(/^\+977[\s-]*/, '') : phone,
    province: (opts.isPabson ? address?.province : address?.stateAbbreviationDescriptor) ?? '',
    municipality: (opts.isPabson ? address?.municipality : address?.city) ?? '',
    street: address?.streetNumberName ?? '',
    emergency: first ? [first.name, first.relationship, first.phone].filter(Boolean).join(', ') : '',
    sendLogin: false,
    classroomsNow: false,
    departmentId: s.departmentId ?? '',
    emisStaffId: s.emisStaffId ?? '',
    nationality: s.nationality ?? '',
    maritalStatus: s.maritalStatus ?? '',
    appointmentType: s.appointmentType ?? '',
    appointmentDate: day(s.appointmentDate),
    kept: { address, emergency: contacts },
  }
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
