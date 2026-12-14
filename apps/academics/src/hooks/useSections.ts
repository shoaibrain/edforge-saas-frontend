/**
 * useSections Hooks
 *
 * React Query hooks for section CRUD and roster management.
 * Follows the same pattern as useCourses.ts.
 */

import { useEffect, useMemo } from 'react'
import { i18n } from '@edforge/i18n'
import {
  useQuery,
  useQueries,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query'
import { toast } from 'sonner'
import { showErrorToast } from '../lib/requestIdToast'
import {
  getSections,
  getSection,
  createSection,
  createSectionsByGrade,
  type BulkSectionsBody,
  type BulkSectionsResult,
  updateSection,
  deleteSection,
  getSectionRoster,
  getSectionsSummary,
  getStudentSections,
  enrollStudentInSection,
  removeStudentFromSection,
  getSectionEligibleStudents,
  enrollStudentsInSection,
  moveSectionStudent,
  getSectionRosterPdf,
  setSectionRollNumbers,
  closeSection,
  reopenSection,
  parseApiError,
  type SectionFilterDto,
  type SectionResponseDto,
  type SectionListResponseDto,
  type SectionRosterResponseDto,
  type StudentSectionResponseDto,
} from '../services/academics.service'
import {
  SECTION_BATCH_ENROLL_MAX,
  type CloseSectionBody,
  type CloseSectionResponse,
  type CreateSectionBody,
  type MoveSectionStudentBody,
  type RollNumberItem,
  type RosterStudentWave1,
  type SectionBatchEnrollResponse,
  type SectionMoveResponse,
  type SectionRosterPdfQuery,
  type SectionWave1,
  type UpdateSectionBody,
} from '../types/wave1'
import { saveFile } from '../lib/download'
import { perClassroomGate } from '@edforge/api-client/request-gate'
import type { SectionsSummaryQueryDto } from '@aibrains/shared-types'
import { sectionsSummaryKeys } from './sectionsSummaryKeys'

// ============================================================================
// QUERY KEYS
// ============================================================================

export const sectionKeys = {
  all: ['sections'] as const,
  lists: () => [...sectionKeys.all, 'list'] as const,
  list: (filters: Partial<SectionFilterDto>) => [...sectionKeys.lists(), filters] as const,
  details: () => [...sectionKeys.all, 'detail'] as const,
  detail: (id: string) => [...sectionKeys.details(), id] as const,
  rosters: () => [...sectionKeys.all, 'roster'] as const,
  /** A dated roster sits under the classroom's key, so invalidating the classroom covers every date. */
  roster: (id: string, date?: string) => (date ? ([...sectionKeys.rosters(), id, date] as const) : ([...sectionKeys.rosters(), id] as const)),
  eligible: (id: string) => [...sectionKeys.all, 'eligible', id] as const,
  forStudent: (studentId: string, academicYearId: string) => [...sectionKeys.all, 'student', studentId, academicYearId] as const,
  summaries: () => sectionsSummaryKeys.all,
  summary: (query: SectionsSummaryQueryDto) => sectionsSummaryKeys.query(query),
}

// ============================================================================
// LIST SECTIONS (INFINITE QUERY)
// ============================================================================

interface UseSectionsOptions {
  schoolId: string
  filters?: Omit<SectionFilterDto, 'schoolId'>
  limit?: number
  enabled?: boolean
}

/**
 * Hook to fetch paginated list of sections
 */
export function useSections({
  schoolId,
  filters = {},
  limit = 50,
  enabled = true,
}: UseSectionsOptions) {
  return useInfiniteQuery<SectionListResponseDto, Error>({
    queryKey: sectionKeys.list({ schoolId, ...filters }),
    queryFn: async ({ pageParam }) => {
      return getSections({
        schoolId,
        ...filters,
        limit,
        cursor: pageParam as string | undefined,
      })
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => {
      return lastPage.hasMore ? lastPage.lastEvaluatedKey : undefined
    },
    enabled: enabled && !!schoolId,
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

/**
 * Every live classroom of a school in one academic year, all pages. The
 * classroom form reads it for identifier, clash and load checks.
 */
export function useAllSchoolSections(
  schoolId: string,
  academicYearId: string | undefined,
): { sections: SectionResponseDto[]; isLoading: boolean; isError: boolean; retry: () => void } {
  // The same read as the Classrooms list's (no isActive filter, D1 in #779 QA), so a page using
  // both makes one request; inactive classrooms are dropped here.
  const query = useSections({
    schoolId,
    filters: { academicYearId },
    limit: 200,
    enabled: !!academicYearId,
  })
  const { hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = query
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])
  const sections = useMemo(() => flattenSectionPages(query.data).filter((s) => s.isActive !== false), [query.data])
  return { sections, isLoading: query.isLoading || !!hasNextPage, isError: query.isError, retry: () => void refetch() }
}

/**
 * Helper to flatten paginated section data
 */
export function flattenSectionPages(
  data: InfiniteData<SectionListResponseDto> | undefined
): SectionResponseDto[] {
  if (!data) return []
  return data.pages.flatMap((page) => page.items)
}

/**
 * Helper to get total section count from pages
 */
export function getSectionTotalFromPages(
  data: InfiniteData<SectionListResponseDto> | undefined
): number | undefined {
  if (!data || data.pages.length === 0) return undefined
  return data.pages[0].total
}

// ============================================================================
// GET SINGLE SECTION
// ============================================================================

interface UseSectionOptions {
  sectionId: string
  schoolId: string
  enabled?: boolean
  /** Shown while the section loads, e.g. the row a list already holds (phone spike SH-5). Never cached as the detail. */
  placeholderData?: SectionWave1
}

/**
 * Hook to fetch a single section by ID
 */
export function useSection({ sectionId, schoolId, enabled = true, placeholderData }: UseSectionOptions) {
  return useQuery<SectionWave1, Error>({
    queryKey: sectionKeys.detail(sectionId),
    queryFn: () => getSection(sectionId, schoolId),
    enabled: enabled && !!sectionId && !!schoolId,
    staleTime: 5 * 60 * 1000,
    placeholderData,
  })
}

// ============================================================================
// SECTION ROSTER
// ============================================================================

interface UseSectionRosterOptions {
  sectionId: string
  schoolId: string
  /** The roster as of this day (YYYY-MM-DD): who was in the classroom then, not today. */
  date?: string
  enabled?: boolean
}

/**
 * Hook to fetch section roster (enrolled students)
 */
export function useSectionRoster({
  sectionId,
  schoolId,
  date,
  enabled = true,
}: UseSectionRosterOptions) {
  return useQuery<SectionRosterResponseDto, Error>({
    queryKey: sectionKeys.roster(sectionId, date),
    queryFn: () => getSectionRoster(sectionId, schoolId, date),
    enabled: enabled && !!sectionId && !!schoolId,
    staleTime: 2 * 60 * 1000,
  })
}

/** The classrooms a student is in this academic year. */
export function useStudentSections({
  studentId,
  schoolId,
  academicYearId,
  enabled = true,
}: {
  studentId: string
  schoolId: string
  academicYearId: string
  enabled?: boolean
}) {
  return useQuery<StudentSectionResponseDto[], Error>({
    queryKey: sectionKeys.forStudent(studentId, academicYearId),
    queryFn: () => getStudentSections(studentId, schoolId, academicYearId),
    enabled: enabled && !!studentId && !!schoolId && !!academicYearId,
    staleTime: 2 * 60 * 1000,
  })
}

// ============================================================================
// CREATE SECTION
// ============================================================================

export function useCreateSection() {
  const queryClient = useQueryClient()

  return useMutation<SectionResponseDto, Error, CreateSectionBody>({
    mutationFn: (data) => createSection(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: sectionKeys.lists() })
      toast.success(String(i18n.t('academics:classrooms.toasts.created')))
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      showErrorToast(parsed.message, error)
    },
  })
}

/** A grade's sections A, B, C... in one call; the caller reports the result (created and already there). */
export function useCreateSectionsByGrade() {
  const queryClient = useQueryClient()
  return useMutation<BulkSectionsResult, Error, BulkSectionsBody>({
    mutationFn: (data) => createSectionsByGrade(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: sectionKeys.lists() })
    },
  })
}

