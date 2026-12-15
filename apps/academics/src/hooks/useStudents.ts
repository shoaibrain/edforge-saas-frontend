/**
 * useStudents Hook
 *
 * React Query hooks for student data fetching.
 * Uses infinite query for cursor-based pagination.
 */

import { useEffect, useMemo } from 'react'
import { isVersionConflict, onVersionConflict } from '@edforge/ui'
import { i18n } from '@edforge/i18n'
import {
  useQuery,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query'
import { toast } from 'sonner'
import { showErrorToast } from '../lib/requestIdToast'
import { duplicateGroupsOf } from '../lib/school/students'
import {
  getStudents,
  getContacts,
  type ContactListQuery,
  type StudentListView,
  type StudentPhoneReadFilters,
  getStudent,
  getStudentProfile,
  createStudent,
  updateStudent,
  updateStudentDescriptors,
  deleteStudent,
  createEnrollment,
  checkDuplicateStudents,
  importStudentsIemis,
  previewIemisImport,
  startIemisImport,
  getIemisImportJob,
  createStudentAccount,
  repairGuardianLink,
  getGuardianDirectory,
  linkSharedContact,
  previewStudentImport,
  importStudents,
  startStudentImport,
  getStudentImportJob,
  getStudentImportJobs,
  getImportMappings,
  saveImportMapping,
  getStudentAtSchool,
  getDuplicateCandidates,
  mergeStudents,
  setStudentTestRecord,
  admitStudent,
  parseApiError,
  type StudentDescriptorPatchInput,
  type StudentFilterDto,
  type StudentResponseDto,
  type StudentListResponseDto,
  type StudentProfileResponseDto,
  type CreateStudentDto,
  type UpdateStudentDto,
  type CreateEnrollmentDto,
  type EnrollmentResponseDto,
  type DuplicateCheckParams,
  type DuplicateCheckResult,
} from '../services/academics.service'
import type {
  AdmissionBody,
  AdmissionResponse,
  DuplicateCandidateGroup,
  DuplicateCandidatesResponse,
  HistoricalStudent,
  StudentListSort,
  StudentLoginBody,
  StudentLoginResult,
  StudentMergeBody,
  StudentMergeResult,
  StudentTestRecordBody,
  StudentWave1,
  GenericImportJob,
  GenericImportJobAck,
  GenericImportResult,
  GenericStudentImportBody,
  ImportMapping,
  SaveImportMappingBody,
  SharedContact,
  SharedContactMember,
} from '../types/wave1'
import type { ContactListPageDto, GuardianDirectoryPageDto, GuardianDirectoryQueryDto, GuardianLinkResultDto } from '@aibrains/shared-types'
import { enrollmentKeys } from './useEnrollments'
import { overviewKeys } from './useAcademicsOverview'
import { familyKeys } from './useFamily'

// ============================================================================
// QUERY KEYS
// ============================================================================

export const studentKeys = {
  all: ['students'] as const,
  lists: () => [...studentKeys.all, 'list'] as const,
  list: (filters: StudentFilterDto) => [...studentKeys.lists(), filters] as const,
  details: () => [...studentKeys.all, 'detail'] as const,
  detail: (id: string) => [...studentKeys.details(), id] as const,
  profiles: () => [...studentKeys.all, 'profile'] as const,
  profile: (id: string) => [...studentKeys.profiles(), id] as const,
  atSchool: (id: string, schoolId: string) => [...studentKeys.detail(id), 'school', schoolId] as const,
  duplicates: (schoolId: string) => [...studentKeys.all, 'duplicates', schoolId] as const,
  search: (schoolId: string, term: string) => [...studentKeys.lists(), schoolId, 'search', term] as const,
  guardians: (schoolId: string) => [...studentKeys.all, 'guardians', schoolId] as const,
  guardianDirectory: (schoolId: string, query: Omit<GuardianDirectoryQueryDto, 'cursor'>) => [...studentKeys.guardians(schoolId), query] as const,
  contacts: (schoolId: string, query: Omit<ContactListQuery, 'cursor'>) => [...studentKeys.guardians(schoolId), 'contacts', query] as const,
  importJobs: (schoolId: string) => [...studentKeys.all, 'import-jobs', schoolId] as const,
  importJob: (schoolId: string, jobId: string) => [...studentKeys.importJobs(schoolId), jobId] as const,
  importMappings: (schoolId: string) => [...studentKeys.all, 'import-mappings', schoolId] as const,
}

// ============================================================================
// LIST STUDENTS (INFINITE QUERY)
// ============================================================================

interface UseStudentsOptions {
  schoolId: string
  filters?: Omit<StudentFilterDto, 'schoolId'> & StudentPhoneReadFilters
  /** The server orders the whole filtered roster before paging. */
  sort?: StudentListSort
  limit?: number
  enabled?: boolean
  /** How long a read stays fresh; 2 minutes unless the caller says. */
  staleTime?: number
  /** A1: what each row carries (`?include=`) and the year/term its attendance rate covers. */
  view?: StudentListView
}

/**
 * Hook to fetch paginated list of students
 * Uses infinite query for "Load More" pagination
 */
export function useStudents({
  schoolId,
  filters = {},
  sort,
  limit = 20,
  enabled = true,
  staleTime = 2 * 60 * 1000,
  view,
}: UseStudentsOptions) {
  return useInfiniteQuery<StudentListResponseDto, Error>({
    queryKey: [...studentKeys.list({ schoolId, ...filters }), view ? { limit, sort, view } : { limit, sort }],
    // The signal cancels a page still in flight once nobody shows the list (NET-5).
    queryFn: async ({ pageParam, signal }) => {
      return getStudents(
        {
          schoolId,
          ...filters,
          limit,
          cursor: pageParam as string | undefined,
          total: true,
          sort,
          ...view,
        },
        signal,
      )
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => {
      // Return the cursor for next page, or undefined if no more pages
      return lastPage.hasMore ? lastPage.lastEvaluatedKey : undefined
    },
    enabled: enabled && !!schoolId,
    staleTime,
    refetchOnWindowFocus: false,
  })
}

/**
 * Helper to get flattened student list from infinite query data
 */
export function flattenStudentPages(
  data: InfiniteData<StudentListResponseDto> | undefined
): StudentResponseDto[] {
  if (!data) return []
  return data.pages.flatMap((page) => page.items)
}

/**
 * Helper to get total count from infinite query data
 */
export function getTotalFromPages(
  data: InfiniteData<StudentListResponseDto> | undefined
): number | undefined {
  if (!data || data.pages.length === 0) return undefined
  return data.pages[0].total
}

/** The server's count of student records matching the filters; null when it sends none. */
export function useStudentTotal(schoolId: string, filters: Omit<StudentFilterDto, 'schoolId'> & StudentPhoneReadFilters = {}, options: { enabled?: boolean } = {}) {
  return useQuery<number | null, Error>({
    queryKey: [...studentKeys.list({ schoolId, ...filters }), 'total'],
    queryFn: async () => (await getStudents({ schoolId, ...filters, limit: 1, total: true })).total ?? null,
    enabled: !!schoolId && (options.enabled ?? true),
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

// ============================================================================
// GET SINGLE STUDENT
// ============================================================================

interface UseStudentOptions {
  studentId: string
  enabled?: boolean
}

/**
 * Hook to fetch a single student by ID
 */
export function useStudent({ studentId, enabled = true }: UseStudentOptions) {
  return useQuery<StudentResponseDto, Error>({
    queryKey: studentKeys.detail(studentId),
    queryFn: () => getStudent(studentId),
    enabled: enabled && !!studentId,
    staleTime: 5 * 60 * 1000, // 5 minutes
  })
}

/** The student as this school sees them; `historical` when the student has left it. */
export function useStudentAtSchool(studentId: string, schoolId: string | null | undefined, enabled = true) {
  return useQuery<StudentWave1 | HistoricalStudent, Error>({
    queryKey: studentKeys.atSchool(studentId, schoolId ?? ''),
    queryFn: () => getStudentAtSchool(studentId, schoolId as string),
    enabled: enabled && !!studentId && !!schoolId,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })
}

/**
 * The ids of students the server matches for a search, guardian phones
 * included (the list carries no phones). Asked only when the term has at
 * least three digits; null otherwise or until the answer arrives.
 */
export function useStudentSearchIds(schoolId: string, term: string): ReadonlySet<string> | null {
  const asks = term.replace(/\D/g, '').length >= 3
  const query = useQuery<StudentListResponseDto, Error>({
    queryKey: studentKeys.search(schoolId, term),
    queryFn: () => getStudents({ schoolId, searchTerm: term, limit: 200 }),
    enabled: !!schoolId && asks,
    staleTime: 60 * 1000,
  })
  return useMemo(() => (asks && query.data ? new Set(query.data.items.map((s) => s.studentId)) : null), [asks, query.data])
}

// ============================================================================
// DUPLICATE CANDIDATES AND MERGE
// ============================================================================

/** Every group of the school's records that may be the same child (every page). Empty for a reader who can't add students. */
export function useDuplicateCandidates(schoolId: string, enabled = true) {
  const query = useInfiniteQuery<DuplicateCandidatesResponse, Error>({
    queryKey: studentKeys.duplicates(schoolId),
    queryFn: ({ pageParam }) => getDuplicateCandidates(schoolId, pageParam as string | undefined),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.lastEvaluatedKey : undefined),
    enabled: enabled && !!schoolId,
    staleTime: 2 * 60 * 1000,
    retry: false,
  })
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])
  const groups = useMemo<DuplicateCandidateGroup[]>(() => duplicateGroupsOf(query.data?.pages), [query.data])
  return { groups, isLoading: query.isLoading || !!hasNextPage, isError: query.isError, error: query.error, refetch: query.refetch }
}

/** What merging would move. Refusals are the caller's to show. */
export function useMergePreview() {
  return useMutation<StudentMergeResult, Error, { survivorStudentId: string; body: Omit<StudentMergeBody, 'dryRun'> }>({
    mutationFn: ({ survivorStudentId, body }) => mergeStudents(survivorStudentId, { ...body, dryRun: true }),
  })
}

export function useMergeStudents() {
  const queryClient = useQueryClient()
  return useMutation<StudentMergeResult, Error, { survivorStudentId: string; body: Omit<StudentMergeBody, 'dryRun'> }>({
    mutationFn: ({ survivorStudentId, body }) => mergeStudents(survivorStudentId, { ...body, dryRun: false }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: studentKeys.all })
      queryClient.invalidateQueries({ queryKey: enrollmentKeys.all })
      queryClient.invalidateQueries({ queryKey: familyKeys.all })
      queryClient.invalidateQueries({ queryKey: ['sections'] })
      queryClient.removeQueries({ queryKey: studentKeys.detail(result.duplicateStudentId) })
    },
  })
}

