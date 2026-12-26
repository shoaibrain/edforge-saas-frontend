/**
 * useFamily — React Query hooks for family (family-billing) data.
 *
 * Query-key factory + queries (student→family, families list, members) +
 * create/update/deactivate/add-member/remove-member mutations. Reads use
 * staleTime + enabled gates; mutations invalidate the relevant keys on
 * success. Mirrors useStudents.ts conventions.
 */

import { useContext } from 'react'
import {
  useInfiniteQuery,
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { keepWhileSearching } from '@edforge/api-client/keep-while-searching'
import { toast } from 'sonner'
import { readApiError } from '@edforge/api-client/errors'
import { useTranslation } from '@edforge/i18n'
import { ABACContext } from '@edforge/abac'
import type {
  StudentFamily,
  FamilyResponse,
  FamilyMembersResponse,
  CreateFamilyDto,
  AddFamilyMemberDto,
} from '@edforge/types'
import {
  getStudentFamily,
  listFamilies,
  getFamilyMembers,
  createFamily,
  addFamilyMember,
  removeFamilyMember,
  searchFamilies,
  getSiblingDismissals,
  dismissSiblingSuggestion,
  parseApiError,
  type FamilyListParams,
  type FamilyListResponse,
} from '../services/academics.service'
import type { FamilySearchPage, SiblingDismissal, SiblingDismissalList } from '../types/wave1'
import { keepRowsWhileSearching } from '@edforge/api-client/keep-while-searching'
import { useSettledTerm } from '@edforge/api-client/settled-term'

// ============================================================================
// QUERY KEYS
// ============================================================================

export const familyKeys = {
  all: ['families'] as const,
  lists: (schoolId: string) => [...familyKeys.all, 'list', schoolId] as const,
  list: (schoolId: string, params?: FamilyListParams) =>
    [...familyKeys.lists(schoolId), params ?? {}] as const,
  members: (schoolId: string, familyId: string) =>
    [...familyKeys.all, 'members', schoolId, familyId] as const,
  studentFamily: (studentId: string, schoolId: string) =>
    [...familyKeys.all, 'student', studentId, schoolId] as const,
  search: (schoolId: string, q: string) => [...familyKeys.all, 'search', schoolId, q] as const,
  dismissals: (schoolId: string) => [...familyKeys.all, 'dismissals', schoolId] as const,
}

// ============================================================================
// QUERIES
// ============================================================================

/**
 * The family (and siblings) a student belongs to. The backend REQUIRES
 * schoolId (400s without it), so the query stays gated on both ids.
 */
export function useStudentFamily(
  studentId: string,
  schoolId: string,
  options: { enabled?: boolean } = {},
) {
  return useQuery<StudentFamily, Error>({
    queryKey: familyKeys.studentFamily(studentId, schoolId),
    queryFn: () => getStudentFamily(studentId, schoolId),
    enabled: (options.enabled ?? true) && !!studentId && !!schoolId,
    staleTime: 60 * 1000,
  })
}

/** Families for a school, optionally filtered by name prefix. */
/**
 * The school's family list and search are refused (403 FAMILIES_STAFF_ONLY) to
 * every role but these. The server decides on the role, not a permission, so
 * this mirrors its list.
 */
const FAMILY_LIST_ROLES = new Set(['Principal', 'VicePrincipal', 'Staff', 'Accountant'])

export function useCanListFamilies(schoolId: string): boolean {
  const abac = useContext(ABACContext)
  const user = abac?.user
  if (!user) return false
  if (user.globalRole === 'TenantAdmin' || abac.isFullAccess) return true
  const roles = [user.assignments?.[schoolId], ...(user.schoolRoles?.[schoolId] ?? [])]
  return roles.some((role) => !!role && FAMILY_LIST_ROLES.has(role))
}

/** The server answers 200 families at most; a read that asks for that many wants them all. */
const WHOLE_LIST = 200

async function readFamilies(schoolId: string, params: FamilyListParams | undefined, signal: AbortSignal): Promise<FamilyListResponse> {
  let page = await listFamilies(schoolId, params, signal)
  if (params?.limit !== WHOLE_LIST || params.namePrefix) return page
  const items = [...page.items]
  while (page.hasMore && page.lastEvaluatedKey) {
    page = await listFamilies(schoolId, { ...params, cursor: page.lastEvaluatedKey }, signal)
    items.push(...page.items)
  }
  return { ...page, items }
}

export function useFamilies(
  schoolId: string,
  params?: FamilyListParams,
  options: { enabled?: boolean; staleTime?: number } = {},
) {
  const allowed = useCanListFamilies(schoolId)
  const { term, pending } = useSettledTerm(params?.namePrefix)
  const asked = params && 'namePrefix' in params ? { ...params, namePrefix: term || undefined } : params
  const queryKey = familyKeys.list(schoolId, asked)
  const query = useQuery<FamilyListResponse, Error>({
    queryKey,
    queryFn: ({ signal }) => readFamilies(schoolId, asked, signal),
    enabled: (options.enabled ?? true) && !!schoolId && allowed && !(pending && !term),
    staleTime: options.staleTime ?? 60 * 1000,
    placeholderData: keepRowsWhileSearching(queryKey),
  })
  return { ...query, isFetching: query.isFetching || pending }
}

/** Members (students) of a family. */
export function useFamilyMembers(
  schoolId: string,
  familyId: string,
  options: { enabled?: boolean } = {},
) {
  return useQuery<FamilyMembersResponse, Error>({
    queryKey: familyKeys.members(schoolId, familyId),
    queryFn: () => getFamilyMembers(schoolId, familyId),
    enabled: (options.enabled ?? true) && !!schoolId && !!familyId,
    staleTime: 60 * 1000,
  })
}

/** Households matching a guardian phone or name, a child's name, a student number or a family name (at least 2 characters). */
export function useFamilySearch(schoolId: string, q: string, options: { enabled?: boolean } = {}) {
  const term = q.trim()
  const allowed = useCanListFamilies(schoolId)
  return useInfiniteQuery<FamilySearchPage, Error>({
    queryKey: familyKeys.search(schoolId, term),
    placeholderData: keepWhileSearching(familyKeys.search(schoolId, term), String),
    queryFn: ({ pageParam }) => searchFamilies(schoolId, { q: term, limit: 20, ...(pageParam ? { cursor: pageParam as string } : {}) }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.lastEvaluatedKey : undefined),
    enabled: (options.enabled ?? true) && !!schoolId && term.length >= 2 && allowed,
    staleTime: 30 * 1000,
    retry: false,
  })
}

/** Sibling suggestions the school marked "not a family", by suggestion key. */
export function useSiblingDismissals(schoolId: string, options: { enabled?: boolean } = {}) {
  return useQuery<SiblingDismissalList, Error>({
    queryKey: familyKeys.dismissals(schoolId),
    queryFn: () => getSiblingDismissals(schoolId),
    enabled: (options.enabled ?? true) && !!schoolId,
    staleTime: 5 * 60 * 1000,
    // Families off (404) or a role without family access (403) answers at once; suggestions wait on this read.
    retry: false,
  })
}

/** Mark a suggestion "not a family". Refusals are the caller's to show. */
export function useDismissSiblings(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation<SiblingDismissal, Error, string[]>({
    mutationFn: (studentIds) => dismissSiblingSuggestion(schoolId, studentIds),
    onSuccess: (dismissal) => {
      queryClient.setQueryData<SiblingDismissalList>(familyKeys.dismissals(schoolId), (prev) =>
        prev && !prev.items.some((d) => d.key === dismissal.key) ? { items: [dismissal, ...prev.items], total: prev.total + 1 } : prev,
      )
      queryClient.invalidateQueries({ queryKey: familyKeys.dismissals(schoolId) })
    },
  })
}

// ============================================================================
// MUTATIONS
// ============================================================================

export function useCreateFamily(schoolId: string) {
  const queryClient = useQueryClient()
  const { t } = useTranslation('academics')
  return useMutation<FamilyResponse, Error, CreateFamilyDto>({
    mutationFn: (data) => createFamily(schoolId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: familyKeys.lists(schoolId) })
      toast.success(t('family.created'))
    },
    onError: (error) => {
      // 409 (one-family-per-student) is owned by the caller's targeted handler.
      if (parseApiError(error).statusCode === 409) return
      // A family needs someone to reach: a primary contact or the paying contact (#1625).
      if (readApiError(error).code === 'FAMILY_CONTACT_REQUIRED') return void toast.error(t('family.contactRequired'))
      toast.error(parseApiError(error).message)
    },
  })
}

