/**
 * Students rules shared by the Students, Families and Enrollments tabs and the
 * Add student page: status groups, the attendance band, the roster checks
 * (low attendance, in no classroom, may be a duplicate or re-admitted, no
 * guardian phone, looks like a test record), search across students and their
 * guardians, grouping by grade or family, sibling suggestions and CSV rows.
 * Pure, so pages and tests share one implementation.
 */
import { csvCell } from '@edforge/ui/csv'
import { LOW_ATTENDANCE_THRESHOLD } from '@edforge/config/attendance'
import { sortGradeCodes } from '../../schemas/course.form'
import type { DuplicateCandidateGroup, StudentMatchReason } from '../../types/wave1'

export interface GuardianLike {
  guardianId?: string
  firstName: string
  lastName: string
  relationship: string
  isPrimary?: boolean
  canPickup?: boolean
  hasPortalAccess?: boolean
  /** On the full record only; the list never carries it. */
  phone?: string | null
  /** Whether a phone is on record, which the list carries instead of the phone. */
  hasPhone?: boolean
  /** A custody or no-contact restriction: staff see the contact, other guardians and portals do not. */
  contactRestricted?: boolean
}

export interface GuardianContactFields {
  email?: string | null
  phone?: string | null
  alternatePhone?: string | null
  contactRestricted?: boolean
  /** The reader's role may not see guardian contact details (guardian directory). */
  contactMasked?: boolean
  /** Staff reads of one student: not marked here, but this person or number is "no contact" on another record. Read only. */
  contactRestrictedElsewhere?: boolean
}

/** Warn before anyone uses this guardian's number. Takes any guardian DTO; an absent field is false. */
export function markedElsewhere(g: object | null | undefined): boolean {
  const seen = g as GuardianContactFields | null | undefined
  return !!seen?.contactRestrictedElsewhere && !seen.contactRestricted
}

/**
 * The marker a guardian's contact needs: `restricted` for a "no contact" mark,
 * with or without the details (the server may hold them back from this role);
 * `elsewhere` when the mark is on another record; `hidden` when the contact is
 * masked for this reader.
 */
export function guardianContactMarker(g: GuardianContactFields): 'restricted' | 'hidden' | 'elsewhere' | null {
  if (g.contactRestricted) return 'restricted'
  if (g.contactMasked) return 'hidden'
  return g.contactRestrictedElsewhere ? 'elsewhere' : null
}

const KNOWN_LINK_FAILURES = new Set(['NO_EMAIL', 'ACCOUNT_DISABLED'])

/** The key under `guardian.linkFailure` for the code a failed portal link carries. */
export function linkFailureKey(code: string | undefined): string {
  return code && KNOWN_LINK_FAILURES.has(code) ? code : 'other'
}

export interface StudentLike {
  studentId: string
  firstName: string
  lastName: string
  middleName?: string
  preferredName?: string
  studentNumber?: string
  dateOfBirth?: string
  currentGradeLevel: string
  status: string
  gender?: string
  enrollmentDate?: string
  emisStudentId?: string
  guardians?: readonly GuardianLike[] | null
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

export type StatusGroup = 'active' | 'pending' | 'suspended' | 'left'
export type StatusFilter = 'active_pending' | StatusGroup | 'all'

export const STATUS_FILTERS: readonly StatusFilter[] = ['active', 'pending', 'suspended', 'left', 'active_pending', 'all']

/**
 * The Students list's one headline (S3-04, L-15): the active students, as the
 * phone list, the Academics tile and Bill students count them. Every other
 * scope (pending, suspended, left, all on file) is a Status pill option.
 */
export const DEFAULT_STUDENT_STATUS = 'active' satisfies StatusFilter

export interface StudentsListModel {
  /** Active students: the figure every surface calls "N active". */
  active: number
  /** The scope the list shows. */
  status: StatusFilter
  /** Students in that scope, before the grade, check and search narrow it. */
  inScope: number
}

export function studentsListModel(students: readonly { status?: string | null }[], status: StatusFilter = DEFAULT_STUDENT_STATUS): StudentsListModel {
  let active = 0
  let inScope = 0
  for (const s of students) {
    if (matchesStatus(s.status ?? '', 'active')) active++
    if (matchesStatus(s.status ?? '', status)) inScope++
  }
  return { active, status, inScope }
}

const LEFT = new Set(['inactive', 'withdrawn', 'transferred', 'graduated'])

export function statusGroup(status: string): StatusGroup {
  if (status === 'pending') return 'pending'
  if (status === 'suspended') return 'suspended'
  if (LEFT.has(status)) return 'left'
  return 'active'
}

/** The server re-enrolls a student who is withdrawn, transferred, graduated or inactive: exactly the ones the list calls Left. */
export function canReEnroll(status: string): boolean {
  return statusGroup(status) === 'left'
}

export function matchesStatus(status: string, filter: StatusFilter): boolean {
  const g = statusGroup(status)
  if (filter === 'all') return true
  if (filter === 'active_pending') return g === 'active' || g === 'pending'
  return g === filter
}

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

function fullName(p: { firstName: string; middleName?: string; lastName: string }): string {
  return [p.firstName, p.middleName, p.lastName].filter(Boolean).join(' ')
}

export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Whole years between a birthday and a day (both YYYY-MM-DD), or null when either is missing. */
export function ageOn(dateOfBirth: string | undefined, today: string): number | null {
  if (!dateOfBirth || !today) return null
  const [by, bm, bd] = dateOfBirth.slice(0, 10).split('-').map(Number)
  const [ty, tm, td] = today.slice(0, 10).split('-').map(Number)
  if (!by || !ty) return null
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0)
}

