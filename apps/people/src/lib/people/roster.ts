/**
 * One row per staff member with everything the People screens show about
 * them: today (working, on leave, long leave, suspended, left), readiness,
 * classrooms, login and the one flag that asks for an action.
 *
 * One meaning per figure: the band, the chips, the flags and the list all
 * read these rows, so they always agree.
 */
import type { LeaveRequestResponseDto, StaffResponseDto } from '@aibrains/shared-types'
import { CANT_SIGN_IN_STATES } from '@edforge/types'
import { covers, isHalfDay, isLongLeave, isTaken, isWaiting } from './leave'
import { familyOf, teaches, type JobFamily } from './jobs'
import type { SectionLite } from './types'

export const ENDED: ReadonlySet<string> = new Set(['terminated', 'resigned', 'retired'])

export type Today =
  | { kind: 'working' }
  | { kind: 'leave'; leave: LeaveRequestResponseDto; half: boolean }
  | { kind: 'long'; leave: LeaveRequestResponseDto }
  | { kind: 'suspended' }
  | { kind: 'left'; status: string; on?: string }

/** Login as the operator reads it. `left` people keep their real state so "left, still signs in" can show. */
export type Login = 'active' | 'invited' | 'none' | 'disabled' | 'unknown'

export interface Readiness {
  record: boolean
  job: boolean
  login: boolean
  /** Null for people who don't teach: the dot is hidden, not greyed. */
  classrooms: boolean | null
}

/** In priority order: a row's primary `flag` is the first of its `flags` that applies. */
export const FLAGS = ['leftlogin', 'nologin', 'invited', 'noroom', 'nophone'] as const
export type StaffFlag = (typeof FLAGS)[number]

export const CHIPS = ['staff', 'working', 'leave', 'suspended', 'new', 'left'] as const
export type StaffChip = (typeof CHIPS)[number]

export interface Teaching {
  classrooms: SectionLite[]
  /** Students across the classrooms. */
  students: number
  /** Meetings a week across the classrooms; null when none of them has a timetable. */
  periods: number | null
}

export interface PersonRow {
  staff: StaffResponseDto
  id: string
  name: string
  /** Others on staff with the same name: show the staff ID beside it. */
  sameName: number
  onStaff: boolean
  isNew: boolean
  today: Today
  login: Login
  readiness: Readiness
  ready: number
  readyOf: number
  teaching: Teaching
  /** The first leave request waiting for an answer, if any. */
  waiting?: LeaveRequestResponseDto
  /** The next approved leave that starts after today, if any. */
  nextLeave?: LeaveRequestResponseDto
  /** From the user account, when the caller may read it. */
  account?: AccountInfo
  /** Every flag that applies, in FLAGS order: counts, names and the ?flag= filter read these. */
  flags: StaffFlag[]
  /** The first of `flags`: what the row itself shows and sorts by. */
  flag?: StaffFlag
}

/** The parts of a user account People shows: when the last invite went, the last sign-in, 2-step, sign-in roles. */
export interface AccountInfo {
  lastInvitedAt?: string
  lastLoginAt?: string
  /** R4B-6: null when the sign-in service could not say. */
  mfaEnabled?: boolean | null
  roles: string[]
}

export const fullName = (s: Pick<StaffResponseDto, 'firstName' | 'middleName' | 'lastSurname'>): string =>
  [s.firstName, s.middleName, s.lastSurname].filter(Boolean).join(' ').trim()

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The staff ID people read (e.g. BM6414): never the record's UUID, which some older records carry as their staff ID. */
export function staffCode(s: Pick<StaffResponseDto, 'staffId' | 'staffUniqueId'>): string | undefined {
  const code = s.staffUniqueId?.trim()
  return code && code !== s.staffId && !UUID.test(code) ? code : undefined
}