/** Marks or unmarks a test record, which changes the enrolled counts. Refusals are the caller's to show. */
export function useSetTestRecord() {
  const queryClient = useQueryClient()
  return useMutation<StudentWave1, Error, { studentId: string; body: StudentTestRecordBody }>({
    mutationFn: ({ studentId, body }) => setStudentTestRecord(studentId, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: studentKeys.all })
      queryClient.invalidateQueries({ queryKey: enrollmentKeys.all })
      queryClient.invalidateQueries({ queryKey: overviewKeys.all })
    },
  })
}

// ============================================================================
// ADMISSION
// ============================================================================

/** One-call admission. Refusals are the caller's to show. */
export function useAdmitStudent() {
  const queryClient = useQueryClient()
  return useMutation<AdmissionResponse, Error, { schoolId: string; yearId: string; body: AdmissionBody }>({
    mutationFn: ({ schoolId, yearId, body }) => admitStudent(schoolId, yearId, body),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: studentKeys.lists() })
      queryClient.invalidateQueries({ queryKey: enrollmentKeys.all })
      if (result.familyId) queryClient.invalidateQueries({ queryKey: familyKeys.all })
    },
  })
}

// ============================================================================
// GET STUDENT PROFILE (EXTENDED)
// ============================================================================

interface UseStudentProfileOptions {
  studentId: string
  schoolId?: string
  enabled?: boolean
}