/** The primary guardian, else the first. */
export function primaryGuardian(s: StudentLike): GuardianLike | null {
  const gs = s.guardians ?? []
  return gs.find((g) => g.isPrimary) ?? gs[0] ?? null
}

/**
 * The guardian to show and to call: the primary, else the first. A
 * contact-restricted one steps aside for a guardian who may be called.
 */
export function guardianToShow<G extends { isPrimary?: boolean; contactRestricted?: boolean; phone?: string | null }>(guardians: readonly G[] | null | undefined): G | undefined {
  const all = guardians ?? []
  const first = all.find((g) => g.isPrimary) ?? all[0]
  if (!first?.contactRestricted) return first
  const open = all.filter((g) => !g.contactRestricted)
  return open.find((g) => g.phone) ?? open[0] ?? first
}

/** The number a Call button may dial: never a contact-restricted guardian's. */
export function callablePhone(g: { contactRestricted?: boolean; phone?: string | null } | null | undefined): string | undefined {
  return g && !g.contactRestricted ? g.phone || undefined : undefined
}

/** Guardians for an avatar stack: primary first, at most `max`, and how many more. */
export function guardianStack(s: StudentLike, max = 3): { shown: GuardianLike[]; more: number } {
  const gs = s.guardians ?? []
  const p = primaryGuardian(s)
  const ordered = p ? [p, ...gs.filter((g) => g !== p)] : []
  return { shown: ordered.slice(0, max), more: Math.max(0, ordered.length - max) }
}

function digits(v: string | null | undefined): string {
  return (v ?? '').replace(/\D/g, '')
}

function hasPhone(g: GuardianLike): boolean | null {
  if (typeof g.hasPhone === 'boolean') return g.hasPhone
  if (g.phone === undefined) return null
  return digits(g.phone).length >= 7
}

/** True when no guardian has a phone; null when the data does not say (a restricted guardian's marker can be left out). */
export function noGuardianPhone(s: StudentLike): boolean | null {
  const gs = s.guardians ?? []
  if (gs.length === 0) return true
  const known = gs.map(hasPhone)
  if (known.some((k) => k === true)) return false
  if (known.every((k) => k === false)) return true
  return null
}

// ---------------------------------------------------------------------------
// Attendance
// ---------------------------------------------------------------------------

export type AttendanceBand = 'good' | 'low' | 'none'

/** At the threshold and up good, below it low (at risk, S3-01); no records is none, never 0%. */
export function attendanceBand(rate: number | null | undefined): AttendanceBand {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return 'none'
  return rate >= LOW_ATTENDANCE_THRESHOLD ? 'good' : 'low'
}

// ---------------------------------------------------------------------------
// Duplicates and test records
// ---------------------------------------------------------------------------

export interface DuplicateMatch {
  otherIds: string[]
  reasons: StudentMatchReason[]
  /** Another of the records has left: likely a returning child, not a second one. */
  readmitted: boolean
}

/**
 * The duplicate candidate groups across the pages read, keeping only
 * well-formed ones: a page without `items`, or a group without `students` and
 * `pairs`, is skipped instead of crashing the Students tab.
 */