/** Classrooms each staff member is on now (teacher of record or co-teacher), with their weekly meetings. */
export function teachingByStaff(sections: readonly SectionLite[]): Map<string, Teaching> {
  const out = new Map<string, Teaching>()
  for (const s of sections) {
    const ids = s.staff?.length
      ? s.staff.filter((m) => !m.endDate).map((m) => m.staffId)
      : [s.primaryTeacherId, ...(s.coTeacherIds ?? [])].filter((x): x is string => !!x)
    for (const id of new Set(ids)) {
      const t = out.get(id) ?? { classrooms: [], students: 0, periods: null }
      t.classrooms.push(s)
      t.students += s.currentEnrollment ?? s.enrolledCount ?? s.studentCount ?? 0
      if (s.meetings?.length) t.periods = (t.periods ?? 0) + s.meetings.length
      out.set(id, t)
    }
  }
  return out
}

/** The start date, unless it is just the day the record was imported (then it says nothing about when they started). */
export function knownHireDate(s: Pick<StaffResponseDto, 'hireDate' | 'createdAt'>): string | undefined {
  const hired = s.hireDate?.slice(0, 10)
  return hired && hired !== s.createdAt?.slice(0, 10) ? hired : undefined
}

function todayOf(staff: StaffResponseDto, leaves: readonly LeaveRequestResponseDto[], day: string): Today {
  if (ENDED.has(staff.employmentStatus)) return { kind: 'left', status: staff.employmentStatus, on: staff.terminationDate }
  if (staff.employmentStatus === 'suspended') return { kind: 'suspended' }
  const now = leaves.find((l) => isTaken(l.status) && covers(l, day))
  if (now) return isLongLeave(now) ? { kind: 'long', leave: now } : { kind: 'leave', leave: now, half: isHalfDay(now.durationType) }
  return { kind: 'working' }
}

function loginOf(staff: StaffResponseDto): Login {
  return staff.accessStatus ?? 'unknown'
}

function flagsOf(row: Omit<PersonRow, 'flag' | 'flags'>): StaffFlag[] {
  if (row.today.kind === 'left') return row.login === 'active' ? ['leftlogin'] : []
  const out: StaffFlag[] = []
  if (row.login === 'none') out.push('nologin')
  if (row.login === 'invited') out.push('invited')
  if (row.readiness.classrooms === false) out.push('noroom')
  if (!row.staff.phone) out.push('nophone')
  return out
}

/** Whether `flag` applies to the row (not only its primary flag). */
export const hasFlag = (row: Pick<PersonRow, 'flags'>, flag: StaffFlag): boolean => row.flags.includes(flag)

export interface RosterInput {
  staff: readonly StaffResponseDto[]
  schoolId: string
  /** The school's leave overlapping at least today and the coming weeks. */
  leaves?: readonly LeaveRequestResponseDto[]
  sections?: readonly SectionLite[]
  /** The school's today, YYYY-MM-DD. */
  today: string
  /** First day of the current academic year; people hired on or after it are new. */
  yearStart?: string
  /** User accounts by userId (GET /users?schoolId). */
  accounts?: ReadonlyMap<string, AccountInfo>
}

/**
 * One person's roster row (W2-E3 part 2, S3-19): the roster's own row when
 * the person is on it, else a row built from their record, with the leave
 * known for them (their own leave read, when the screen has it, and the
 * roster's), so a person off the roster still shows today's leave.
 */
export function personRow(
  rows: readonly PersonRow[],
  staff: StaffResponseDto,
  ctx: { schoolId: string | null | undefined; today: string; leaves?: readonly LeaveRequestResponseDto[]; ownLeave?: readonly LeaveRequestResponseDto[] },
): PersonRow {
  const onRoster = rows.find((r) => r.id === staff.staffId)
  if (onRoster) return onRoster
  return buildRoster({ staff: [staff], schoolId: ctx.schoolId ?? staff.primarySchoolId, leaves: personLeave(staff.staffId, ctx.ownLeave, ctx.leaves), today: ctx.today })[0]
}

/** A person's leave: their own leave read first, then any of theirs the school's read holds, once each. */
export function personLeave(staffId: string, own: readonly LeaveRequestResponseDto[] | undefined, school: readonly LeaveRequestResponseDto[] | undefined): LeaveRequestResponseDto[] {
  const byId = new Map((own ?? []).map((l) => [l.leaveId, l]))
  for (const l of school ?? []) if (l.staffId === staffId && !byId.has(l.leaveId)) byId.set(l.leaveId, l)
  return [...byId.values()]
}

