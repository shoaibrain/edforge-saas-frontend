/**
 * Search's records: students, staff and invoices at the active school, from the
 * lists' existing endpoints only, each read only when the person may see that
 * list (the sidebar's own ABAC rule, through gate items) and only once the
 * query has two characters. Each source answers on its own: a slow one never
 * blocks the rest, and a refused or broken read hides its group and says so
 * once, leaving the others.
 *
 * Only staff read records (`worksAt`: an organization admin, or a role at the
 * school that is not student or parent). A parent's or a student's search never
 * asks for students, staff or invoices, whatever the permission matrix lets
 * their role view: those reads are for their own family, through the portal.
 *
 * Parents (Contact) have no search endpoint yet (there is no guardian search
 * today); their group stays out until `GET /search?q=&scope=` brings them.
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
import { useAuthStore } from '../../stores/auth.store'
import { worksAt } from '../../lib/shell-people'
import { useSecureNavItems } from '../../hooks/useSecureNavItems'
import { useSettings } from '../../lib/shell-context'
import type { NavItem } from '../../config/sidebar-modules'
import type { RecordSource, SearchHit, Understood } from '../../lib/global-search'

/** Two characters: the invoice search's own minimum, and enough to keep one letter from listing a school. */
export const MIN_RECORD_QUERY = 2
/** At most three a group; a fourth says there are more ("Show all"). */
export const GROUP_MAX = 3
const LIMIT = GROUP_MAX + 1

const GATES: NavItem[] = [
  { id: 'student', label: 'Students', icon: GraduationCap, permission: { action: 'view', resource: 'students' }, requiresActiveSchool: true },
  { id: 'staff', label: 'Staff', icon: UserRound, permission: { action: 'view', resource: 'staff' }, requiresActiveSchool: true },
  { id: 'invoice', label: 'Invoices', icon: FileText, permission: { action: 'view', resource: 'billing' }, requiresActiveSchool: true },
  { id: 'pay', label: 'Take a payment', icon: FileText, permission: { action: 'manage', resource: 'billing' }, requiresActiveSchool: true },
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
  status?: string
}
type Page<T> = { items?: T[]; data?: T[]; total?: number } | T[]

function rows<T>(page: Page<T> | undefined): T[] {
  if (!page) return []
  if (Array.isArray(page)) return page
  return page.items ?? page.data ?? []
}
function totalOf<T>(page: Page<T> | undefined): number | undefined {
  return page && !Array.isArray(page) && typeof page.total === 'number' ? page.total : undefined
}

function name(p: { fullName?: string; firstName?: string; lastName?: string }): string {
  return p.fullName || [p.firstName, p.lastName].filter(Boolean).join(' ')
}

export interface RecordGroup {
  source: RecordSource
  hits: SearchHit[]
  /** More than three were found: the group ends with "Show all". `total` when the list says how many. */
  more: boolean
  total?: number
}

export interface SearchRecords {
  groups: RecordGroup[]
  /** The sources the person may search, in the order their groups show ("Searching students and staff…"). */
  sources: RecordSource[]
  /** Some allowed source is still reading the current query. */
  loading: boolean
  /** Some allowed source failed; its group is left out. */
  failed: boolean
  retry: () => void
}

/**
 * `understood` narrows the read: a payment ("pay aarav") reads students only, each opening on the payment form;
 * an invoice number reads invoices only.
 */