export function duplicateGroupsOf(pages: readonly { items?: readonly DuplicateCandidateGroup[] | null }[] | undefined): DuplicateCandidateGroup[] {
  return (pages ?? []).flatMap((p) => p?.items ?? []).filter((g) => !!g && Array.isArray(g.students) && Array.isArray(g.pairs))
}

/**
 * Each student in the server's duplicate candidates: the records it may be
 * the same child as, why, and whether one of those has left. Twins share a
 * birthday and a guardian, so this only ever says "may be".
 */
export function duplicateIndex(groups: readonly DuplicateCandidateGroup[]): Map<string, DuplicateMatch> {
  const out = new Map<string, DuplicateMatch>()
  for (const group of groups) {
    const left = new Map(group.students.map((x) => [x.studentId, statusGroup(x.status) === 'left']))
    for (const { studentIds: [a, b], reasonCodes } of group.pairs) {
      for (const [self, other] of [[a, b], [b, a]] as const) {
        const prev = out.get(self) ?? { otherIds: [], reasons: [], readmitted: false }
        out.set(self, {
          otherIds: prev.otherIds.includes(other) ? prev.otherIds : [...prev.otherIds, other],
          reasons: [...new Set([...prev.reasons, ...reasonCodes])],
          readmitted: prev.readmitted || (!!left.get(other) && !left.get(self)),
        })
      }
    }
  }
  return out
}

const TEST_WORDS = /\b(test|smoke|demo|sample|dummy)\b/i
const TEST_PATTERNS = [/^zz\s/i, /\bimport_\d+\b/i]

export function looksLikeTest(s: StudentLike): boolean {
  const text = [fullName(s), s.studentNumber ?? ''].join(' ')
  return TEST_WORDS.test(text) || TEST_PATTERNS.some((p) => p.test(text))
}

// ---------------------------------------------------------------------------
// Checks and filters
// ---------------------------------------------------------------------------

// The app's one definition of low attendance, passed on to the Students tabs.
export { LOW_ATTENDANCE_THRESHOLD } from '@edforge/config/attendance'

export type StudentCheck = 'low_attendance' | 'no_classroom' | 'duplicate' | 'no_phone' | 'test'

const STUDENT_CHECKS: readonly StudentCheck[] = ['low_attendance', 'no_classroom', 'duplicate', 'no_phone', 'test']

export interface CheckContext {
  rates: ReadonlyMap<string, number>
  classrooms: ReadonlyMap<string, number> | null
  duplicates: ReadonlyMap<string, DuplicateMatch>
  /** Below this rate this term so far (the list's term rate) a student counts as low attendance. */
  threshold?: number
}

export function studentChecks(s: StudentLike, ctx: CheckContext): StudentCheck[] {
  const out: StudentCheck[] = []
  const active = statusGroup(s.status) === 'active'
  const rate = ctx.rates.get(s.studentId)
  if (active && rate !== undefined && rate < (ctx.threshold ?? LOW_ATTENDANCE_THRESHOLD)) out.push('low_attendance')
  if (active && ctx.classrooms && (ctx.classrooms.get(s.studentId) ?? 0) === 0) out.push('no_classroom')
  if (ctx.duplicates.has(s.studentId)) out.push('duplicate')
  if (noGuardianPhone(s) === true) out.push('no_phone')
  if (looksLikeTest(s)) out.push('test')
  return out
}

export interface StudentFilter {
  query?: string
  /** Students the server matched for the query (a guardian's phone): shown too. */
  queryMatches?: ReadonlySet<string> | null
  grade?: string | null
  status?: StatusFilter
  check?: StudentCheck | null
}

/** Name, student number, reporting ID, guardian names and (when present) guardian phone digits. */
export function matchesQuery(s: StudentLike, query: string): boolean {
  const q = normalizeName(query)
  if (!q) return true
  const qd = digits(query)
  const text = [fullName(s), s.preferredName ?? '', s.studentNumber ?? '', s.emisStudentId ?? '', ...(s.guardians ?? []).map((g) => `${g.firstName} ${g.lastName}`)]
    .map(normalizeName)
    .join(' | ')
  if (text.includes(q)) return true
  return qd.length >= 3 && (s.guardians ?? []).some((g) => digits(g.phone).includes(qd))
}

/**
 * Students matching every filter. `skip` leaves one filter out, so chips can
 * count what each would show with the others applied.
 */