export function buildRoster(input: RosterInput): PersonRow[] {
  const leavesBy = new Map<string, LeaveRequestResponseDto[]>()
  for (const l of input.leaves ?? []) leavesBy.set(l.staffId, [...(leavesBy.get(l.staffId) ?? []), l])
  const teaching = teachingByStaff(input.sections ?? [])
  const names = new Map<string, number>()
  const visible = input.staff.filter((s) => !s.archivedAt)
  for (const s of visible) names.set(fullName(s).toLowerCase(), (names.get(fullName(s).toLowerCase()) ?? 0) + 1)
  const yearStart = input.yearStart ?? new Date(Date.parse(input.today) - 365 * 86_400_000).toISOString().slice(0, 10)

  return visible.map((staff) => {
    const name = fullName(staff)
    const leaves = (leavesBy.get(staff.staffId) ?? []).slice().sort((a, b) => a.startDate.localeCompare(b.startDate))
    const today = todayOf(staff, leaves, input.today)
    const login = loginOf(staff)
    const t = teaching.get(staff.staffId) ?? { classrooms: [], students: 0, periods: null }
    const assigned = (staff.schoolAssignments ?? []).some((a) => a.schoolId === input.schoolId && !a.endDate) || staff.primarySchoolId === input.schoolId
    const readiness: Readiness = {
      record: !!(staff.staffUniqueId && staff.phone && staff.birthDate),
      job: !!staff.role && assigned,
      login: login === 'active',
      classrooms: teaches(staff.role) ? t.classrooms.length > 0 : null,
    }
    const facts = [readiness.record, readiness.job, readiness.login, readiness.classrooms].filter((x): x is boolean => x !== null)
    const base = {
      staff,
      id: staff.staffId,
      name,
      sameName: (names.get(name.toLowerCase()) ?? 1) - 1,
      onStaff: today.kind !== 'left',
      isNew: (knownHireDate(staff) ?? '') >= yearStart && today.kind !== 'left',
      today,
      login,
      readiness,
      ready: facts.filter(Boolean).length,
      readyOf: facts.length,
      teaching: t,
      waiting: leaves.find((l) => isWaiting(l.status)),
      nextLeave: leaves.find((l) => isTaken(l.status) && l.startDate.slice(0, 10) > input.today),
      account: staff.userId ? input.accounts?.get(staff.userId) : undefined,
    }
    const flags = flagsOf(base)
    return { ...base, flags, flag: flags[0] }
  })
}

export function inChip(row: PersonRow, chip: StaffChip): boolean {
  switch (chip) {
    case 'staff':
      return row.onStaff
    case 'working':
      return row.today.kind === 'working'
    case 'leave':
      return row.today.kind === 'leave' || row.today.kind === 'long'
    case 'suspended':
      return row.today.kind === 'suspended'
    case 'new':
      return row.isNew
    case 'left':
      return row.today.kind === 'left'
  }
}

export interface RosterCounts {
  onStaff: number
  working: number
  away: number
  suspended: number
  left: number
  isNew: number
  setUp: number
  /** No login + invited + login off, among people on staff. */
  cantSignIn: number
  login: Record<'active' | 'invited' | 'none' | 'disabled', number>
  flags: Record<StaffFlag, number>
  chips: Record<StaffChip, number>
  /** Teachers by classroom count: none, 1–2, 3–4, 5–6, 7+. */
  load: [number, number, number, number, number]
  /** People on staff by job family. */
  families: Record<JobFamily, number>
  /** Left since the start of the year. */
  leftThisYear: number
  /** Signs in with 2-step on, of those who sign in; null unless some account says whether 2-step is on. */
  mfaOn: number | null
}

