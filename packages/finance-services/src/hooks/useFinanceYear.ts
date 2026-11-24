/**
 * Whole-list reads the redesigned Invoices, Payments and Bill students pages
 * count from, until the backend can count by month (edforge B1–B3):
 *
 * - every invoice of an academic year;
 * - every payment of the school (the payment list has no date filter yet);
 * - the year's terms and the school's families.
 *
 * Each list is drained page by page and rejects rather than return a silent
 * prefix: a page that counts money must show an error with Retry, never a
 * short total. The invoice list sits under `paymentKeys.invoices(schoolId)`
 * and the payment list under `paymentKeys.all`, so every existing mutation
 * already refreshes them.
 */
import { useQueries, useQuery } from '@tanstack/react-query'
import { getInvoices, getStudentAccounts } from '../services/invoices.service'
import { getSchoolPayments } from '../services/payments.service'
import { getFamilyMembers, getGradingPeriods, listFamilies } from '../services/school-calendar.service'
import { drainPages } from '../utils/drain-pages'
import { paymentKeys } from './usePayments'

const PAGE = 200
/** 100 pages of 200: far above any school today; a longer list errors instead of truncating. */
const MAX_PAGES = 100

export const financeYearKeys = {
  invoices: (schoolId: string, academicYear: string) => [...paymentKeys.invoices(schoolId), 'year', academicYear] as const,
  payments: (schoolId: string) => [...paymentKeys.all, 'school-history', schoolId] as const,
  terms: (schoolId: string, yearId: string) => ['school-calendar', schoolId, 'terms', yearId] as const,
  families: (schoolId: string) => ['school-calendar', schoolId, 'families'] as const,
  familyMembers: (schoolId: string, familyId: string) => ['school-calendar', schoolId, 'families', familyId, 'members'] as const,
}

export function useYearInvoices(schoolId: string, academicYear: string | undefined) {
  return useQuery({
    queryKey: financeYearKeys.invoices(schoolId, academicYear ?? ''),
    queryFn: () =>
      drainPages((cursor) => getInvoices(schoolId, { academicYear, limit: PAGE, ...(cursor ? { cursor } : {}) }), {
        maxPages: MAX_PAGES,
        keyOf: (inv) => inv.id,
      }),
    enabled: !!schoolId && !!academicYear,
    staleTime: 60 * 1000,
  })
}

/**
 * Every open invoice of the school, whatever its year: issued, partly paid and
 * overdue, read one status at a time (the list filters on one status) and
 * joined. Student accounts ages what each child owes from these until the
 * server ages accounts (edforge#1494).
 */
export function useSchoolOpenInvoices(schoolId: string) {
  return useQuery({
    queryKey: [...financeYearKeys.invoices(schoolId, ''), 'open'] as const,
    queryFn: async () => {
      const lists = await Promise.all(
        (['issued', 'partially_paid', 'overdue'] as const).map((status) =>
          drainPages((cursor) => getInvoices(schoolId, { status, limit: PAGE, ...(cursor ? { cursor } : {}) }), {
            maxPages: MAX_PAGES,
            keyOf: (inv) => inv.id,
          }),
        ),
      )
      return [...new Map(lists.flat().map((inv) => [inv.id, inv])).values()]
    },
    enabled: !!schoolId,
    staleTime: 60 * 1000,
  })
}

/**
 * Every student account of the school, drained page by page. Student accounts
 * sorts, filters and counts from these until the list API takes filters and
 * sorts (edforge#1495).
 */
export function useSchoolStudentAccounts(schoolId: string) {
  return useQuery({
    queryKey: [...paymentKeys.studentAccounts(schoolId), 'whole-school'] as const,
    queryFn: () =>
      drainPages((cursor) => getStudentAccounts(schoolId, { limit: PAGE, ...(cursor ? { cursor } : {}) }), {
        maxPages: MAX_PAGES,
        keyOf: (a) => a.id,
      }),
    enabled: !!schoolId,
    staleTime: 60 * 1000,
  })
}

export function useSchoolPaymentHistory(schoolId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: financeYearKeys.payments(schoolId),
    queryFn: () =>
      drainPages((cursor) => getSchoolPayments(schoolId, { limit: PAGE, ...(cursor ? { cursor } : {}) }), {
        maxPages: MAX_PAGES,
        keyOf: (p) => p.id,
      }),
    enabled: !!schoolId && (options.enabled ?? true),
    staleTime: 60 * 1000,
  })
}

export function useGradingPeriods(schoolId: string, yearId: string | undefined) {
  return useQuery({
    queryKey: financeYearKeys.terms(schoolId, yearId ?? ''),
    queryFn: () => getGradingPeriods(schoolId, yearId as string),
    enabled: !!schoolId && !!yearId,
    staleTime: 10 * 60 * 1000,
  })
}

export function useSchoolFamilies(schoolId: string) {
  return useQuery({
    queryKey: financeYearKeys.families(schoolId),
    queryFn: () => drainPages((cursor) => listFamilies(schoolId, { limit: 100, ...(cursor ? { cursor } : {}) }), { maxPages: 50, keyOf: (f) => f.id }),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
  })
}

/** The members of each picked family, one query per family. */
export function useFamiliesMembers(schoolId: string, familyIds: readonly string[]) {
  return useQueries({
    queries: familyIds.map((familyId) => ({
      queryKey: financeYearKeys.familyMembers(schoolId, familyId),
      queryFn: () => getFamilyMembers(schoolId, familyId),
      enabled: !!schoolId,
      staleTime: 5 * 60 * 1000,
    })),
  })
}