export function filterStudents<S extends StudentLike>(
  students: readonly S[],
  f: StudentFilter,
  checksOf: (s: S) => readonly StudentCheck[],
  skip?: keyof StudentFilter,
): S[] {
  const status = skip === 'status' ? 'all' : f.status ?? DEFAULT_STUDENT_STATUS
  return students.filter((s) => {
    if (!matchesStatus(s.status, status)) return false
    if (skip !== 'query' && f.query && !matchesQuery(s, f.query) && !f.queryMatches?.has(s.studentId)) return false
    if (skip !== 'grade' && f.grade && s.currentGradeLevel !== f.grade) return false
    if (skip !== 'check' && f.check && !checksOf(s).includes(f.check)) return false
    return true
  })
}

/** How many students fail each check. */
export function checkCounts<S extends StudentLike>(students: readonly S[], checksOf: (s: S) => readonly StudentCheck[]): Record<StudentCheck, number> {
  const counts = Object.fromEntries(STUDENT_CHECKS.map((c) => [c, 0])) as Record<StudentCheck, number>
  for (const s of students) for (const c of checksOf(s)) counts[c]++
  return counts
}

// ---------------------------------------------------------------------------
// Grouping
// ---------------------------------------------------------------------------

export interface StudentGroup<S extends StudentLike> {
  key: string
  kind: 'grade' | 'family' | 'none'
  label: string | null
  students: S[]
}

const STUDENTS_PAGE_SIZE = 25

/**
 * Group rows only from a full page up: a list shorter than a page reads as
 * one list, without a heading per grade (P-2 "group rows dropped under 25").
 * Families stay grouped, since the family is the point of that view.
 */
export function showGroupRows(kind: StudentGroup<StudentLike>['kind'], shown: number): boolean {
  return kind === 'family' || shown >= STUDENTS_PAGE_SIZE
}

/** How many students each Status choice would show, every other filter left as it is. */
export function statusCounts(students: readonly { status?: string | null }[]): Record<StatusFilter, number> {
  const out = Object.fromEntries(STATUS_FILTERS.map((f) => [f, 0])) as Record<StatusFilter, number>
  for (const s of students) for (const f of STATUS_FILTERS) if (matchesStatus(s.status ?? '', f)) out[f]++
  return out
}

export interface GroupPage<S extends StudentLike> {
  /** The page, from 1, clamped to the pages there are. */
  page: number
  pages: number
  /** The rows on the page, in list order: 1-based, 0 when there are none. */
  from: number
  to: number
  total: number
  /** Each group with rows on the page, with its whole count for the heading, and the page it goes on to (null when it ends here). */
  groups: (StudentGroup<S> & { count: number; continuesOn: number | null })[]
}

/** One page of the grouped list: the groups keep their order and their full counts. */
export function pageOfGroups<S extends StudentLike>(groups: readonly StudentGroup<S>[], page: number, size = STUDENTS_PAGE_SIZE): GroupPage<S> {
  const total = groups.reduce((n, g) => n + g.students.length, 0)
  const pages = Math.max(1, Math.ceil(total / size))
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pages)
  const start = (current - 1) * size
  const end = start + size
  const out: GroupPage<S>['groups'] = []
  let at = 0
  for (const g of groups) {
    const first = at
    at += g.students.length
    const lo = Math.max(start, first)
    const hi = Math.min(end, at)
    if (lo < hi) out.push({ ...g, students: g.students.slice(lo - first, hi - first), count: g.students.length, continuesOn: at > end ? current + 1 : null })
  }
  return { page: current, pages, from: total ? start + 1 : 0, to: Math.min(end, total), total, groups: out }
}

/** The page (from 1) a student's row is on, or null when the list does not show them. */
export function pageOfStudent<S extends StudentLike>(groups: readonly StudentGroup<S>[], studentId: string, size = STUDENTS_PAGE_SIZE): number | null {
  let at = 0
  for (const g of groups) {
    const i = g.students.findIndex((s) => s.studentId === studentId)
    if (i >= 0) return Math.floor((at + i) / size) + 1
    at += g.students.length
  }
  return null
}

/** Grades in school order (PG, NUR … 12); students keep the order they came in (the server sorts by name). */
export function groupByGrade<S extends StudentLike>(students: readonly S[]): StudentGroup<S>[] {
  const grades = sortGradeCodes(students.map((s) => s.currentGradeLevel))
  return grades.map((g) => ({ key: g, kind: 'grade' as const, label: g, students: students.filter((s) => s.currentGradeLevel === g) }))
}

