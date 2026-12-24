/**
 * Search's records at the active school, from the school's one search
 * (edforge #2401): students, parents, staff, classes and invoices, each
 * group only when this person may open that list, and only for staff at the
 * school. The rows go to the index's `find` as `matched`; when nothing
 * matched and it asks again, `loose` reads once more, never twice.
 */
import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { schoolToday } from '@edforge/date-utils'
import { useSchoolSearch, type SearchGroupKey, type SearchRow } from '@edforge/api-client/hooks'
import type { NavItem } from '../../config/sidebar-modules'
import { useSecureNavItems } from '../../hooks/useSecureNavItems'
import { worksAt } from '../../lib/shell-people'
import { useSettings } from '../../lib/shell-context'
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
  today: string
}

const daysFrom = (day: string, today: string) => Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day.slice(0, 10)}T00:00:00Z`)) / 86_400_000)

/** An invoice reads as its student and period, then what is owed, how late, and its number; without facts, as the server wrote it. */
function invoiceWords(row: SearchRow, w: Words): Pick<SearchHit, 'title' | 'detail' | 'tone'> | null {
  const f = row.invoice
  if (!f?.studentName) return null
  const late = f.isOverdue ? daysFrom(f.dueDate, w.today) : 0
  return {
    title: f.billingPeriod ? `${f.studentName}, ${f.billingPeriod}` : f.studentName,
    detail: [w.money(f.amountDue), ...(late > 0 ? [w.late(late)] : []), row.title].join(' · '),
    ...(f.isOverdue ? { tone: 'warning' as const } : {}),
  }
}

function hitOf(row: SearchRow, w: Words): SearchHit | null {
  const kind = KIND[row.kind]
  const href = hrefOf(row)
  if (!kind || !href) return null
  const personal = kind === 'student' || kind === 'contact' || kind === 'staff'
  return { key: `${kind}:${row.id}`, kind, title: row.title, detail: row.subtitle, ...(kind === 'invoice' ? invoiceWords(row, w) : null), href, ...(personal ? { person: {} } : {}) }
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
  const money = useWholeMoney()
  const today = schoolToday(useSettings().timezone)

  return useMemo(() => {
    const rows = (s: typeof search) => searched.flatMap((g) => {
      const group = s.groups[g]
      return group?.state === 'ready' ? group.rows : []
    }).flatMap((r) => hitOf(r, { money, today, late: (count) => t('search.daysLate', { count }) }) ?? [])
    const groups = searched.map((g) => search.groups[g]).filter((g) => g !== undefined)
    const more = new Set(searched.flatMap((g) => {
      const group = search.groups[g]
      const kind = KIND_OF_GROUP[g]
      return group?.state === 'ready' && group.hasMore && kind ? [kind] : []
    }))
    return {
      searched,
      matched: rows(search),
      loose: again ? rows(wider) : [],
      more,
      loading: search.asked && groups.some((g) => g.state === 'loading'),
      failed: search.asked && groups.some((g) => g.state === 'unavailable'),
      retry: search.refetch,
    }
  }, [searched, search, wider, again, money, today, t])
}