/**
 * Hook to fetch student profile with extended data
 * (enrollment history, attendance summary, etc.)
 */
export function useStudentProfile({
  studentId,
  schoolId,
  enabled = true,
}: UseStudentProfileOptions) {
  return useQuery<StudentProfileResponseDto, Error>({
    queryKey: studentKeys.profile(studentId),
    queryFn: () => getStudentProfile(studentId, schoolId),
    enabled: enabled && !!studentId,
    staleTime: 5 * 60 * 1000, // 5 minutes
  })
}

// ============================================================================
// UPDATE STUDENT
// ============================================================================

/**
 * Hook to update a student
 */
export function useUpdateStudent() {
  const queryClient = useQueryClient()

  return useMutation<
    StudentResponseDto,
    Error,
    /** `silent`: the caller reports the outcome itself (it saves more than the profile). */
    { studentId: string; data: UpdateStudentDto; silent?: boolean }
  >({
    mutationFn: ({ studentId, data }) => updateStudent(studentId, data),
    onSuccess: (data, variables) => {
      // Invalidate student lists
      queryClient.invalidateQueries({ queryKey: studentKeys.lists() })

      // Update the specific student in cache
      queryClient.setQueryData(studentKeys.detail(variables.studentId), data)

      // Invalidate profile if it exists
      queryClient.invalidateQueries({
        queryKey: studentKeys.profile(variables.studentId),
      })

      if (!variables.silent) toast.success('Student updated successfully')
    },
    onError: (error, variables) => {
      if (isVersionConflict(error)) {
        void onVersionConflict(
          queryClient,
          [studentKeys.detail(variables.studentId), studentKeys.profile(variables.studentId)],
          i18n.t('common:conflict.reloaded'),
        )
        return
      }
      const parsed = parseApiError(error)
      showErrorToast(parsed.message, error)
    },
  })
}