// ============================================================================
// UPDATE SECTION
// ============================================================================

export function useUpdateSection() {
  const queryClient = useQueryClient()

  return useMutation<
    SectionResponseDto,
    Error,
    { sectionId: string; schoolId: string; data: UpdateSectionBody }
  >({
    mutationFn: ({ sectionId, schoolId, data }) =>
      updateSection(sectionId, schoolId, data),
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: sectionKeys.lists() })
      queryClient.setQueryData(sectionKeys.detail(variables.sectionId), data)
      toast.success('Section updated successfully')
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      showErrorToast(parsed.message, error)
    },
  })
}

// ============================================================================
// DELETE (DEACTIVATE) SECTION
// ============================================================================

export function useDeleteSection() {
  const queryClient = useQueryClient()

  return useMutation<void, Error, { sectionId: string; schoolId: string }>({
    mutationFn: ({ sectionId, schoolId }) => deleteSection(sectionId, schoolId),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: sectionKeys.lists() })
      queryClient.removeQueries({ queryKey: sectionKeys.detail(variables.sectionId) })
      toast.success('Classroom deleted')
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      showErrorToast(parsed.message, error)
    },
  })
}

// ============================================================================
// CLOSE / REOPEN SECTION
// ============================================================================

/**
 * Closes a classroom. Students move to other classrooms, so every section
 * read is refreshed, whatever the outcome: a refused close can stop part-way.
 */
