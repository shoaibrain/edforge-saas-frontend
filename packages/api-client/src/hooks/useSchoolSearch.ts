/**
 * One search across a school (edforge #2401). Three services each answer for
 * their own kinds, so a slow or failed one costs only its own groups. Rows
 * carry no phone number or email address.
 *
 * The types are the local copy of edforge PR 2422 at
 * 03ac06af1b2d690da5017564845f0e05126625af, with the row facts of PR 2525 at
 * c980c181771fe4380b8565a2f77f5f7c4d8cb67e. `unpublished-types.test.ts` fails
 * when @aibrains/shared-types has them: import those and delete these.
 */
import { useQueries, type UseQueryResult } from '@tanstack/react-query'
import { readApiError, retryTransient } from '../errors'
import { apiGet } from '../index'
import { asStaff, FRESH_MS, seg, type Id } from './kinds/read'

export type SearchKind = 'student' | 'staff' | 'contact' | 'section' | 'invoice' | 'receipt'
export type SearchGroupKey = 'students' | 'staff' | 'contacts' | 'sections' | 'invoices' | 'receipts'

export interface SearchRow {
  id: string
  kind: SearchKind
  schoolId: string
  title: string
  subtitle?: string
  /** The ids that open the record. A contact opens on a child's record. */
  open: Partial<Record<'studentId' | 'staffId' | 'guardianId' | 'sectionId' | 'invoiceId' | 'paymentId', string>>
  /** A student row's facts; `classSection` only where class sections are on. */
  student?: { gradeLevel?: string; classSection?: string; studentNumber?: string }
  /** An invoice row's facts, so the page writes "$4,500 · 11 days late". */
  invoice?: { studentName?: string; billingPeriod?: string; amountDue: number; currency: string; dueDate: string; status: string; isOverdue?: boolean }
}

interface Answer {
  groups?: Partial<Record<SearchGroupKey, { items: SearchRow[]; hasMore: boolean; unavailable?: true }>>
}

const SERVICES: readonly { path: (schoolId: string) => string; groups: readonly SearchGroupKey[] }[] = [
  { path: (id) => `/academics/schools/${seg(id)}/search`, groups: ['students', 'contacts', 'sections'] },
  { path: (id) => `/schools/${seg(id)}/search`, groups: ['staff'] },
  { path: (id) => `/finance/schools/${seg(id)}/search`, groups: ['invoices', 'receipts'] },
]

/** `off`: the school's search is switched off, or the server doesn't have it yet. Never say nothing was found. */
export type SearchGroup = { state: 'loading' | 'unavailable' | 'off' } | { state: 'ready'; rows: SearchRow[]; hasMore: boolean }

export interface SchoolSearch {
  /** False until there are 2 to 100 characters to search for. */
  asked: boolean
  /** Only the groups asked for, less any the server says this person can't open. */
  groups: Partial<Record<SearchGroupKey, SearchGroup>>
  refetch: () => void
}

function groupOf(key: SearchGroupKey, { data, error }: Pick<UseQueryResult<Answer>, 'data' | 'error'>): SearchGroup | undefined {
  const status = error ? readApiError(error).status : undefined
  if (status === 403) return undefined
  if (status === 404) return { state: 'off' }
  if (!data) return { state: error ? 'unavailable' : 'loading' }
  if (!data.groups) return { state: 'unavailable' }
  const group = data.groups[key]
  if (!group) return undefined
  return group.unavailable ? { state: 'unavailable' } : { state: 'ready', rows: group.items, hasMore: group.hasMore }
}

/**
 * `groups` are the ones this person's search shows; a service with none of
 * them is not asked. `limit` is rows per group, 1 to 20 (the server's own is 5).
 */
export function useSchoolSearch(schoolId: Id, text: string, { groups, limit }: { groups: readonly SearchGroupKey[]; limit?: number }): SchoolSearch {
  const q = text.trim()
  const asked = !!schoolId && q.length >= 2 && q.length <= 100
  const services = asked ? SERVICES.filter((service) => service.groups.some((key) => groups.includes(key))) : []
  return useQueries({
    queries: services.map(({ path }) => {
      const url = path(schoolId ?? '')
      return {
        queryKey: ['school-search', url, q, limit ?? null],
        queryFn: () => apiGet<Answer>(url, { q, ...(limit && { limit }) }, asStaff),
        staleTime: FRESH_MS,
        retry: retryTransient(1),
      }
    }),
    combine: (results) => {
      const found: SchoolSearch['groups'] = {}
      services.forEach((service, i) => {
        for (const key of service.groups) {
          const group = groups.includes(key) ? groupOf(key, results[i]) : undefined
          if (group) found[key] = group
        }
      })
      return { asked, groups: found, refetch: () => results.forEach((result) => void result.refetch()) }
    },
  })
}