/**
 * Mutate Ed-Fi descriptor fields on a student (Sprint 3 S3.7).
 * PATCH /academics/students/:id/descriptors — emits a
 * `student.descriptor.edited` audit event on success.
 *
 * Shares the same cache-update pattern as `useUpdateStudent`:
 * invalidate lists, update detail cache with server response,
 * invalidate profile query so UI re-reads fresh values.
 */
export function useUpdateStudentDescriptors() {
  const queryClient = useQueryClient()

  return useMutation<
    StudentResponseDto,
    Error,
    { studentId: string; data: StudentDescriptorPatchInput }
  >({
    mutationFn: ({ studentId, data }) => updateStudentDescriptors(studentId, data),
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: studentKeys.lists() })
      queryClient.setQueryData(studentKeys.detail(variables.studentId), data)
      queryClient.invalidateQueries({
        queryKey: studentKeys.profile(variables.studentId),
      })
      toast.success('Demographics updated')
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      showErrorToast(parsed.message, error)
    },
  })
}

// ============================================================================
// CREATE STUDENT
// ============================================================================

/**
 * Hook to create a new student
 * Invalidates the students list on success
 */
export function useCreateStudent() {
  const queryClient = useQueryClient()

  return useMutation<StudentResponseDto, Error, CreateStudentDto>({
    mutationFn: (data) => createStudent(data),
    onSuccess: () => {
      // Invalidate student lists so they refetch with the new student
      queryClient.invalidateQueries({ queryKey: studentKeys.lists() })
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      showErrorToast(parsed.message, error)
    },
  })
}

// ============================================================================
// CREATE ENROLLMENT
// ============================================================================

/**
 * Hook to create an enrollment for a student
 */
export function useCreateEnrollment() {
  const queryClient = useQueryClient()

  return useMutation<EnrollmentResponseDto, Error, CreateEnrollmentDto>({
    mutationFn: (data) => createEnrollment(data),
    onSuccess: (_, variables) => {
      // Invalidate the student's profile so enrollment shows up
      queryClient.invalidateQueries({
        queryKey: studentKeys.profile(variables.studentId),
      })
      queryClient.invalidateQueries({ queryKey: studentKeys.lists() })
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      showErrorToast(parsed.message, error)
    },
  })
}