export function useSearchRecords(understood: Understood, enabled: boolean): SearchRecords {
  const { t, i18n } = useTranslation('nav')
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const staffHere = worksAt(useAuthStore((s) => s.user), schoolId)
  const gated = useSecureNavItems(GATES)
  const allowed = new Set(staffHere ? gated.map((g) => g.id) : [])
  const { formatWhole } = useCurrency(useSettings(), { platformLanguage: i18n.language })
  const term = understood.term
  const ready = enabled && staffHere && !!schoolId && term.length >= MIN_RECORD_QUERY
  const wants = (s: RecordSource) => allowed.has(s) && (understood.kind === 'plain' || (understood.kind === 'pay' ? s === 'student' : s === 'invoice'))
  const canPay = allowed.has('pay')
  const opts = { staleTime: 30_000, retry: false } as const

  const students = useQuery({
    queryKey: ['global-search', 'students', schoolId, term],
    queryFn: ({ signal }) => apiGet<Page<StudentRow>>('/academics/students', { schoolId, search: term, limit: LIMIT }, { signal }),
    enabled: ready && wants('student'),
    ...opts,
  })
  const staff = useQuery({
    queryKey: ['global-search', 'staff', schoolId, term],
    queryFn: ({ signal }) => apiGet<Page<StaffRow>>('/staff', { schoolId, search: term, limit: LIMIT }, { signal }),
    enabled: ready && wants('staff'),
    ...opts,
  })
  const invoices = useQuery({
    queryKey: ['global-search', 'invoices', schoolId, term],
    queryFn: ({ signal }) => apiGet<Page<InvoiceRow>>(`/finance/schools/${schoolId}/invoices`, { search: term, limit: LIMIT }, { signal }),
    enabled: ready && wants('invoice'),
    ...opts,
  })

  const sources = (['student', 'staff', 'invoice'] as const).filter(wants)
  const payKind = understood.kind === 'pay'

  return useMemo(() => {
    const group = (source: RecordSource, page: Page<unknown> | undefined, hits: SearchHit[]): RecordGroup => ({
      source,
      hits: hits.slice(0, GROUP_MAX),
      more: hits.length > GROUP_MAX || (totalOf(page) ?? 0) > GROUP_MAX,
      total: totalOf(page),
    })
    const groups: RecordGroup[] = [
      group(
        'student',
        students.data,
        rows(students.data).map((s) => {
          const pay = canPay ? { label: t('search.next.takePayment'), href: `/finance/payments/record?studentId=${encodeURIComponent(s.studentId)}` } : undefined
          return {
            key: `student:${s.studentId}`,
            kind: 'student' as const,
            title: name(s),
            detail: [s.currentGradeLevel ? formatGradeLabel(s.currentGradeLevel) : '', s.studentNumber ? t('search.number', { number: s.studentNumber }) : ''].filter(Boolean).join(' · ') || undefined,
            href: payKind && pay ? pay.href : `/academics/students/${s.studentId}`,
            person: { picture: personPicture('student', s.studentId, s.photoUrl) },
            next: pay,
            say: payKind && pay ? t('search.say.payForm', { name: name(s) }) : undefined,
          }
        }),
      ),
      group(
        'staff',
        staff.data,
        rows(staff.data).map((s) => ({
          key: `staff:${s.staffId}`,
          kind: 'staff' as const,
          title: name(s),
          detail: s.positionTitle || s.email || undefined,
          href: `/people/staff/${s.staffId}`,
          person: { picture: personPicture('staff', s.staffId, s.photoUrl) },
        })),
      ),
      group(
        'invoice',
        invoices.data,
        rows(invoices.data).map((i) => {
          const owes = typeof i.amountDue === 'number' && i.amountDue > 0
          const late = owes && i.status === 'overdue'
          return {
            key: `invoice:${i.id}`,
            kind: 'invoice' as const,
            // The family's name is the title; the code comes last on the line (W-4).
            title: i.studentName || t('search.invoice'),
            detail: [owes ? t('search.due', { amount: formatWhole(i.amountDue!) }) : '', late ? t('search.late') : '', i.invoiceNumber].filter(Boolean).join(' · ') || undefined,
            tone: late ? ('warning' as const) : undefined,
            href: `/finance/invoices/${i.id}`,
            icon: FileText,
            next: canPay && owes ? { label: t('search.next.takePayment'), href: `/finance/payments/record?invoiceId=${encodeURIComponent(i.id)}&amount=${i.amountDue}` } : undefined,
          }
        }),
      ),
    ].filter((g) => g.hits.length > 0 && sources.includes(g.source as never))
    const reads = [students, staff, invoices]
    return {
      groups,
      sources,
      loading: ready && reads.some((q) => q.isFetching),
      failed: ready && reads.some((q) => q.isError),
      retry: () => reads.forEach((q) => q.isError && void q.refetch()),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students.data, staff.data, invoices.data, students.isFetching, staff.isFetching, invoices.isFetching, students.isError, staff.isError, invoices.isError, ready, canPay, payKind, sources.join(), t, formatWhole])
}
