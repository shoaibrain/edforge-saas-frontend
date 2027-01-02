/**
 * Search's records at the active school, from the school's one search
 * (edforge #2401): students, parents, staff, classes and invoices, each
 * group only when this person may open that list, and only for staff at the
 * school. The rows go to the index's `find` as `matched`; when nothing
 * matched and it asks again, `loose` reads once more, never twice.
 */
import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { useSchoolSearch, type SearchGroupKey, type SearchRow } from '@edforge/api-client/hooks'
import type { NavItem } from '../../config/sidebar-modules'
import { useSecureNavItems } from '../../hooks/useSecureNavItems'
import { worksAt } from '../../lib/shell-people'
import { useAppStore } from '../../stores/app.store'
import { useAuthStore } from '../../stores/auth.store'
import { useWholeMoney } from '../home/phone/hooks'
import type { Understood } from './entries/understand'
import type { RecordKind, SearchHit } from './entries/types'

/** Each group, the list whose rule decides whether it is searched. */
const GATES: readonly (NavItem & { id: SearchGroupKey })[] = [
  { id: 'students', label: 'Students', permission: { action: 'view', resource: 'students' }, requiresActiveSchool: true },
  { id: 'contacts', label: 'Parents', permission: { action: 'view', resource: 'students' }, requiresActiveSchool: true },
  { id: 'staff', label: 'Staff', permission: { action: 'view', resource: 'staff' }, requiresActiveSchool: true },
  { id: 'sections', label: 'Classes', permission: { action: 'view', resource: 'classes' }, requiresActiveSchool: true },
  { id: 'invoices', label: 'Invoices', permission: { action: 'view', resource: 'billing' }, requiresActiveSchool: true },
] as (NavItem & { id: SearchGroupKey })[]

const KIND: Partial<Record<SearchRow['kind'], RecordKind>> = { student: 'student', contact: 'contact', staff: 'staff', section: 'section', invoice: 'invoice' }

/** Where a row opens. A parent opens on the child's record. */
function hrefOf(row: SearchRow): string | null {
  const o = row.open
  if (o.studentId) return `/academics/students/${o.studentId}`
  if (o.staffId) return `/people/staff/${o.staffId}`
  if (o.sectionId) return `/academics/classrooms/${o.sectionId}`
  if (o.invoiceId) return `/finance/invoices/${o.invoiceId}`
  return null
}

interface Words {
  money: (amount: number) => string
  late: (days: number) => string
  status: (status: string) => string
}

/** The statuses the server writes after a student's class, as stored ("8 B · pending"). */
const STUDENT_STATUS = new Set(['inactive', 'pending', 'graduated', 'transferred', 'withdrawn', 'suspended'])

const studentWords = (subtitle: string | undefined, w: Words) =>
  subtitle?.split(' · ').map((part) => (STUDENT_STATUS.has(part) ? w.status(part) : part)).join(' · ')

/** An invoice reads as its student and period, then what is owed, how late, and its number; without facts, as the server wrote it. */
function invoiceWords(row: SearchRow, w: Words): Pick<SearchHit, 'title' | 'detail' | 'tone'> | null {
  const f = row.invoice
  if (!f?.studentName) return null
  const late = f.daysLate ?? 0
  return {
    title: f.billingPeriod ? `${f.studentName}, ${f.billingPeriod}` : f.studentName,
    detail: [w.money(f.amountDue), ...(late > 0 ? [w.late(late)] : []), row.title].join(' · '),
    ...(f.isOverdue ? { tone: 'warning' as const } : {}),
  }
}

const plain = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ')

/** The student's own name or number holds the typed words, as the server compares them. */
function matchesItself(row: SearchRow, term: string): boolean {
  const parts = row.title.split(/\s+/)
  return [row.title, `${parts[0]} ${parts[parts.length - 1]}`, row.student?.studentNumber ?? ''].some((text) => plain(text).includes(term))
}

const firstAndLast = (title: string) => {
  const parts = title.split(/\s+/)
  return `${parts[0]} ${parts[parts.length - 1]}`
}

/** A parent's row names their children: "Guardian of A B, C D and 2 more". */
const childrenOf = (contact: SearchRow) => (contact.subtitle ?? '').replace(/^Guardian of /, '').replace(/ and \d+ more$/, '').split(', ')

/**
 * The parent a student row was found through, when the student's own name and
 * number don't hold the words. Read only from the parents this person's search
 * returned, and only one whose own name holds the words. The row's id decides;
 * a name does only when every student of that name is this one row.
 */