// ============================================================================
// DELETE STUDENT
// ============================================================================

/**
 * Hook to delete a student
 */
export function useDeleteStudent() {
  const queryClient = useQueryClient()

  return useMutation<void, Error, string>({
    mutationFn: (studentId) => deleteStudent(studentId),
    onSuccess: (_, studentId) => {
      // Invalidate student lists, enrollments, and enrolled-this-year overview counts
      queryClient.invalidateQueries({ queryKey: studentKeys.lists() })
      queryClient.invalidateQueries({ queryKey: enrollmentKeys.all })
      queryClient.invalidateQueries({ queryKey: ['academics-overview'] })

      // Remove from detail cache
      queryClient.removeQueries({ queryKey: studentKeys.detail(studentId) })

      // Remove from profile cache
      queryClient.removeQueries({ queryKey: studentKeys.profile(studentId) })

      toast.success('Student removed successfully')
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      showErrorToast(parsed.message, error)
    },
  })
}

// ============================================================================
// CHECK DUPLICATE (Sprint 4)
// ============================================================================

/**
 * Hook to check for duplicate students before registration.
 * Returns a mutation that can be triggered manually.
 */
export function useCheckDuplicate() {
  return useMutation<DuplicateCheckResult, Error, DuplicateCheckParams>({
    mutationFn: (data) => checkDuplicateStudents(data),
  })
}

// ============================================================================
// IEMIS IMPORT (Phase 3.1 — PABSON Nepal government EMIS)
// Sprint C4: split into a sync dry-run preview + an async commit job.
// ============================================================================

import type {
  IemisImportRequest,
  IemisImportResult,
  IemisImportAsyncAck,
  IemisImportJob,
} from '../components/students/iemis/iemis-import.types'

/**
 * @deprecated Sprint C4 split this into `usePreviewIemisImport` (dry-run) +
 * `useStartIemisImport` + `useIemisImportJob` (async commit). Kept so any
 * out-of-tree callers still compile during the rollout window.
 */
export function useImportStudentsIemis() {
  const queryClient = useQueryClient()

  return useMutation<IemisImportResult, Error, IemisImportRequest>({
    mutationFn: (data) => importStudentsIemis(data),
    onSuccess: (_result, variables) => {
      if (!variables.dryRun) {
        queryClient.invalidateQueries({ queryKey: studentKeys.lists() })
      }
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      showErrorToast(parsed.message, error)
    },
  })
}

/**
 * Mutation hook for the IEMIS dry-run preview. Synchronous; backend
 * short-circuits before Phase 3 so it returns well within the 29s
 * gateway timeout even at the 1000-row cap.
 */
export function usePreviewIemisImport() {
  return useMutation<
    IemisImportResult,
    Error,
    Omit<IemisImportRequest, 'dryRun' | 'enrollInAcademicYearId'>
  >({
    mutationFn: (data) => previewIemisImport(data),
    onError: (error) => {
      const parsed = parseApiError(error)
      showErrorToast(parsed.message, error)
    },
  })
}

/**
 * Mutation hook for the real IEMIS commit. Returns 202 + jobId immediately;
 * caller should switch to `useIemisImportJob(jobId)` for polling. Cache
 * invalidation happens in `useIemisImportJob` once the job reaches
 * terminal-succeeded — kicking it off here would invalidate too early.
 */
export function useStartIemisImport() {
  return useMutation<
    IemisImportAsyncAck,
    Error,
    Omit<IemisImportRequest, 'dryRun'>
  >({
    mutationFn: (data) => startIemisImport(data),
    onError: (error) => {
      const parsed = parseApiError(error)
      showErrorToast(parsed.message, error)
    },
  })
}

/**
 * Polling query for an in-flight or completed IEMIS import job. Polls every
 * 2s while the status is `queued` or `running`; stops on terminal status.
 *
 * Pass `jobId === null/undefined` to disable the query (e.g. before the
 * commit mutation has returned).
 */
