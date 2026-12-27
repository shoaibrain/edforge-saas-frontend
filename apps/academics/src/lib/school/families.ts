/**
 * Families tab rules: each linked family with the children who are still at
 * school, the server's family search as the same cards, the household counts,
 * how many students can be reached by phone, what to check, the guardian a
 * sibling suggestion shares, how linking a suggestion would go, and the
 * contacts CSV. Pure, so the tab and tests share one implementation.
 */
import { familyContactId, mayReachContact } from '@edforge/types'
import { csvCell } from '@edforge/ui/csv'
import { sortGradeCodes } from '../../schemas/course.form'
import type { GuardianDirectoryItemDto } from '@aibrains/shared-types'
import type { FamilySearchItem, FamilySearchMatch } from '../../types/wave1'
import { guardianToShow, normalizeName, noGuardianPhone, statusGroup, type FamilyRef, type GuardianContactFields, type GuardianLike, type StudentLike } from './students'

/** `masked`: the reader's role may not see this guardian's phone. `restricted`: the school may not contact them. */
export type FamilyContact = { name: string; phone?: string; masked?: boolean; restricted?: GuardianContactFields }

export interface FamilyEntryLike {
  familyId: string
  name: string
  contact: FamilyContact
  studentIds: readonly string[]
}

export interface FamilyView<S extends StudentLike> {
  familyId: string
  name: string
  contact: FamilyContact
  /** Children still at school, in grade order. */
  children: S[]
  /** A search hit: false for a matched child who is in no family yet. */
  inFamily?: boolean
  /** A search hit: what it matched on. */
  matchedOn?: FamilySearchMatch[]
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

/**
 * A family's primary contact, with a number only when the guardians of its
 * children allow it. The family record says nothing about that itself, so
 * with no children or guardians read, no number is offered.
 */
export function familyContact(
  primary: { name: string; phone?: string },
  payerContactId: string | undefined,
  guardians: readonly GuardianDirectoryItemDto[] | undefined,
  childCount: number,
): FamilyContact {
  const { name, phone } = primary
  if (guardians?.some((g) => g.contactMasked)) return { name, masked: true }
  const reach = guardians?.map((g) => ({ ...g, alternatePhone: undefined }))
  if (childCount > 0 && mayReachContact({ name, phone, contactId: payerContactId }, reach)) return { name, phone }
  return reach?.some((g) => g.contactRestricted) ? { name, restricted: { contactRestricted: true } } : { name }
}

/**
 * The server's family search as cards: a family with every child in it, or a
 * matched child in no family, named for the child. A household without a
 * family is reached through its first guardian, whose phone the reader may
 * not be allowed to see.
 */
export function familySearchViews(items: readonly FamilySearchItem[]): FamilyView<StudentLike>[] {
  return items.map((h) => {
    const children = h.children.map((c) => ({ studentId: c.studentId, firstName: c.firstName, lastName: c.lastName, studentNumber: c.studentNumber, currentGradeLevel: c.gradeLevel ?? '', status: c.status }))
    const g = guardianToShow(h.guardians)
    const lead = children[0]
    return {
      familyId: h.family?.id ?? `student:${lead?.studentId ?? ''}`,
      name: h.family?.name ?? (lead ? `${lead.firstName} ${lead.lastName}` : ''),
      contact: h.family
        ? familyContact(h.family.primaryContact, familyContactId(h.family), h.guardians, children.length)
        : { name: g ? `${g.firstName} ${g.lastName}` : '', ...(g?.contactMasked ? { masked: true } : g?.contactRestricted ? { restricted: g } : { phone: g?.phone }) },
      children,
      inFamily: !!h.family,
      matchedOn: h.matchedOn,
    }
  })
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

/** One row per child: family, primary contact, phone, child, grade. */
export function familiesToCsv(views: readonly FamilyView<StudentLike>[], labels: FamilyCsvLabels): string {
  const rows = [labels.headers.map(csvCell).join(',')]
  for (const f of views) {
    for (const c of f.children) rows.push([f.name, f.contact.name, f.contact.phone ?? '', `${c.firstName} ${c.lastName}`, labels.grade(c.currentGradeLevel)].map(csvCell).join(','))
  }
  return rows.join('\n')
}

export interface HouseholdGuardian {
  key: string
  name: string
  relationship: string
  phone: string | null
  /** The reader may not see this guardian's contact. */
  masked: boolean
  /** The school may not contact this guardian: no number is carried. */
  restricted: boolean
  hasPortalAccess: boolean
  /** The family's primary contact, whom the school bills. */
  billed: boolean
  /** A child whose record holds this guardian. */
  studentId: string
  /** The guardian's own UUID, when the record has one. */
  guardianId?: string
}

/** Each guardian of a family's children once, primary contact first. */
export function householdGuardians(
  children: readonly (StudentLike & { guardians?: readonly (GuardianLike & { contactMasked?: boolean })[] })[],
  primaryContact: { name: string; phone?: string } | null,
  /** The family's paying contact (#1625), when it has one: it marks that guardian, by contact id. */
  payerContactId?: string | null,
): HouseholdGuardian[] {
  const contact = primaryContact ? normalizeName(primaryContact.name) : ''
  const out = new Map<string, HouseholdGuardian>()
  for (const child of children) {
    for (const g of child.guardians ?? []) {
      const name = `${g.firstName} ${g.lastName}`.trim()
      const key = g.guardianId ?? `${normalizeName(name)}|${digits(g.phone)}`
      const seen = out.get(key)
      if (seen) {
        seen.restricted ||= !!g.contactRestricted
        if (!seen.phone && g.phone) seen.phone = g.phone
        if (payerContactId && (g as { contactId?: string }).contactId === payerContactId) seen.billed = true
        seen.hasPortalAccess ||= !!g.hasPortalAccess
        continue
      }
      out.set(key, {
        key,
        name,
        relationship: g.relationship,
        phone: g.phone || null,
        masked: !!g.contactMasked,
        restricted: !!g.contactRestricted,
        hasPortalAccess: !!g.hasPortalAccess,
        billed: payerContactId ? (g as { contactId?: string }).contactId === payerContactId : !!contact && normalizeName(name) === contact,
        studentId: child.studentId,
        guardianId: g.guardianId,
      })
    }
  }
  // Each child's record has its own guardian entry: a no-contact mark on one holds for the same person on all.
  const marked = [...out.values()].filter((g) => g.restricted)
  const same = (a: HouseholdGuardian, b: HouseholdGuardian) =>
    normalizeName(a.name) === normalizeName(b.name) || (digits(a.phone).length >= 7 && digits(a.phone).slice(-8) === digits(b.phone).slice(-8))
  const all = [...out.values()].map((g) => (marked.some((m) => same(g, m)) ? { ...g, restricted: true } : g))
  return all.map((g) => (g.restricted ? { ...g, phone: null } : g)).sort((a, b) => Number(b.billed) - Number(a.billed))
}

/** Open invoices past their due date: how many, and how late the oldest is in days; null when none is late. */
export function lateInvoices(invoices: readonly { dueDate: string }[], today: string): { count: number; days: number } | null {
  const day = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000
  const late = invoices.map((i) => day(today) - day(i.dueDate)).filter((d) => d > 0)
  return late.length ? { count: late.length, days: Math.max(...late) } : null
}

/** The children's grades once each, in school order. */
export function childGrades(children: readonly { currentGradeLevel: string }[]): string[] {
  return sortGradeCodes([...new Set(children.map((c) => c.currentGradeLevel).filter(Boolean))])
}
