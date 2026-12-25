/**
 * Student reports rules: the newest version of each official return, what the
 * census would count that it should not (test records enrolled this year),
 * this year's submissions, and the everyday lists the office prints (class
 * lists, guardian contacts with the directory's phones, joined and left
 * between two dates). Pure, so the page and tests share one implementation.
 */
import { csvCell } from '@edforge/ui/csv'
import type { GuardianDirectoryItemDto } from '@aibrains/shared-types'
import { sortGradeCodes } from '../../schemas/course.form'
import type { StudentMovement } from '../../types/wave1'
import { exitReason, isNoShow, joinedAs, type ExitReason, type Joined } from './enrollments'
import { looksLikeTest, statusGroup, type StudentLike } from './students'

export type ReturnStatus = 'generating' | 'generated' | 'submitted' | 'verified' | 'failed'

export interface SnapshotLike {
  snapshotId: string
  templateId: string
  academicYearBs: string
  status: ReturnStatus
  rowCount?: number
  generatedAt?: string
  createdAt: string
  dryRun?: boolean
}

function newestFirst<S extends SnapshotLike>(a: S, b: S): number {
  return b.createdAt.localeCompare(a.createdAt)
}

/** The newest real (not test-run) version of a return for a year, whatever its state. */
export function latestReturn<S extends SnapshotLike>(snapshots: readonly S[], templateId: string, yearBs: string): S | null {
  return snapshots.filter((s) => !s.dryRun && s.templateId === templateId && s.academicYearBs === yearBs).sort(newestFirst)[0] ?? null
}

/** The year's real versions, newest first, each marked when a newer version of the same return exists. */
export function submissions<S extends SnapshotLike>(snapshots: readonly S[], yearBs: string): (S & { superseded: boolean })[] {
  const seen = new Set<string>()
  return snapshots
    .filter((s) => !s.dryRun && s.academicYearBs === yearBs && s.status !== 'failed')
    .sort(newestFirst)
    .map((s) => {
      const superseded = seen.has(s.templateId)
      seen.add(s.templateId)
      return { ...s, superseded }
    })
}

/** Pending admissions are never in the census (no enrollment); test records that are enrolled are. */
export function censusCheck(students: readonly StudentLike[]): { pending: number; tests: StudentLike[] } {
  return {
    pending: students.filter((s) => statusGroup(s.status) === 'pending').length,
    tests: students.filter((s) => looksLikeTest(s) && (statusGroup(s.status) === 'active' || statusGroup(s.status) === 'suspended')),
  }
}

/** A 4-digit year from an academic year's name ("2083", "2083-2084"). */
export function yearDigits(name: string): string | null {
  return /\d{4}/.exec(name)?.[0] ?? null
}

function csv(rows: readonly (readonly string[])[]): string {
  return rows.map((r) => r.map(csvCell).join(',')).join('\n')
}

function current<S extends StudentLike>(students: readonly S[]): S[] {
  return students.filter((s) => statusGroup(s.status) === 'active' || statusGroup(s.status) === 'suspended')
}

function byGradeThenName<S extends StudentLike>(students: readonly S[]): S[] {
  const order = sortGradeCodes(students.map((s) => s.currentGradeLevel))
  return [...students].sort((a, b) => order.indexOf(a.currentGradeLevel) - order.indexOf(b.currentGradeLevel) || a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName))
}

export interface ClassListLabels {
  headers: readonly [string, string, string, string, string]
  grade: (code: string) => string
  gender: (g: string | undefined) => string
  none: string
}

/** One row per current student, grouped by grade, or by classroom (a student in two classrooms appears in both). */
export function classListCsv(students: readonly StudentLike[], by: 'grade' | 'classroom', classroomsOf: ReadonlyMap<string, readonly { title: string }[]>, labels: ClassListLabels): string {
  const rows: string[][] = [[...labels.headers]]
  const list = byGradeThenName(current(students))
  if (by === 'grade') {
    for (const s of list) rows.push([labels.grade(s.currentGradeLevel), `${s.firstName} ${s.lastName}`, s.studentNumber ?? '', labels.gender(s.gender), labels.grade(s.currentGradeLevel)])
  } else {
    const groups = new Map<string, StudentLike[]>()
    for (const s of list) {
      const titles = (classroomsOf.get(s.studentId) ?? []).map((c) => c.title)
      for (const title of titles.length ? titles : [labels.none]) groups.set(title, [...(groups.get(title) ?? []), s])
    }
    const keys = [...groups.keys()].sort((a, b) => (a === labels.none ? 1 : b === labels.none ? -1 : a.localeCompare(b)))
    for (const k of keys) for (const s of groups.get(k) ?? []) rows.push([k, `${s.firstName} ${s.lastName}`, s.studentNumber ?? '', labels.gender(s.gender), labels.grade(s.currentGradeLevel)])
  }
  return csv(rows)
}

