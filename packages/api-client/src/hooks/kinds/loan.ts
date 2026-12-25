/** Library loan: the books, who has them, and what is overdue. */
import type {
  IssueLibraryLoanBody,
  LibraryCopyResponse,
  LibraryLoanResponse,
  LibraryLoanSummary,
  LibraryReturnResponse,
  LibrarySettings,
  LibraryTitleResponse,
  ReturnLibraryLoanBody,
} from '@aibrains/shared-types'
import { apiGet, apiPost } from '../../index'
import { asStaff, FRESH_MS, metaFor, seg, SLOW_MS, useKindRead, useKindWrite, type Access, type Id } from './read'

const BASE = '/academics/library'

export const loanKeys = {
  titles: (schoolId: Id, search: string) => ['library', schoolId, 'titles', search] as const,
  title: (schoolId: Id, titleId: Id) => ['library', schoolId, 'title', titleId] as const,
  copy: (schoolId: Id, barcode: Id) => ['library', schoolId, 'copy', barcode] as const,
  borrower: (schoolId: Id, borrowerId: Id, role?: string) => ['library', schoolId, 'loans', borrowerId, role ?? null] as const,
  overdue: (schoolId: Id) => ['library', schoolId, 'overdue'] as const,
  settings: (schoolId: Id) => ['library', schoolId, 'settings'] as const,
}

const touched = (schoolId: Id) => [['library', schoolId]]

export function useBooks(schoolId: Id, search = '', { canRead }: Access = {}) {
  const q = search.trim()
  return useKindRead({
    queryKey: loanKeys.titles(schoolId, q),
    fetch: () => apiGet<{ items: LibraryTitleResponse[] }>(`${BASE}/titles`, { schoolId, ...(q ? { q } : {}) }, asStaff),
    ready: !!schoolId, feature: 'acadLibrary', canRead, staleTime: SLOW_MS,
  })
}

/** The school's lending rules: how long, and how many at once. */
export function useLibrarySettings(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: loanKeys.settings(schoolId),
    fetch: () => apiGet<LibrarySettings>(`${BASE}/settings`, { schoolId }, asStaff),
    ready: !!schoolId, feature: 'acadLibrary', canRead, staleTime: SLOW_MS,
  })
}

/** One book and every copy of it. */
export function useBook(schoolId: Id, titleId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: loanKeys.title(schoolId, titleId),
    fetch: () => apiGet<{ title: LibraryTitleResponse; copies: LibraryCopyResponse[] }>(`${BASE}/titles/${seg(titleId ?? '')}`, { schoolId }, asStaff),
    ready: !!schoolId && !!titleId, feature: 'acadLibrary', canRead,
  })
}

/** The copy a scanned barcode names, with its open loan when someone has it. */
export function useBookCopy(schoolId: Id, barcode: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: loanKeys.copy(schoolId, barcode),
    fetch: () => apiGet<{ title: LibraryTitleResponse; copy: LibraryCopyResponse; loan?: LibraryLoanResponse }>(`${BASE}/copies/${seg(barcode ?? '')}`, { schoolId }, asStaff),
    ready: !!schoolId && !!barcode, feature: 'acadLibrary', canRead, staleTime: 0,
  })
}

/** What one student or staff member has out. */
export function useBorrowerLoans(schoolId: Id, borrowerId: Id, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: loanKeys.borrower(schoolId, borrowerId, role),
    fetch: () => apiGet<{ items: LibraryLoanSummary[] }>(`${BASE}/loans`, { schoolId, borrowerId }, metaFor(role)),
    ready: !!schoolId && !!borrowerId, feature: 'acadLibrary', canRead,
  })
}

/** Loans past their day. `today` is the school's day the server counted from. */
export function useOverdueLoans(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: loanKeys.overdue(schoolId),
    fetch: () => apiGet<{ today: string; items: LibraryLoanSummary[] }>(`${BASE}/loans/overdue`, { schoolId }, asStaff),
    ready: !!schoolId, feature: 'acadLibrary', canRead, staleTime: FRESH_MS,
  })
}

export function useLendBook(schoolId: Id) {
  return useKindWrite((body: Omit<IssueLibraryLoanBody, 'schoolId'>) => apiPost<LibraryLoanResponse>(`${BASE}/loans`, { ...body, schoolId }, asStaff), touched(schoolId))
}

/** Takes a book back, or records it lost. The answer names the fine when one is due. */
export function useReturnBook(schoolId: Id) {
  return useKindWrite((body: Omit<ReturnLibraryLoanBody, 'schoolId'>) => apiPost<LibraryReturnResponse>(`${BASE}/returns`, { ...body, schoolId }, asStaff), touched(schoolId))
}