export function rosterCounts(rows: readonly PersonRow[], yearStart = ''): RosterCounts {
  const on = rows.filter((r) => r.onStaff)
  const flags = Object.fromEntries(FLAGS.map((f) => [f, rows.filter((r) => hasFlag(r, f)).length])) as Record<StaffFlag, number>
  const chips = Object.fromEntries(CHIPS.map((c) => [c, rows.filter((r) => inChip(r, c)).length])) as Record<StaffChip, number>
  const login = { active: 0, invited: 0, none: 0, disabled: 0 }
  for (const r of on) if (r.login !== 'unknown') login[r.login] += 1
  const load: RosterCounts['load'] = [0, 0, 0, 0, 0]
  for (const r of on.filter((x) => x.readiness.classrooms !== null)) {
    const n = r.teaching.classrooms.length
    load[n === 0 ? 0 : n <= 2 ? 1 : n <= 4 ? 2 : n <= 6 ? 3 : 4] += 1
  }
  const families: Record<JobFamily, number> = { teaching: 0, leadership: 0, office: 0, care: 0 }
  for (const r of on) families[familyOf(r.staff.role)] += 1
  const mfaKnown = rows.some((r) => typeof r.account?.mfaEnabled === 'boolean')
  return {
    families,
    leftThisYear: rows.filter((r) => r.today.kind === 'left' && (!r.today.on || r.today.on.slice(0, 10) >= yearStart)).length,
    mfaOn: mfaKnown ? on.filter((r) => r.login === 'active' && r.account?.mfaEnabled).length : null,
    onStaff: on.length,
    working: chips.working,
    away: chips.leave,
    suspended: chips.suspended,
    left: chips.left,
    isNew: chips.new,
    setUp: on.filter((r) => r.ready === r.readyOf).length,
    cantSignIn: CANT_SIGN_IN_STATES.reduce((sum, s) => sum + login[s], 0),
    login,
    flags,
    chips,
    load,
  }
}

export type StaffSort = 'look' | 'name' | 'ready' | 'joined'


export function filterRoster(
  all: readonly PersonRow[],
  q: { text?: string; chip?: StaffChip; flag?: StaffFlag; job?: string; login?: string; sort?: StaffSort },
): PersonRow[] {
  const text = q.text?.trim().toLowerCase()
  let rows = all.filter((r) => {
    if (text) return [r.name, r.staff.email, r.staff.staffUniqueId, r.staff.title].some((v) => v?.toLowerCase().includes(text)) || (!!r.staff.phone && r.staff.phone.replace(/\D/g, '').includes(text.replace(/\D/g, '') || '\u0000'))
    if (q.flag) return hasFlag(r, q.flag)
    return inChip(r, q.chip ?? 'staff')
  })
  if (q.job) rows = rows.filter((r) => r.staff.role === q.job)
  if (q.login) rows = rows.filter((r) => r.login === q.login)
  const lookRank = (r: PersonRow) => {
    // "Needs a look first" (P-2 Staff board): who can't sign in comes first (no login, invited, sign-in off), then the other flags in order.
    if (r.onStaff && r.today.kind !== 'suspended') {
      const cant = (CANT_SIGN_IN_STATES as readonly string[]).indexOf(r.login)
      if (cant >= 0) return cant
    }
    const base = CANT_SIGN_IN_STATES.length
    if (r.flag === 'leftlogin') return base
    if (r.today.kind === 'suspended') return base + 1
    if (r.flag) return base + 2 + FLAGS.indexOf(r.flag)
    return base + 2 + FLAGS.length + (r.today.kind === 'working' ? 1 : 0)
  }
  const byName = (a: PersonRow, b: PersonRow) => a.name.localeCompare(b.name)
  const sorters: Record<StaffSort, (a: PersonRow, b: PersonRow) => number> = {
    look: (a, b) => lookRank(a) - lookRank(b) || a.ready / a.readyOf - b.ready / b.readyOf || byName(a, b),
    name: byName,
    ready: (a, b) => a.ready / a.readyOf - b.ready / b.readyOf || byName(a, b),
    joined: (a, b) => (b.staff.hireDate ?? '').localeCompare(a.staff.hireDate ?? '') || byName(a, b),
  }
  return rows.slice().sort(sorters[q.sort ?? 'look'])
}
