/**
 * The Staff profile (design 2.0.2, people/staff/staff-profile): one home for
 * one person, shaped by who is looking. Who this is, what needs this reader,
 * the contact row, then grouped one-line rows that each open one level down
 * (`?state=teaches|leave|contact|details|papers|sign-in`).
 *
 * The rights are the People kit's: Edit details, Record leave and Print ID
 * card for those who edit staff (admin, principal), Give a login for the
 * organization admin, waiting leave for those who decide it (admin,
 * principal), and the confidential rows (leave, contact, details, papers) for
 * the school's leaders, the organization admin and the person themselves.
 * Everyone else reads the directory: name, job, classes and work email.
 */
import type { CredentialResponseDto, LeaveRequestResponseDto, StaffDirectoryItemDto, StaffResponseDto } from '@aibrains/shared-types'
import { ENDED_EMPLOYMENT } from '../staff-lifecycle'
import { isTaken, isWaiting } from './leave'
import type { SectionLite } from './types'

export const PROFILE_PAGES = ['teaches', 'leave', 'contact', 'details', 'papers', 'sign-in'] as const
export type ProfilePage = (typeof PROFILE_PAGES)[number]

/** The record as this reader gets it: the whole record, or the directory projection a colleague reads (#2375). */
export type ProfileStaff = StaffResponseDto | StaffDirectoryItemDto

export function isDirectory(staff: ProfileStaff): staff is StaffDirectoryItemDto {
  return (staff as StaffDirectoryItemDto).projection === 'directory'
}

export interface ProfileViewer {
  /** The person themselves. */
  self: boolean
  /** Leaders, the organization admin and the person: the confidential rows. */
  full: boolean
  /** Edit details, Record leave, Print ID card. */
  edit: boolean
  /** Approve or turn down their leave. */
  decide: boolean
  /** Give a login. */
  login: boolean
}

export function isLeft(staff: Pick<ProfileStaff, 'status'> & { employmentStatus?: string }): boolean {
  return !!staff.employmentStatus && ENDED_EMPLOYMENT.has(staff.employmentStatus)
}

/** The page one level down this reader may open; anything else is the home. Teaches needs classes, Sign-in the organization admin and someone still here, the rest the confidential rows. */
export function pageOf(state: string | undefined, viewer: Pick<ProfileViewer, 'full'>, teaches: boolean, signsIn = false): ProfilePage | null {
  const page = PROFILE_PAGES.find((p) => p === state)
  if (!page) return null
  if (page === 'sign-in') return signsIn ? page : null
  if (page === 'teaches') return teaches ? page : null
  return viewer.full ? page : null
}

export type MoreId = 'edit' | 'record' | 'login' | 'card'

/** More, in the kit's order: Edit first. Only on the home of someone still here. */
export function moreItems(viewer: ProfileViewer, left: boolean, page: ProfilePage | null): MoreId[] {
  if (left || page) return []
  return [...(viewer.edit ? (['edit', 'record'] as const) : []), ...(viewer.login ? (['login'] as const) : []), ...(viewer.edit ? (['card'] as const) : [])]
}

/** The one job: the person on their own page asks for leave, from the home or the leave page. */
export function hasAskForLeave(viewer: Pick<ProfileViewer, 'self'>, left: boolean, page: ProfilePage | null): boolean {
  return viewer.self && !left && (page === null || page === 'leave')
}

export interface ProfileClass {
  /** "8 B" */
  label: string
  gradeLevel: string
  section: string
  /** The class opened in Academics: the first of its subject classes. */
  sectionId: string
  subjects: string[]
  students: number
}

const GRADE_ORDER = ['PK', 'K', 'KG', 'ECD', 'PPC', 'NUR', 'LKG', 'UKG']
function gradeRank(grade: string): number {
  const n = Number(grade)
  if (Number.isFinite(n)) return 100 + n
  const i = GRADE_ORDER.indexOf(grade.toUpperCase())
  return i === -1 ? 1000 : i
}

/**
 * The classes someone teaches a subject in, one row a class, in grade and
 * section order. Only subject classes (a section with a course): which class
 * someone is homeroom teacher of is #2376/#2410, not yet a read, so the
 * profile says nothing about it.
 */
export function classesTaught(sections: readonly SectionLite[], staffId: string): ProfileClass[] {
  const by = new Map<string, ProfileClass>()
  for (const s of sections) {
    if (!s.courseName) continue
    const teachers = s.staff?.length ? s.staff.filter((m) => !m.endDate).map((m) => m.staffId) : [s.primaryTeacherId, ...(s.coTeacherIds ?? [])]
    if (!teachers.includes(staffId)) continue
    const gradeLevel = s.gradeLevel ?? ''
    const section = s.sectionIdentifier ?? s.sectionNumber ?? ''
    const label = [gradeLevel, section].filter(Boolean).join(' ') || s.courseName
    const c = by.get(label) ?? { label, gradeLevel, section, sectionId: s.sectionId, subjects: [], students: 0 }
    if (!c.subjects.includes(s.courseName)) c.subjects.push(s.courseName)
    c.students = Math.max(c.students, s.currentEnrollment ?? s.enrolledCount ?? s.studentCount ?? 0)
    by.set(label, c)
  }
  return [...by.values()].sort((a, b) => gradeRank(a.gradeLevel) - gradeRank(b.gradeLevel) || a.section.localeCompare(b.section))
}

