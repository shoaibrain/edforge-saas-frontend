/**
 * Student reports rules: the newest version of each official return, what the
 * census would count that it should not (test records enrolled this year),
 * this year's submissions, and the everyday lists the office prints (class
 * lists, guardian contacts, joined and left between two dates). Pure, so the
 * page and tests share one implementation.
 */
import { sortGradeCodes } from '../../schemas/course.form'
import { exitReason, joinedAs, stageOf, type EnrollmentLike } from './enrollments'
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

function cell(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

function csv(rows: readonly (readonly string[])[]): string {
  return rows.map((r) => r.map(cell).join(',')).join('\n')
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
  headers: readonly [string, string, string, string, string, string]
  grade: (code: string) => string
  relationship: (r: string) => string
  primary: string
}

/**
 * One row per guardian of each current student, by grade. The list leaves
 * phones out (shoaibrain/edforge#1257), so a phone comes from the guardian
 * when present, else from the family's primary contact for that guardian.
 */
export function guardianContactsCsv(
  students: readonly StudentLike[],
  familyContact: ReadonlyMap<string, { name: string; phone?: string }>,
  labels: ContactLabels,
): { csv: string; withoutPhone: number } {
  const rows: string[][] = [[...labels.headers]]
  let withoutPhone = 0
  for (const s of byGradeThenName(current(students))) {
    const fam = familyContact.get(s.studentId)
    const guardians = s.guardians ?? []
    if (guardians.length === 0) rows.push([labels.grade(s.currentGradeLevel), `${s.firstName} ${s.lastName}`, '', '', '', ''])
    for (const g of guardians) {
      const name = `${g.firstName} ${g.lastName}`
      const phone = g.phone || (fam && fam.name.trim().toLowerCase() === name.trim().toLowerCase() ? fam.phone ?? '' : '')
      if (!phone) withoutPhone++
      rows.push([labels.grade(s.currentGradeLevel), `${s.firstName} ${s.lastName}`, name, labels.relationship(g.relationship), phone, g.isPrimary ? labels.primary : ''])
    }
  }
  return { csv: csv(rows), withoutPhone }
}

export interface Movement {
  date: string
  kind: 'joined' | 'left'
  studentId: string
  name: string
  grade: string
  how: string
}

/** Joins (entry date) and leavings (exit date) between two dates, inclusive, oldest first. */
export function movementsBetween(enrollments: readonly EnrollmentLike[], from: string, to: string): Movement[] {
  const out: Movement[] = []
  const inRange = (d: string | undefined) => !!d && d.slice(0, 10) >= from && d.slice(0, 10) <= to
  for (const e of enrollments) {
    const entry = e.entryDate ?? e.enrollmentDate
    if (inRange(entry)) out.push({ date: (entry as string).slice(0, 10), kind: 'joined', studentId: e.studentId, name: e.studentName ?? '', grade: e.gradeLevel, how: joinedAs(e) })
    const st = stageOf(e)
    const exit = e.exitWithdrawDate ?? e.withdrawalDate
    if ((st === 'left' || st === 'noshow') && inRange(exit)) out.push({ date: (exit as string).slice(0, 10), kind: 'left', studentId: e.studentId, name: e.studentName ?? '', grade: e.gradeLevel, how: st === 'noshow' ? 'noshow' : exitReason(e) ?? 'other' })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name))
}

export function movementsCsv(rows: readonly Movement[], labels: { headers: readonly [string, string, string, string, string]; kind: (k: Movement['kind']) => string; grade: (g: string) => string; how: (m: Movement) => string; date: (d: string) => string }): string {
  return csv([[...labels.headers], ...rows.map((m) => [labels.date(m.date), m.name, labels.grade(m.grade), labels.kind(m.kind), labels.how(m)])])
}