export function useAddFamilyMember(schoolId: string) {
  const queryClient = useQueryClient()
  const { t } = useTranslation('academics')
  return useMutation<
    void,
    Error,
    { familyId: string; data: AddFamilyMemberDto }
  >({
    mutationFn: ({ familyId, data }) =>
      addFamilyMember(schoolId, familyId, data),
    onSuccess: (_result, { familyId, data }) => {
      queryClient.invalidateQueries({
        queryKey: familyKeys.members(schoolId, familyId),
      })
      queryClient.invalidateQueries({
        queryKey: familyKeys.studentFamily(data.studentId, schoolId),
      })
      queryClient.invalidateQueries({ queryKey: familyKeys.lists(schoolId) })
      toast.success(t('family.memberAdded'))
    },
    onError: (error) => {
      // 409 (one-family-per-student) is owned by the caller's targeted handler.
      if (parseApiError(error).statusCode === 409) return
      toast.error(parseApiError(error).message)
    },
  })
}

export function useRemoveFamilyMember(schoolId: string) {
  const queryClient = useQueryClient()
  const { t } = useTranslation('academics')
  return useMutation<
    void,
    Error,
    { familyId: string; studentId: string }
  >({
    mutationFn: ({ familyId, studentId }) =>
      removeFamilyMember(schoolId, familyId, studentId),
    onSuccess: (_result, { familyId, studentId }) => {
      queryClient.invalidateQueries({
        queryKey: familyKeys.members(schoolId, familyId),
      })
      queryClient.invalidateQueries({
        queryKey: familyKeys.studentFamily(studentId, schoolId),
      })
      queryClient.invalidateQueries({ queryKey: familyKeys.lists(schoolId) })
      toast.success(t('family.memberRemoved'))
    },
    onError: (error) => {
      toast.error(parseApiError(error).message)
    },
  })
}
