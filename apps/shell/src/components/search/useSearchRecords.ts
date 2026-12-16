/**
 * Global search's records: students, staff and invoices at the active school,
 * each read only when the person may see that list (the sidebar's own ABAC
 * rule, through gate items) and only once the query has two characters.
 * Each source fails on its own: a refused or broken read hides its group and
 * leaves the others.
 */
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FileText, GraduationCap, UserRound } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { personPicture } from '@edforge/ui/avatar'
import { formatGradeLabel } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { apiGet } from '../../lib/api'
import { useAppStore } from '../../stores/app.store'
import { useSecureNavItems } from '../../hooks/useSecureNavItems'
import { useSettings } from '../../lib/shell-context'
import type { NavItem } from '../../config/sidebar-modules'
import type { SearchHit } from '../../lib/global-search'

/** Two characters: the invoice search's own minimum, and enough to keep one letter from listing a school. */
export const MIN_RECORD_QUERY = 2
const LIMIT = 5

const GATES: NavItem[] = [
  { id: 'student', label: 'Students', icon: GraduationCap, permission: { action: 'view', resource: 'students' }, requiresActiveSchool: true },
  { id: 'staff', label: 'Staff', icon: UserRound, permission: { action: 'view', resource: 'staff' }, requiresActiveSchool: true },
  { id: 'invoice', label: 'Invoices', icon: FileText, permission: { action: 'view', resource: 'billing' }, requiresActiveSchool: true },
]

interface StudentRow {
  studentId: string
  fullName?: string
  firstName?: string
  lastName?: string
  studentNumber?: string
  currentGradeLevel?: string
  photoUrl?: string | null
}
interface StaffRow {
  staffId: string
  firstName?: string
  lastName?: string
  email?: string
  positionTitle?: string
  photoUrl?: string | null
}
interface InvoiceRow {
  id: string
  invoiceNumber?: string
  studentName?: string
  amountDue?: number
  grandTotal?: number
}
type Page<T> = { items?: T[]; data?: T[] } | T[]

function rows<T>(page: Page<T> | undefined): T[] {
  if (!page) return []
  if (Array.isArray(page)) return page
  return page.items ?? page.data ?? []
}

function name(p: { fullName?: string; firstName?: string; lastName?: string }): string {
  return p.fullName || [p.firstName, p.lastName].filter(Boolean).join(' ')
}

export interface SearchRecords {
  students: SearchHit[]
  staff: SearchHit[]
  invoices: SearchHit[]
  /** Some allowed source is still reading the current query. */
  loading: boolean
}

export function useSearchRecords(query: string): SearchRecords {
  const { t } = useTranslation('nav')
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const allowed = new Set(useSecureNavItems(GATES).map((g) => g.id))
  const { format } = useCurrency(useSettings())
  const term = query.trim()
  const ready = !!schoolId && term.length >= MIN_RECORD_QUERY
  const opts = { staleTime: 30_000, retry: false } as const

  const students = useQuery({
    queryKey: ['global-search', 'students', schoolId, term],
    queryFn: ({ signal }) => apiGet<Page<StudentRow>>('/academics/students', { schoolId, search: term, limit: LIMIT }, { signal }),
    enabled: ready && allowed.has('student'),
    ...opts,
  })
  const staff = useQuery({
    queryKey: ['global-search', 'staff', schoolId, term],
    queryFn: ({ signal }) => apiGet<Page<StaffRow>>('/staff', { schoolId, search: term, limit: LIMIT }, { signal }),
    enabled: ready && allowed.has('staff'),
    ...opts,
  })
  const invoices = useQuery({
    queryKey: ['global-search', 'invoices', schoolId, term],
    queryFn: ({ signal }) => apiGet<Page<InvoiceRow>>(`/finance/schools/${schoolId}/invoices`, { search: term, limit: LIMIT }, { signal }),
    enabled: ready && allowed.has('invoice'),
    ...opts,
  })

  return useMemo(
    () => ({
      students: rows(students.data).slice(0, LIMIT).map((s) => ({
        key: `student:${s.studentId}`,
        kind: 'student' as const,
        title: name(s),
        detail: [s.currentGradeLevel ? formatGradeLabel(s.currentGradeLevel) : '', s.studentNumber ? t('search.number', { number: s.studentNumber }) : ''].filter(Boolean).join(' · ') || undefined,
        href: `/academics/students/${s.studentId}`,
        icon: GraduationCap,
        person: { picture: personPicture('student', s.studentId, s.photoUrl) },
      })),
      staff: rows(staff.data).slice(0, LIMIT).map((s) => ({
        key: `staff:${s.staffId}`,
        kind: 'staff' as const,
        title: name(s),
        detail: s.positionTitle || s.email || undefined,
        href: `/people/staff/${s.staffId}`,
        icon: UserRound,
        person: { picture: personPicture('staff', s.staffId, s.photoUrl) },
      })),
      invoices: rows(invoices.data).slice(0, LIMIT).map((i) => ({
        key: `invoice:${i.id}`,
        kind: 'invoice' as const,
        title: i.invoiceNumber || t('search.invoice'),
        detail: [i.studentName, typeof i.amountDue === 'number' && i.amountDue > 0 ? t('search.due', { amount: format(i.amountDue) }) : ''].filter(Boolean).join(' · ') || undefined,
        href: `/finance/invoices/${i.id}`,
        icon: FileText,
      })),
      loading: ready && [students, staff, invoices].some((q) => q.isFetching),
    }),
    [students, staff, invoices, ready, t, format],
  )
}
