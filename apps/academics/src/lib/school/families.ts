/**
 * Families tab rules: each linked family with the children who are still at
 * school, the household counts, how many students can be reached by phone,
 * what to check, the guardian a sibling suggestion shares, how linking a
 * suggestion would go, and the contacts CSV. Pure, so the tab and tests share
 * one implementation.
 */
import { sortGradeCodes } from '../../schemas/course.form'
import { normalizeName, noGuardianPhone, statusGroup, type FamilyRef, type GuardianLike, type StudentLike } from './students'

export interface FamilyEntryLike {
  familyId: string
  name: string
  contact: { name: string; phone?: string }
  studentIds: readonly string[]
}

export interface FamilyView<S extends StudentLike> {
  familyId: string
  name: string
  contact: { name: string; phone?: string }
  /** Children still at school, in grade order. */
  children: S[]
}

export type FamilySize = 'all' | 'multi' | 'single'

function digits(v: string | null | undefined): string {
  return (v ?? '').replace(/\D/g, '')
}

export function familyViews<S extends StudentLike>(entries: readonly FamilyEntryLike[], students: readonly S[]): FamilyView<S>[] {
  const byId = new Map(students.map((s) => [s.studentId, s]))
  const order = sortGradeCodes(students.map((s) => s.currentGradeLevel))
  return entries
    .map((f) => ({
      familyId: f.familyId,
      name: f.name,
      contact: f.contact,
      children: f.studentIds
        .map((id) => byId.get(id))
        .filter((s): s is S => !!s && statusGroup(s.status) !== 'left')
        .sort((a, b) => order.indexOf(a.currentGradeLevel) - order.indexOf(b.currentGradeLevel) || a.firstName.localeCompare(b.firstName)),
    }))
    .filter((f) => f.children.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function matchesSize(f: FamilyView<StudentLike>, size: FamilySize): boolean {
  if (size === 'multi') return f.children.length > 1
  if (size === 'single') return f.children.length === 1
  return true
}

/** By family name, primary contact name or phone, a child's name or student ID. */
export function matchesFamily(f: FamilyView<StudentLike>, query: string): boolean {
  const q = normalizeName(query)
  if (!q) return true
  const d = digits(query)
  if (d.length >= 4 && digits(f.contact.phone).includes(d)) return true
  if (normalizeName(f.name).includes(q) || normalizeName(f.contact.name).includes(q)) return true
  return f.children.some((c) => normalizeName(`${c.firstName} ${c.lastName}`).includes(q) || (c.studentNumber ?? '').toLowerCase().includes(query.trim().toLowerCase()))
}

export interface FamilyStats {
  households: number
  inFamilies: number
  multi: number
  /** Share of current students with a guardian phone; null while the list leaves phones out. */
  reachable: number | null
  noPhone: number | null
  noGuardian: number
}

export function familyStats<S extends StudentLike>(views: readonly FamilyView<S>[], students: readonly S[]): FamilyStats {
  const current = students.filter((s) => statusGroup(s.status) !== 'left')
  const contactPhone = new Map<string, boolean>()
  for (const f of views) for (const c of f.children) contactPhone.set(c.studentId, digits(f.contact.phone).length >= 7)
  let reached = 0
  let noPhone = 0
  let unknown = 0
  for (const s of current) {
    const own = noGuardianPhone(s)
    if (own === false || contactPhone.get(s.studentId)) reached++
    else if (own === true) noPhone++
    else unknown++
  }
  return {
    households: views.length,
    inFamilies: views.reduce((n, f) => n + f.children.length, 0),
    multi: views.filter((f) => f.children.length > 1).length,
    reachable: unknown > 0 || current.length === 0 ? null : Math.round((reached / current.length) * 100),
    noPhone: unknown > 0 ? null : noPhone,
    noGuardian: current.filter((s) => (s.guardians ?? []).length === 0).length,
  }
}

/** The guardian every student in a suggestion shares: same phone, else same name and relationship. */
export function sharedGuardian(students: readonly StudentLike[]): GuardianLike | null {
  const [first, ...rest] = students
  if (!first) return null
  for (const g of first.guardians ?? []) {
    const d = digits(g.phone)
    const key = normalizeName(`${g.firstName} ${g.lastName}`)
    const same = (o: GuardianLike) => (d.length >= 7 ? digits(o.phone) === d : normalizeName(`${o.firstName} ${o.lastName}`) === key && o.relationship === g.relationship)
    if (rest.every((s) => (s.guardians ?? []).some(same))) return g
  }
  return null
}

export type LinkPlan =
  | { kind: 'create'; studentIds: string[] }
  | { kind: 'add'; familyId: string; familyName: string; studentIds: string[] }
  | { kind: 'conflict'; families: string[] }

/**
 * How linking a suggestion goes: a student can be in one family only, so the
 * others join the family one of them is already in; two different families
 * cannot be joined here.
 */
export function linkPlan(studentIds: readonly string[], familyOf: ReadonlyMap<string, FamilyRef>): LinkPlan {
  const fams = new Map<string, string>()
  for (const id of studentIds) {
    const f = familyOf.get(id)
    if (f) fams.set(f.familyId, f.name)
  }
  if (fams.size > 1) return { kind: 'conflict', families: [...fams.values()] }
  const [only] = [...fams.entries()]
  if (!only) return { kind: 'create', studentIds: [...studentIds] }
  return { kind: 'add', familyId: only[0], familyName: only[1], studentIds: studentIds.filter((id) => !familyOf.has(id)) }
}

export interface FamilyCsvLabels {
  headers: readonly [string, string, string, string, string]
  grade: (code: string) => string
}

function cell(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

/** One row per child: family, primary contact, phone, child, grade. */
export function familiesToCsv(views: readonly FamilyView<StudentLike>[], labels: FamilyCsvLabels): string {
  const rows = [labels.headers.map(cell).join(',')]
  for (const f of views) {
    for (const c of f.children) rows.push([f.name, f.contact.name, f.contact.phone ?? '', `${c.firstName} ${c.lastName}`, labels.grade(c.currentGradeLevel)].map(cell).join(','))
  }
  return rows.join('\n')
}