export function useIemisImportJob(jobId: string | null | undefined) {
  const queryClient = useQueryClient()
  return useQuery<IemisImportJob, Error>({
    queryKey: ['iemis-import-job', jobId],
    queryFn: () => getIemisImportJob(jobId as string),
    enabled: !!jobId,
    refetchInterval: (query) => {
      const status = query.state.data?.status
      return status === 'succeeded' || status === 'failed' ? false : 2000
    },
    refetchIntervalInBackground: false,
    staleTime: 0,
    gcTime: 60_000,
    // Invalidate the student list once the job ends successfully — this is
    // the right moment because that's when DDB rows become visible.
    select: (data) => {
      if (data.status === 'succeeded') {
        queryClient.invalidateQueries({ queryKey: studentKeys.lists() })
      }
      return data
    },
  })
}

// ============================================================================
// GENERIC IMPORT (dry run, import, background job, saved mappings)
// ============================================================================

type ImportRows = Omit<GenericStudentImportBody, 'dryRun' | 'background'>

/** Every row's outcome; writes nothing. Refusals are the caller's to show. */
export function usePreviewStudentImport() {
  return useMutation<GenericImportResult, Error, ImportRows>({ mutationFn: previewStudentImport })
}

/** Import now (small files) or queue a background job (large files, or enrolling). */
export function useImportStudents() {
  const queryClient = useQueryClient()
  return useMutation<GenericImportResult | GenericImportJobAck, Error, ImportRows & { background: boolean }>({
    mutationFn: ({ background, ...body }) => (background ? startStudentImport(body) : importStudents(body)),
    onSuccess: (_result, { schoolId }) => {
      queryClient.invalidateQueries({ queryKey: studentKeys.lists() })
      queryClient.invalidateQueries({ queryKey: studentKeys.importJobs(schoolId) })
    },
  })
}

/** A background import job, polled until it ends; the student list reloads then. */
export function useStudentImportJob(schoolId: string, jobId: string | null) {
  const queryClient = useQueryClient()
  const query = useQuery<GenericImportJob, Error>({
    queryKey: studentKeys.importJob(schoolId, jobId ?? ''),
    queryFn: () => getStudentImportJob(jobId as string, schoolId),
    enabled: !!jobId && !!schoolId,
    refetchInterval: (q) => (q.state.data?.status === 'succeeded' || q.state.data?.status === 'failed' ? false : 2000),
    staleTime: 0,
  })
  const ended = query.data?.status === 'succeeded' || query.data?.status === 'failed'
  useEffect(() => {
    if (!ended) return
    queryClient.invalidateQueries({ queryKey: studentKeys.lists() })
    queryClient.invalidateQueries({ queryKey: studentKeys.importJobs(schoolId) })
  }, [ended, queryClient, schoolId])
  return query
}

/** The school's latest import jobs, newest first. */
export function useStudentImportJobs(schoolId: string, limit: number, enabled = true) {
  return useQuery({
    queryKey: [...studentKeys.importJobs(schoolId), 'latest', limit],
    queryFn: () => getStudentImportJobs(schoolId, limit),
    enabled: enabled && !!schoolId,
    staleTime: 30 * 1000,
  })
}

export function useImportMappings(schoolId: string, enabled = true) {
  return useQuery({
    queryKey: studentKeys.importMappings(schoolId),
    queryFn: () => getImportMappings(schoolId),
    enabled: enabled && !!schoolId,
    staleTime: 5 * 60 * 1000,
  })
}

export function useSaveImportMapping(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation<ImportMapping, Error, { source: string; body: SaveImportMappingBody }>({
    mutationFn: ({ source, body }) => saveImportMapping(schoolId, source, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: studentKeys.importMappings(schoolId) }),
  })
}

// ============================================================================
// GUARDIANS: directory, portal link repair, shared contacts
// ============================================================================

export const GUARDIAN_PAGE_SIZE = 50