export interface FamilyRef {
  familyId: string
  name: string
}

/** Linked families by name, then everyone not linked to a family; students keep the order they came in. Never grouped by surname. */
export function groupByFamily<S extends StudentLike>(students: readonly S[], familyOf: ReadonlyMap<string, FamilyRef>): StudentGroup<S>[] {
  const fams = new Map<string, { name: string; students: S[] }>()
  const loose: S[] = []
  for (const s of students) {
    const f = familyOf.get(s.studentId)
    if (!f) { loose.push(s); continue }
    const e = fams.get(f.familyId) ?? { name: f.name, students: [] }
    e.students.push(s)
    fams.set(f.familyId, e)
  }
  const groups: StudentGroup<S>[] = [...fams.entries()]
    .sort((a, b) => a[1].name.localeCompare(b[1].name))
    .map(([id, e]) => ({ key: id, kind: 'family' as const, label: e.name, students: e.students }))
  if (loose.length) groups.push({ key: 'none', kind: 'family', label: null, students: loose })
  return groups
}

// ---------------------------------------------------------------------------
// Sibling suggestions
// ---------------------------------------------------------------------------

export interface SiblingSuggestion {
  studentIds: string[]
  reason: 'phone' | 'guardian'
}

/**
 * Students whose guardians share a phone, or (with no phones) the same father
 * and mother by name, and who are not in one family already. A shared name
 * alone is weak evidence, so name matches need every listed parent to agree.
 * Duplicates (same child) are left out: those are merges, not siblings.
 */
export function siblingSuggestions(
  students: readonly StudentLike[],
  familyOf: ReadonlyMap<string, FamilyRef>,
  duplicates: ReadonlyMap<string, DuplicateMatch>,
  dismissed: ReadonlySet<string> = new Set(),
): SiblingSuggestion[] {
  const keyed = new Map<string, { reason: SiblingSuggestion['reason']; ids: Set<string> }>()
  for (const s of students) {
    if (statusGroup(s.status) === 'left') continue
    const parents = [...new Set((s.guardians ?? []).filter((g) => g.relationship === 'father' || g.relationship === 'mother').map((g) => `${g.relationship}:${normalizeName(`${g.firstName} ${g.lastName}`)}`))].sort()
    const add = (key: string, reason: SiblingSuggestion['reason']) => {
      const e = keyed.get(key) ?? { reason, ids: new Set<string>() }
      e.ids.add(s.studentId)
      keyed.set(key, e)
    }
    for (const g of s.guardians ?? []) {
      const d = digits(g.phone)
      if (d.length >= 7) add(`p:${d}`, 'phone')
    }
    if (parents.length) add(`g:${parents.join('|')}`, 'guardian')
  }
  const seen = new Set<string>()
  const out: SiblingSuggestion[] = []
  for (const { reason, ids } of keyed.values()) {
    const list = [...ids].filter((id) => !(duplicates.get(id)?.otherIds ?? []).some((o) => ids.has(o))).sort()
    if (list.length < 2) continue
    const fams = new Set(list.map((id) => familyOf.get(id)?.familyId ?? `none:${id}`))
    if (fams.size < 2) continue
    const key = list.join(',')
    if (seen.has(key) || dismissed.has(key)) continue
    seen.add(key)
    out.push({ studentIds: list, reason })
  }
  return out.sort((a, b) => (a.reason === b.reason ? 0 : a.reason === 'phone' ? -1 : 1))
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

export interface StudentCsvLabels {
  headers: readonly string[]
  status: (s: StudentLike) => string
  grade: (code: string) => string
  relationship: (r: string) => string
}

/** One row per student: name, ID, grade, status, primary guardian, relationship, attendance. */
export function studentsToCsv(students: readonly StudentLike[], rates: ReadonlyMap<string, number>, labels: StudentCsvLabels): string {
  const rows = students.map((s) => {
    const g = primaryGuardian(s)
    const rate = rates.get(s.studentId)
    return [
      fullName(s),
      s.studentNumber ?? '',
      labels.grade(s.currentGradeLevel),
      labels.status(s),
      g ? `${g.firstName} ${g.lastName}` : '',
      g ? labels.relationship(g.relationship) : '',
      rate === undefined ? '' : `${Math.round(rate)}%`,
    ]
  })
  return [labels.headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\n')
}