export function useCloseSection() {
  const queryClient = useQueryClient()

  return useMutation<CloseSectionResponse, Error, { sectionId: string; schoolId: string; body: CloseSectionBody }>({
    mutationFn: ({ sectionId, schoolId, body }) => closeSection(sectionId, schoolId, body),
    onSuccess: (result, { sectionId }) => queryClient.setQueryData(sectionKeys.detail(sectionId), result.section),
    onSettled: () => queryClient.invalidateQueries({ queryKey: sectionKeys.all }),
  })
}

export function useReopenSection() {
  const queryClient = useQueryClient()

  return useMutation<SectionWave1, Error, { sectionId: string; schoolId: string }>({
    mutationFn: ({ sectionId, schoolId }) => reopenSection(sectionId, schoolId),
    onSuccess: (section, { sectionId }) => queryClient.setQueryData(sectionKeys.detail(sectionId), section),
    onSettled: () => queryClient.invalidateQueries({ queryKey: sectionKeys.all }),
  })
}

// ============================================================================
// ENROLL STUDENT IN SECTION
// ============================================================================

export function useEnrollStudent() {
  const queryClient = useQueryClient()

  return useMutation<
    void,
    Error,
    { sectionId: string; schoolId: string; studentId: string }
  >({
    mutationFn: ({ sectionId, schoolId, studentId }) =>
      enrollStudentInSection(sectionId, schoolId, studentId),
    onSuccess: (_, variables) => {
      void invalidateRoster(queryClient, variables.sectionId)
      queryClient.invalidateQueries({
        queryKey: sectionKeys.detail(variables.sectionId),
      })
      queryClient.invalidateQueries({ queryKey: sectionKeys.lists() })
      // A student's classrooms show in the student list and profile.
      queryClient.invalidateQueries({ queryKey: ['students'] })
    },
    // Callers report the outcome: they add students one at a time and summarise.
  })
}

// ============================================================================
// WHO CAN JOIN, BATCH ENROLL, MOVE
// ============================================================================

/** The year's students in the course's grades who are not in the classroom, with why the rest can't join. */
export function useEligibleStudents(sectionId: string, schoolId: string) {
  return useQuery({
    queryKey: sectionKeys.eligible(sectionId),
    queryFn: () => getSectionEligibleStudents(sectionId, schoolId),
    enabled: !!sectionId && !!schoolId,
    staleTime: 60 * 1000,
    retry: false,
  })
}

/**
 * The roster read lags a write, so a roster refetched right after one can come
 * back without the change. It is marked stale again once that refetch lands,
 * and the next reader (the Students list's classroom counts) reads it afresh.
 */
async function invalidateRoster(queryClient: QueryClient, sectionId: string) {
  await queryClient.invalidateQueries({ queryKey: sectionKeys.roster(sectionId) })
  await queryClient.invalidateQueries({ queryKey: sectionKeys.roster(sectionId), refetchType: 'none' })
}

function useInvalidateRosters() {
  const queryClient = useQueryClient()
  return (sectionIds: string[]) =>
    Promise.all([
      ...sectionIds.flatMap((id) => [
        invalidateRoster(queryClient, id),
        queryClient.invalidateQueries({ queryKey: sectionKeys.detail(id) }),
        queryClient.invalidateQueries({ queryKey: sectionKeys.eligible(id) }),
      ]),
      queryClient.invalidateQueries({ queryKey: sectionKeys.lists() }),
      queryClient.invalidateQueries({ queryKey: ['students'] }),
    ])
}

/** Enrolls in requests of at most 100; each student is enrolled or refused on its own. Callers report the outcome. */
export function useEnrollSectionStudents() {
  const invalidate = useInvalidateRosters()
  return useMutation<SectionBatchEnrollResponse['results'], Error, { sectionId: string; schoolId: string; studentIds: string[] }>({
    mutationFn: async ({ sectionId, schoolId, studentIds }) => {
      const results: SectionBatchEnrollResponse['results'] = []
      for (let i = 0; i < studentIds.length; i += SECTION_BATCH_ENROLL_MAX) {
        const res = await enrollStudentsInSection(sectionId, schoolId, studentIds.slice(i, i + SECTION_BATCH_ENROLL_MAX))
        results.push(...res.results)
      }
      return results
    },
    onSettled: (_data, _err, { sectionId }) => invalidate([sectionId]),
  })
}

