/**
 * useCourses Hooks
 *
 * React Query hooks for course catalog data fetching.
 * Follows the same pattern as useStudents.ts.
 */

import { i18n } from '@edforge/i18n'
import { useEffect } from 'react'
import {
  useQuery,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  getCourses,
  getCourse,
  createCourse,
  updateCourse,
  deleteCourse,
  parseApiError,
  type CourseResponseDto,
  type CourseListResponseDto,
  type CreateCourseDto,
} from '../services/academics.service'
import type { CourseListFilter, CourseWave1, UpdateCourseBody } from '../types/wave1'
import { courseRefusalText } from '../lib/course-rule-messages'
import { standardsRefusalText } from '../lib/standards-refusals'

const translate = (key: string, values?: Record<string, unknown>) => String(i18n.t(`academics:${key}`, values))

// ============================================================================
// QUERY KEYS
// ============================================================================

export const courseKeys = {
  all: ['courses'] as const,
  lists: () => [...courseKeys.all, 'list'] as const,
  list: (filters: Partial<CourseListFilter>) => [...courseKeys.lists(), filters] as const,
  details: () => [...courseKeys.all, 'detail'] as const,
  detail: (id: string) => [...courseKeys.details(), id] as const,
}

// ============================================================================
// LIST COURSES (INFINITE QUERY)
// ============================================================================

interface UseCoursesOptions {
  schoolId: string
  filters?: Omit<CourseListFilter, 'schoolId'>
  limit?: number
  enabled?: boolean
}

/**
 * Hook to fetch paginated list of courses
 * Uses infinite query for "Load More" pagination
 */