/**
 * Who the classes someone taught went to, and from which day, as the classes'
 * dated staff record it. Answered only where they are on no class now and every
 * class they last taught got its next teacher of record on one same day.
 */
export function classesWentTo(sections: readonly SectionLite[], staffId: string): { staffIds: string[]; date: string } | undefined {
  if (sections.some((s) => s.primaryTeacherId === staffId || s.staff?.some((m) => m.staffId === staffId))) return undefined
  const ofRecord = (m: { classroomPosition?: string }) => m.classroomPosition === 'TeacherOfRecord'
  const taught = sections.flatMap((section) => {
    const end = (section.staffHistory ?? []).filter((m) => m.staffId === staffId && ofRecord(m)).map((m) => m.endDate).sort().at(-1)
    return end ? [{ section, end }] : []
  })
  const last = taught.map((c) => c.end).sort().at(-1)
  const next = taught
    .filter((c) => c.end === last)
    .map(({ section, end }) =>
      [...(section.staff ?? []), ...(section.staffHistory ?? [])]
        .filter((m) => ofRecord(m) && !!m.beginDate && m.beginDate > end)
        .sort((a, b) => a.beginDate!.localeCompare(b.beginDate!))[0],
    )
  const date = next[0]?.beginDate
  if (!date || next.some((m) => m?.beginDate !== date)) return undefined
  return { staffIds: [...new Set(next.map((m) => m!.staffId))], date }
}

export interface LeaveBuckets {
  waiting: LeaveRequestResponseDto[]
  coming: LeaveRequestResponseDto[]
  taken: LeaveRequestResponseDto[]
  /** School days taken this year. */
  daysTaken: number
}

/** Their leave this school year: waiting for an answer, approved and still ahead, taken (newest first). */
export function leaveBuckets(leaves: readonly LeaveRequestResponseDto[], today: string, yearStart: string): LeaveBuckets {
  const byStart = (a: LeaveRequestResponseDto, b: LeaveRequestResponseDto) => a.startDate.localeCompare(b.startDate)
  const waiting = leaves.filter((l) => isWaiting(l.status) && l.endDate.slice(0, 10) >= today).sort(byStart)
  const coming = leaves.filter((l) => isTaken(l.status) && l.startDate.slice(0, 10) > today).sort(byStart)
  const taken = leaves.filter((l) => isTaken(l.status) && l.startDate.slice(0, 10) <= today && l.endDate.slice(0, 10) >= yearStart).sort((a, b) => byStart(b, a))
  return { waiting, coming, taken, daysTaken: taken.reduce((n, l) => n + (l.totalDays ?? 0), 0) }
}

const DAY_MS = 86_400_000
export function daysFrom(today: string, day: string): number {
  return Math.round((Date.parse(`${day.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS)
}

/** One paper the school keeps about a person, from their credentials or the school's copies. */
export interface Paper {
  name?: CredentialResponseDto['name']
  expirationDate?: CredentialResponseDto['expirationDate']
  renewalReminderDays?: CredentialResponseDto['renewalReminderDays']
}

/** The paper that runs out next within its reminder window (60 days unless the paper says), not yet run out. */
export function paperRunningOut(papers: readonly Paper[], today: string): (Paper & { daysLeft: number }) | null {
  let next: (Paper & { daysLeft: number }) | null = null
  for (const p of papers) {
    if (!p.expirationDate) continue
    const daysLeft = daysFrom(today, p.expirationDate)
    if (daysLeft < 0 || daysLeft > (p.renewalReminderDays ?? 60)) continue
    if (!next || daysLeft < next.daysLeft) next = { ...p, daysLeft }
  }
  return next
}

/** "Teaching license", then the rest of the papers in the order kept. */
export function papersInOrder<T extends Paper>(papers: readonly T[]): T[] {
  return [...papers].sort((a, b) => (a.expirationDate ? 0 : 1) - (b.expirationDate ? 0 : 1))
}

/** The school year a day falls in, by the year's starting month: its first calendar year. */
export function schoolYearOf(day: string, startMonth: number): number {
  const year = Number(day.slice(0, 4))
  return Number(day.slice(5, 7)) >= startMonth ? year : year - 1
}

/** "2019–20" */
export function schoolYearLabel(first: number): string {
  return `${first}–${String((first + 1) % 100).padStart(2, '0')}`
}

/** A mobile as the profile shows it: a North American number "(970) •••-0118", any other its last four. */
export function maskedPhone(phone: string | undefined): string | undefined {
  const d = phone?.replace(/\D/g, '') ?? ''
  if (d.length < 7) return undefined
  const written = phone!.trim()
  const nanp = (/^\(\d{3}\)/.test(written) && d.length === 10) || (written.startsWith('+1') && d.length === 11)
  return nanp ? `(${d.slice(-10, -7)}) •••-${d.slice(-4)}` : `••• ${d.slice(-4)}`
}

/** The job's own words: "Teacher" of "Teacher · Math". */
export function jobName(title: string | undefined): string | undefined {
  return title?.split(' · ')[0]?.trim() || undefined
}

/** "18 Meadow Lane, Ridgeton" */
export function homeAddress(staff: ProfileStaff): string | undefined {
  if (isDirectory(staff)) return undefined
  const a = staff.addresses?.find((x) => x.addressTypeDescriptor === 'home') ?? staff.addresses?.[0]
  const line = [a?.streetNumberName, a?.city].filter(Boolean).join(', ')
  return line || undefined
}
