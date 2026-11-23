/**
 * Students rules shared by the Students, Families and Enrollments tabs and the
 * Add student page: status groups, the attendance band, the roster checks
 * (low attendance, in no classroom, may be a duplicate or re-admitted, no
 * guardian phone, looks like a test record), search across students and their
 * guardians, grouping by grade or family, sibling suggestions and CSV rows.
 * Pure, so pages and tests share one implementation.
 */
import { csvCell } from '@edforge/ui/csv'
import { sortGradeCodes } from '../../schemas/course.form'

export interface GuardianLike {
  guardianId?: string
  firstName: string
  lastName: string
  relationship: string
  isPrimary?: boolean
  canPickup?: boolean
  hasPortalAccess?: boolean
  /** Not on the list payload today (shoaibrain/edforge#1257); present on the full record. */
  phone?: string | null
  /** A non-PII marker the list may carry instead of the phone. */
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
}

/**
 * The marker a guardian's contact needs: `restricted` when the reader sees a
 * restricted guardian's contact (staff), `hidden` when the contact is masked
 * or was removed for this reader.
 */
export function guardianContactMarker(g: GuardianContactFields): 'restricted' | 'hidden' | null {
  if (g.contactMasked) return 'hidden'
  if (!g.contactRestricted) return null
  return g.email || g.phone || g.alternatePhone ? 'restricted' : 'hidden'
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

export const STATUS_FILTERS: readonly StatusFilter[] = ['active_pending', 'active', 'pending', 'suspended', 'left', 'all']

const LEFT = new Set(['inactive', 'withdrawn', 'transferred', 'graduated'])

export function statusGroup(status: string): StatusGroup {
  if (status === 'pending') return 'pending'
  if (status === 'suspended') return 'suspended'
  if (LEFT.has(status)) return 'left'
  return 'active'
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

export function fullName(p: { firstName: string; middleName?: string; lastName: string }): string {
  return [p.firstName, p.middleName, p.lastName].filter(Boolean).join(' ')
}

export function initials(p: { firstName: string; lastName: string }): string {
  return `${p.firstName.trim().charAt(0)}${p.lastName.trim().charAt(0)}`.toUpperCase()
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

/** True when no guardian has a phone; null when the data does not say (phones are not on the list today). */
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

export type AttendanceBand = 'good' | 'low' | 'bad' | 'none'

/** 90% and up good, 80–89% low, under 80% bad; no records is none, never 0%. */
export function attendanceBand(rate: number | null | undefined): AttendanceBand {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return 'none'
  if (rate >= 90) return 'good'
  if (rate >= 80) return 'low'
  return 'bad'
}

// ---------------------------------------------------------------------------
// Duplicates and test records
// ---------------------------------------------------------------------------

export interface DuplicateMatch {
  otherIds: string[]
  reason: 'name_birthday' | 'name_guardian'
  /** Another of the records has left: likely a returning child, not a second one. */
  readmitted: boolean
}

function guardianKey(s: StudentLike): string | null {
  const p = primaryGuardian(s)
  if (!p) return null
  const phone = digits(p.phone)
  return phone.length >= 7 ? `p:${phone}` : `n:${normalizeName(`${p.firstName} ${p.lastName}`)}`
}

/**
 * Students who may be the same child: same name and birthday, or same name and
 * the same primary guardian (phone when known, else name). Twins share a
 * birthday and a guardian, so this only ever says "may be".
 */
export function duplicateMatches(students: readonly StudentLike[]): Map<string, DuplicateMatch> {
  const byKey = new Map<string, { reason: DuplicateMatch['reason']; ids: StudentLike[] }>()
  const add = (key: string, reason: DuplicateMatch['reason'], s: StudentLike) => {
    const e = byKey.get(key) ?? { reason, ids: [] }
    e.ids.push(s)
    byKey.set(key, e)
  }
  for (const s of students) {
    const name = normalizeName(`${s.firstName} ${s.lastName}`)
    if (s.dateOfBirth) add(`b|${name}|${s.dateOfBirth.slice(0, 10)}`, 'name_birthday', s)
    const gk = guardianKey(s)
    if (gk) add(`g|${name}|${gk}`, 'name_guardian', s)
  }
  const out = new Map<string, DuplicateMatch>()
  for (const { reason, ids } of byKey.values()) {
    if (ids.length < 2) continue
    const anyLeft = ids.some((x) => statusGroup(x.status) === 'left')
    for (const s of ids) {
      const prev = out.get(s.studentId)
      const others = ids.filter((x) => x !== s).map((x) => x.studentId)
      const merged = [...new Set([...(prev?.otherIds ?? []), ...others])]
      out.set(s.studentId, {
        otherIds: merged,
        reason: prev?.reason === 'name_birthday' ? prev.reason : reason,
        readmitted: (prev?.readmitted ?? false) || (anyLeft && statusGroup(s.status) !== 'left'),
      })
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

export type StudentCheck = 'low_attendance' | 'no_classroom' | 'duplicate' | 'no_phone' | 'test'

export const STUDENT_CHECKS: readonly StudentCheck[] = ['low_attendance', 'no_classroom', 'duplicate', 'no_phone', 'test']

export interface CheckContext {
  rates: ReadonlyMap<string, number>
  classrooms: ReadonlyMap<string, number> | null
  duplicates: ReadonlyMap<string, DuplicateMatch>
  /** Below this 30-day rate a student counts as low attendance. */
  threshold?: number
}

export function studentChecks(s: StudentLike, ctx: CheckContext): StudentCheck[] {
  const out: StudentCheck[] = []
  const active = statusGroup(s.status) === 'active'
  const rate = ctx.rates.get(s.studentId)
  if (active && rate !== undefined && rate < (ctx.threshold ?? 90)) out.push('low_attendance')
  if (active && ctx.classrooms && (ctx.classrooms.get(s.studentId) ?? 0) === 0) out.push('no_classroom')
  if (ctx.duplicates.has(s.studentId)) out.push('duplicate')
  if (noGuardianPhone(s) === true) out.push('no_phone')
  if (looksLikeTest(s)) out.push('test')
  return out
}

export interface StudentFilter {
  query?: string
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
  const status = skip === 'status' ? 'all' : f.status ?? 'active_pending'
  return students.filter((s) => {
    if (!matchesStatus(s.status, status)) return false
    if (skip !== 'query' && f.query && !matchesQuery(s, f.query)) return false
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

function byName(a: StudentLike, b: StudentLike): number {
  return a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName) || (a.studentNumber ?? '').localeCompare(b.studentNumber ?? '')
}

export interface StudentGroup<S extends StudentLike> {
  key: string
  kind: 'grade' | 'family' | 'none'
  label: string | null
  students: S[]
}

/** Grades in school order (PG, NUR … 12), students by family name inside each. */
export function groupByGrade<S extends StudentLike>(students: readonly S[]): StudentGroup<S>[] {
  const grades = sortGradeCodes(students.map((s) => s.currentGradeLevel))
  return grades.map((g) => ({ key: g, kind: 'grade' as const, label: g, students: students.filter((s) => s.currentGradeLevel === g).sort(byName) }))
}

export interface FamilyRef {
  familyId: string
  name: string
}

/** Linked families by name, then everyone not linked to a family. Never grouped by surname. */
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
    .map(([id, e]) => ({ key: id, kind: 'family' as const, label: e.name, students: e.students.sort(byName) }))
  if (loose.length) groups.push({ key: 'none', kind: 'family', label: null, students: loose.sort(byName) })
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