function foundThrough(row: SearchRow, contacts: readonly SearchRow[], students: readonly SearchRow[], allStudents: boolean, term: string): string | null {
  if (row.kind !== 'student' || matchesItself(row, term)) return null
  const words = term.split(' ')
  const held = contacts.filter((c) => words.every((word) => plain(c.title).includes(word)))
  const byId = held.find((c) => c.open.studentId === row.open.studentId)
  if (byId) return byId.title
  const name = firstAndLast(row.title)
  if (!allStudents || students.filter((s) => firstAndLast(s.title) === name).length !== 1) return null
  return held.find((c) => childrenOf(c).includes(name))?.title ?? null
}

function hitOf(row: SearchRow, w: Words): SearchHit | null {
  const kind = KIND[row.kind]
  const href = hrefOf(row)
  if (!kind || !href) return null
  const personal = kind === 'student' || kind === 'contact' || kind === 'staff'
  return { key: `${kind}:${row.id}`, kind, title: row.title, detail: kind === 'student' ? studentWords(row.subtitle, w) : row.subtitle, ...(kind === 'invoice' ? invoiceWords(row, w) : null), href, ...(personal ? { person: {} } : {}) }
}

export interface SchoolRecords {
  /** The kinds this person's search reads, in the order they show. */
  searched: SearchGroupKey[]
  matched: SearchHit[]
  /** What the one looser read found (find's `askAgain`), limit 20. */
  loose: SearchHit[]
  /** The kinds with more rows than shown, for "Show all". */
  more: Set<RecordKind>
  /** Some group is still reading. */
  loading: boolean
  /** Some group couldn't be read; the rest still show. */
  failed: boolean
  /** Some group's search is switched off, or the server doesn't have it: never say nothing was found. */
  off: boolean
  retry: () => void
}

const KIND_OF_GROUP: Record<SearchGroupKey, RecordKind | null> = { students: 'student', contacts: 'contact', staff: 'staff', sections: 'section', invoices: 'invoice', receipts: null }

/**
 * `about` narrows the read: a payment reads students only, an invoice number invoices only, a class classes and students.
 * `again` is find's `askAgain`: asked once, with a wider limit, and never past that.
 */
export function useSchoolRecords(about: Understood, enabled: boolean, again: string | null = null): SchoolRecords {
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const staffHere = worksAt(useAuthStore((s) => s.user), schoolId)
  const gated = useSecureNavItems(GATES as NavItem[])
  const searched = useMemo(() => {
    if (!staffHere || !enabled) return []
    const allowed = gated.map((g) => g.id as SearchGroupKey)
    const wants = about.kind === 'pay' ? ['students'] : about.kind === 'invoice' ? ['invoices'] : about.kind === 'class' ? ['sections', 'students'] : allowed
    return allowed.filter((g) => wants.includes(g))
  }, [gated, staffHere, enabled, about.kind])
  const search = useSchoolSearch(schoolId, about.term, { groups: searched, limit: 4 })
  const wider = useSchoolSearch(schoolId, again ?? '', { groups: again ? searched : [], limit: 20 })
  const { t } = useTranslation('nav')
  const { t: academics } = useTranslation('academics')
  const money = useWholeMoney()

  return useMemo(() => {
    const rows = (s: typeof search, asked: string) => {
      const found = searched.flatMap((g) => {
        const group = s.groups[g]
        return group?.state === 'ready' ? group.rows : []
      })
      const contacts = found.filter((r) => r.kind === 'contact')
      const students = found.filter((r) => r.kind === 'student')
      const group = s.groups.students
      const allStudents = group?.state === 'ready' && !group.hasMore
      return found.flatMap((r) => {
        const hit = hitOf(r, { money, late: (count) => t('search.daysLate', { count }), status: (status) => academics(`status.${status}`) })
        if (!hit) return []
        const parent = foundThrough(r, contacts, students, allStudents, plain(asked))
        return parent ? { ...hit, detail: [hit.detail, t('search.viaParent', { name: parent })].filter(Boolean).join(' · ') } : hit
      })
    }
    const groups = searched.map((g) => search.groups[g]).filter((g) => g !== undefined)
    const more = new Set(searched.flatMap((g) => {
      const group = search.groups[g]
      const kind = KIND_OF_GROUP[g]
      return group?.state === 'ready' && group.hasMore && kind ? [kind] : []
    }))
    return {
      searched,
      matched: rows(search, about.term),
      loose: again ? rows(wider, again) : [],
      more,
      loading: search.asked && groups.some((g) => g.state === 'loading'),
      failed: search.asked && groups.some((g) => g.state === 'unavailable'),
      off: search.asked && groups.some((g) => g.state === 'off'),
      retry: search.refetch,
    }
  }, [searched, search, wider, again, about.term, money, t, academics])
}
