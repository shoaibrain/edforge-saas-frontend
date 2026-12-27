/**
 * useFamily — React Query hooks for family (family-billing) data.
 *
 * Query-key factory + queries (student→family, families list, members) +
 * create/update/deactivate/add-member/remove-member mutations. Reads use
 * staleTime + enabled gates; mutations invalidate the relevant keys on
 * success. Mirrors useStudents.ts conventions.
 */

import { useContext, useMemo } from 'react'
import {
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { toast } from 'sonner'
import { readApiError } from '@edforge/api-client/errors'
import { useTranslation } from '@edforge/i18n'
import { ABACContext } from '@edforge/abac'
import type {
  StudentFamily,
  FamilyResponse,
  CreateFamilyDto,
  AddFamilyMemberDto,
} from '@edforge/types'
import {
  getStudentFamily,
  listFamilies,
  createFamily,
  addFamilyMember,
  removeFamilyMember,
  parseApiError,
  type FamilyListParams,
} from '../services/academics.service'
import type { FamilyListResponseDto } from '@aibrains/shared-types'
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
  const hold = pending && !term
  const query = useQuery<FamilyListResponseDto, Error>({
    queryKey,
    queryFn: ({ signal }) => listFamilies(schoolId, asked, signal),
    enabled: (options.enabled ?? true) && !!schoolId && allowed && !hold,
    staleTime: options.staleTime ?? 60 * 1000,
    placeholderData: keepRowsWhileSearching(queryKey),
  })
  return { ...query, isFetching: query.isFetching || pending }
}

/**
 * The families with their members, as the students list reads them. `all`
 * reads the pages after the first too: a school with a "no contact" mark needs
 * every family to hold it across brothers and sisters.
 */
export function useEveryFamily(schoolId: string, options: { enabled?: boolean; staleTime?: number; all?: boolean } = {}) {
  const allowed = useCanListFamilies(schoolId)
  const enabled = (options.enabled ?? true) && !!schoolId && allowed
  const staleTime = options.staleTime ?? 60 * 1000
  const params = { limit: 200, includeMembers: true, include: 'members' as const }
  const first = useQuery<FamilyListResponseDto, Error>({
    queryKey: familyKeys.list(schoolId, params),
    queryFn: ({ signal }) => listFamilies(schoolId, params, signal) as Promise<FamilyListResponseDto>,
    enabled,
    staleTime,
  })
  const cursor = (first.data as { lastEvaluatedKey?: string } | undefined)?.lastEvaluatedKey
  const rest = useQuery({
    queryKey: [...familyKeys.list(schoolId, params), 'rest', cursor],
    queryFn: async ({ signal }) => {
      const items = []
      for (let next = cursor; next; ) {
        const page = await listFamilies(schoolId, { ...params, cursor: next }, signal)
        items.push(...page.items)
        next = page.hasMore ? page.lastEvaluatedKey : undefined
      }
      return items
    },
    enabled: enabled && !!options.all && !!cursor,
    staleTime,
  })
  const items = useMemo(
    () => (first.data ? [...first.data.items, ...((rest.data ?? []) as FamilyListResponseDto['items'])] : undefined),
    [first.data, rest.data],
  )
  // Every page asked for is in hand. A read paused offline is neither loading nor failed.
  const complete = !!first.data && (!options.all || !cursor || !!rest.data)
  return { items, complete, isLoading: first.isLoading || rest.isLoading, isError: first.isError || rest.isError, data: first.data }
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