/** The school's guardian directory, a page at a time. */
export function useGuardianDirectory(schoolId: string, query: Omit<GuardianDirectoryQueryDto, 'cursor' | 'limit'>, enabled = true) {
  return useInfiniteQuery<GuardianDirectoryPageDto, Error>({
    queryKey: studentKeys.guardianDirectory(schoolId, query),
    queryFn: ({ pageParam }) => getGuardianDirectory(schoolId, { ...query, limit: GUARDIAN_PAGE_SIZE, ...(pageParam ? { cursor: pageParam as string } : {}) }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.lastEvaluatedKey : undefined),
    enabled: enabled && !!schoolId,
    staleTime: 60 * 1000,
    retry: false,
  })
}

/** How many guardians match, from the server's total. */
export function useGuardianTotal(schoolId: string, query: Pick<GuardianDirectoryQueryDto, 'linkStatus'>, enabled = true) {
  return useQuery({
    queryKey: [...studentKeys.guardianDirectory(schoolId, query), 'total'],
    queryFn: () => getGuardianDirectory(schoolId, { ...query, limit: 1 }).then((p) => p.total),
    enabled: enabled && !!schoolId,
    staleTime: 60 * 1000,
    retry: false,
  })
}

/** The school's contacts (Ed-Fi Contact), 50 a page; projection rows included. */
export function useContacts(schoolId: string, query: Omit<ContactListQuery, 'cursor' | 'limit'>, enabled = true) {
  return useInfiniteQuery<ContactListPageDto, Error>({
    queryKey: studentKeys.contacts(schoolId, query),
    queryFn: ({ pageParam }) => getContacts(schoolId, { ...query, limit: GUARDIAN_PAGE_SIZE, ...(pageParam ? { cursor: pageParam as string } : {}) }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.lastEvaluatedKey : undefined),
    enabled: enabled && !!schoolId,
    staleTime: 60 * 1000,
    retry: false,
  })
}

/** How many contacts match, from the server's total. */
export function useContactTotal(schoolId: string, query: Pick<ContactListQuery, 'missingPhone' | 'portalLink'>, enabled = true) {
  return useQuery({
    queryKey: [...studentKeys.contacts(schoolId, query), 'total'],
    queryFn: () => getContacts(schoolId, { ...query, limit: 1 }).then((p) => p.total),
    enabled: enabled && !!schoolId,
    staleTime: 60 * 1000,
    retry: false,
  })
}

/** Link (or make and invite) a guardian's portal account, then reload the student. Refusals are the caller's to show. */
export function useRepairGuardianLink() {
  const queryClient = useQueryClient()
  return useMutation<GuardianLinkResultDto, Error, { studentId: string; guardianId: string; schoolId: string }>({
    mutationFn: ({ studentId, guardianId, schoolId }) => repairGuardianLink(studentId, guardianId, schoolId),
    onSettled: (_result, _error, { studentId, schoolId }) => {
      queryClient.invalidateQueries({ queryKey: studentKeys.profile(studentId) })
      queryClient.invalidateQueries({ queryKey: studentKeys.detail(studentId) })
      queryClient.invalidateQueries({ queryKey: studentKeys.guardians(schoolId) })
    },
  })
}

/** Link guardian rows of siblings as one person. Refusals are the caller's to show. */
export function useLinkSharedContact(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation<SharedContact, Error, SharedContactMember[]>({
    mutationFn: (members) => linkSharedContact(schoolId, members),
    onSuccess: (contact) => {
      for (const m of contact.members) queryClient.invalidateQueries({ queryKey: studentKeys.profile(m.studentId) })
      queryClient.invalidateQueries({ queryKey: studentKeys.guardians(schoolId) })
    },
  })
}

// ============================================================================
// GIVE A STUDENT A LOGIN
// ============================================================================

/** Give a student a portal login. Refusals are the caller's to show. */
export function useCreateStudentAccount() {
  const queryClient = useQueryClient()

  return useMutation<StudentLoginResult, Error, { studentId: string; schoolId: string; body: StudentLoginBody }>({
    mutationFn: ({ studentId, schoolId, body }) => createStudentAccount(studentId, schoolId, body),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: studentKeys.profile(variables.studentId) })
      queryClient.invalidateQueries({ queryKey: studentKeys.detail(variables.studentId) })
      queryClient.invalidateQueries({ queryKey: studentKeys.lists() })
    },
  })
}