export function useCourses({
  schoolId,
  filters = {},
  limit = 50,
  enabled = true,
}: UseCoursesOptions) {
  return useInfiniteQuery<CourseListResponseDto, Error>({
    queryKey: courseKeys.list({ schoolId, ...filters }),
    queryFn: async ({ pageParam }) => {
      return getCourses({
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
 * Every course in the school matching `filters` (archived ones are left out
 * unless asked for), loading page after page, with the server's count of them
 * (`total`, undefined when the server could not count).
 */
export function useAllSchoolCourses(
  schoolId: string,
  filters: Omit<CourseListFilter, 'schoolId'> = {},
  enabled = true,
): { courses: CourseWave1[]; total: number | undefined; isLoading: boolean; isError: boolean; retry: () => void } {
  const query = useCourses({ schoolId, filters, limit: 200, enabled })
  const { hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = query
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])
  return {
    courses: flattenCoursePages(query.data),
    total: getCourseTotalFromPages(query.data),
    isLoading: query.isLoading || !!hasNextPage,
    isError: query.isError,
    retry: () => void refetch(),
  }
}

/**
 * The server's count of the school's courses matching `filters`: one row is
 * read, and the first page carries the count. Null when the server could not count.
 */
export function useCourseTotal(schoolId: string, filters: Omit<CourseListFilter, 'schoolId'> = {}) {
  return useQuery<number | null, Error>({
    queryKey: [...courseKeys.lists(), 'total', { schoolId, ...filters }],
    queryFn: async () => (await getCourses({ schoolId, ...filters, limit: 1 })).total ?? null,
    enabled: !!schoolId,
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

/**
 * Helper to flatten paginated course data
 */
export function flattenCoursePages(
  data: InfiniteData<CourseListResponseDto> | undefined
): CourseResponseDto[] {
  if (!data) return []
  return data.pages.flatMap((page) => page.items)
}

/**
 * Helper to get total course count from pages
 */
export function getCourseTotalFromPages(
  data: InfiniteData<CourseListResponseDto> | undefined
): number | undefined {
  if (!data || data.pages.length === 0) return undefined
  return data.pages[0].total
}

// ============================================================================
// GET SINGLE COURSE
// ============================================================================

interface UseCourseOptions {
  courseId: string
  schoolId: string
  enabled?: boolean
}

/**
 * Hook to fetch a single course by ID
 */
export function useCourse({ courseId, schoolId, enabled = true }: UseCourseOptions) {
  return useQuery<CourseResponseDto, Error>({
    queryKey: courseKeys.detail(courseId),
    queryFn: () => getCourse(courseId, schoolId),
    enabled: enabled && !!courseId && !!schoolId,
    staleTime: 5 * 60 * 1000,
  })
}

// ============================================================================
// CREATE COURSE
// ============================================================================

/**
 * Hook to create a new course
 */
export function useCreateCourse() {
  const queryClient = useQueryClient()

  return useMutation<CourseResponseDto, Error, CreateCourseDto>({
    mutationFn: (data) => createCourse(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: courseKeys.lists() })
      toast.success('Course created successfully')
    },
    onError: (error) => {
      toast.error(courseRefusalText(error, translate) ?? standardsRefusalText(error, translate) ?? parseApiError(error).message)
    },
  })
}

// ============================================================================
// UPDATE COURSE
// ============================================================================

/**
 * Hook to update a course
 */
export function useUpdateCourse() {
  const queryClient = useQueryClient()

  return useMutation<
    CourseResponseDto,
    Error,
    { courseId: string; schoolId: string; data: UpdateCourseBody }
  >({
    mutationFn: ({ courseId, schoolId, data }) =>
      updateCourse(courseId, schoolId, data),
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: courseKeys.lists() })
      queryClient.setQueryData(courseKeys.detail(variables.courseId), data)
      toast.success('Course updated successfully')
    },
    onError: (error) => {
      toast.error(courseRefusalText(error, translate) ?? standardsRefusalText(error, translate) ?? parseApiError(error).message)
    },
  })
}

// ============================================================================
// MAKE ACTIVE / INACTIVE
// ============================================================================

export interface CourseStatusResult {
  done: string[]
  failed: Array<{ courseId: string; error: unknown }>
}

/**
 * Makes courses active or inactive, one PATCH each, and reports each outcome.
 * The server refuses to make a course with active classrooms inactive
 * (COURSE_HAS_ACTIVE_SECTIONS); the caller words each failure.
 */
export function useSetCoursesActive() {
  const queryClient = useQueryClient()

  return useMutation<CourseStatusResult, Error, { schoolId: string; courseIds: string[]; isActive: boolean }>({
    mutationFn: async ({ schoolId, courseIds, isActive }) => {
      const result: CourseStatusResult = { done: [], failed: [] }
      for (const courseId of courseIds) {
        try {
          const saved = await updateCourse(courseId, schoolId, { isActive })
          queryClient.setQueryData(courseKeys.detail(courseId), saved)
          result.done.push(courseId)
        } catch (error) {
          result.failed.push({ courseId, error })
        }
      }
      return result
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: courseKeys.lists() }),
  })
}

// ============================================================================
// ARCHIVE / UNARCHIVE
// ============================================================================

/**
 * Archives or unarchives one course: PATCH { archived }. The server refuses
 * while acadCourseArchive is off (COURSE_ARCHIVE_NOT_ENABLED) and archiving a
 * course with active classrooms (COURSE_HAS_ACTIVE_SECTIONS); the caller words it.
 */
export function useSetCourseArchived() {
  const queryClient = useQueryClient()

  return useMutation<CourseResponseDto, Error, { courseId: string; schoolId: string; archived: boolean }>({
    mutationFn: ({ courseId, schoolId, archived }) => updateCourse(courseId, schoolId, { archived }),
    onSuccess: (saved, { courseId }) => queryClient.setQueryData(courseKeys.detail(courseId), saved),
    onSettled: () => queryClient.invalidateQueries({ queryKey: courseKeys.lists() }),
  })
}

// ============================================================================
// DELETE (DEACTIVATE) COURSE
// ============================================================================

/**
 * Hook to delete/deactivate a course
 */
export function useDeleteCourse() {
  const queryClient = useQueryClient()

  return useMutation<void, Error, { courseId: string; schoolId: string }>({
    mutationFn: ({ courseId, schoolId }) => deleteCourse(courseId, schoolId),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: courseKeys.lists() })
      queryClient.removeQueries({ queryKey: courseKeys.detail(variables.courseId) })
      toast.success('Course deactivated successfully')
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      toast.error(parsed.message)
    },
  })
}