/** Callers report the outcome. */
export function useMoveSectionStudent() {
  const invalidate = useInvalidateRosters()
  return useMutation<
    SectionMoveResponse,
    Error,
    { fromSectionId: string; studentId: string; schoolId: string; body: MoveSectionStudentBody }
  >({
    mutationFn: ({ fromSectionId, studentId, schoolId, body }) => moveSectionStudent(fromSectionId, studentId, schoolId, body),
    onSettled: (_data, _err, { fromSectionId, body }) => invalidate([fromSectionId, body.toSectionId]),
  })
}

/**
 * Saves roll numbers request by request, in the order given, writing each
 * saved request into the cached roster (the roster read lags a write). A
 * refusal stops the rest; callers report it.
 */
export function useSaveRollNumbers() {
  const queryClient = useQueryClient()
  return useMutation<void, Error, { sectionId: string; schoolId: string; batches: RollNumberItem[][] }>({
    mutationFn: async ({ sectionId, schoolId, batches }) => {
      for (const items of batches) {
        const saved = await setSectionRollNumbers(sectionId, schoolId, items)
        const rolls = new Map(saved.items.map((i) => [i.studentId, i.rollNumber]))
        queryClient.setQueriesData<SectionRosterResponseDto>({ queryKey: sectionKeys.roster(sectionId) }, (roster) =>
          roster && {
            ...roster,
            students: roster.students.map((s): RosterStudentWave1 =>
              rolls.has(s.studentId) ? { ...s, rollNumber: rolls.get(s.studentId) ?? undefined } : s,
            ),
          },
        )
      }
    },
  })
}

/** Fetches the class list PDF and saves it. Callers report a failure. */
export function useDownloadRosterPdf() {
  return useMutation<void, Error, { sectionId: string; schoolId: string; query: SectionRosterPdfQuery; fileName: string }>({
    mutationFn: async ({ sectionId, schoolId, query, fileName }) => {
      const pdf = await getSectionRosterPdf(sectionId, schoolId, query)
      // An explicit type, so every browser keeps the .pdf name on save.
      saveFile(new Blob([pdf], { type: 'application/pdf' }), fileName)
    },
  })
}

// ============================================================================
// REMOVE STUDENT FROM SECTION
// ============================================================================

export function useRemoveStudent() {
  const queryClient = useQueryClient()

  return useMutation<
    void,
    Error,
    { sectionId: string; schoolId: string; studentId: string }
  >({
    mutationFn: ({ sectionId, schoolId, studentId }) =>
      removeStudentFromSection(sectionId, schoolId, studentId),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: sectionKeys.roster(variables.sectionId),
      })
      queryClient.invalidateQueries({
        queryKey: sectionKeys.detail(variables.sectionId),
      })
      queryClient.invalidateQueries({ queryKey: sectionKeys.lists() })
      toast.success('Student removed from section')
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      showErrorToast(parsed.message, error)
    },
  })
}

// ============================================================================
// BULK SECTION ROSTERS (Sprint 5)
// ============================================================================

/**
 * Batch fetch rosters for multiple sections (for bulk rostering matrix)
 */
/**
 * NET-1 (#752): the school's classrooms with their student count, the day's
 * attendance and the term's gradebook figures, in one read. The Classrooms
 * list uses it in place of a roster, a gradebook and a day's records per
 * classroom. Attendance writes invalidate it (`sectionsSummaryKeys.all`).
 */
export function useSectionsSummary(query: SectionsSummaryQueryDto, enabled = true) {
  return useQuery({
    queryKey: sectionKeys.summary(query),
    queryFn: ({ signal }) => getSectionsSummary(query, signal),
    enabled: enabled && !!query.schoolId,
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
  })
}

export function useBulkSectionRosters(sectionIds: string[], schoolId: string) {
  return useQueries({
    queries: sectionIds.map(sectionId => ({
      queryKey: sectionKeys.roster(sectionId),
      queryFn: ({ signal }) => perClassroomGate(() => getSectionRoster(sectionId, schoolId), signal),
      enabled: !!schoolId && !!sectionId,
      staleTime: 2 * 60 * 1000,
    })),
  })
}