export interface ContactLabels {
  headers: readonly [string, string, string, string, string, string, string]
  grade: (code: string) => string
  relationship: (r: string) => string
  primary: string
  restricted: string
}

const phoneKey = (studentId: string, guardianId: string) => `${studentId}|${guardianId}`

/**
 * Each guardian row's phone from the guardian directory, by student and guardian
 * row; masked contacts are left out, and a restricted contact is held as null.
 */
export function directoryPhones(items: readonly GuardianDirectoryItemDto[]): Map<string, string | null> {
  const out = new Map<string, string | null>()
  for (const g of items) {
    const phone = g.contactRestricted ? null : g.contactMasked ? undefined : g.phone || undefined
    if (phone === undefined) continue
    for (const s of g.students) if (s.guardianId) out.set(phoneKey(s.studentId, s.guardianId), phone)
  }
  return out
}

/**
 * One row per guardian of each current student, by grade. A phone comes only
 * from that guardian's own record (or the directory's entry for that same
 * guardian row): never from another contact matched by name, which could put
 * a restricted or masked guardian's number on the list. A restricted guardian
 * is flagged and listed without a number.
 */
export function guardianContactsCsv(students: readonly StudentLike[], labels: ContactLabels, phones: ReadonlyMap<string, string | null> = new Map()): { csv: string; withoutPhone: number } {
  const rows: string[][] = [[...labels.headers]]
  let withoutPhone = 0
  for (const s of byGradeThenName(current(students))) {
    const guardians = s.guardians ?? []
    if (guardians.length === 0) rows.push([labels.grade(s.currentGradeLevel), `${s.firstName} ${s.lastName}`, '', '', '', '', ''])
    for (const g of guardians) {
      const listed = g.guardianId ? phones.get(phoneKey(s.studentId, g.guardianId)) : undefined
      const restricted = !!g.contactRestricted || listed === null
      const phone = restricted || (s as { marksUnchecked?: boolean }).marksUnchecked ? '' : (g.phone ?? listed ?? '')
      if (!phone && !restricted) withoutPhone++
      rows.push([
        labels.grade(s.currentGradeLevel),
        `${s.firstName} ${s.lastName}`,
        `${g.firstName} ${g.lastName}`,
        labels.relationship(g.relationship),
        phone,
        g.isPrimary ? labels.primary : '',
        restricted ? labels.restricted : '',
      ])
    }
  }
  return { csv: csv(rows), withoutPhone }
}

export type MovementHow = { kind: 'joined'; how: Joined } | { kind: 'left'; how: ExitReason | 'noshow' }

/** How a student joined, or why they left (a no-show, an exit reason, else other), from the server's movement. */
export function movementHow(m: StudentMovement): MovementHow {
  if (m.kind === 'entry') return { kind: 'joined', how: joinedAs({ ...m, status: 'enrolled' }) }
  const exit = { ...m, status: m.exitStatus ?? 'withdrawn' }
  return { kind: 'left', how: isNoShow(exit) ? 'noshow' : exitReason(exit) ?? 'other' }
}

export function movementsCsv(rows: readonly StudentMovement[], labels: { headers: readonly [string, string, string, string, string]; kind: (k: MovementHow['kind']) => string; grade: (g: string) => string; how: (m: MovementHow) => string; date: (d: string) => string }): string {
  return csv([
    [...labels.headers],
    ...rows.map((m) => {
      const how = movementHow(m)
      return [labels.date(m.date), m.studentName ?? '', labels.grade(m.gradeLevel), labels.kind(how.kind), labels.how(how)]
    }),
  ])
}

/** Whole days from one date to another (both YYYY-MM-DD); negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}
