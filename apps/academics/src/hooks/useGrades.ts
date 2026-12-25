/**
 * useGrades Hooks
 *
 * React Query hooks for grading policies, grade recording, and gradebook.
 */

import { i18n } from '@edforge/i18n'
import { policyErrorMessage, isPolicyDefaultConflict } from '../lib/school/policy-errors'
import {
  useQuery,
  useQueries,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  getGradingPolicies,
  createGradingPolicy,
  updateGradingPolicy,
  getSectionGrades,
  getStudentGrades,
  bulkUnfinalizeGrades,
  updateAssessment,
  deleteAssessment,
  type GradingPolicyResponse,
  type CreateGradingPolicyParams,
  type UpdateGradingPolicyParams,
  type SectionGradebookResponse,
  type StudentGradesResponse,
} from '../services/academics.service'
import { requireSchool } from '../lib/school/require-school'
import type { AssessmentChangeResult, AssessmentRef, BulkUnfinalizeBody, BulkUnfinalizeResult, UpdateAssessmentBody } from '../types/wave1'
import { perClassroomGate } from '@edforge/api-client/request-gate'

// ============================================================================
// QUERY KEYS
// ============================================================================

export const gradeKeys = {
  all: ['grades'] as const,
  policies: () => [...gradeKeys.all, 'policies'] as const,
  policyList: (schoolId: string) => [...gradeKeys.policies(), schoolId] as const,
  policy: (policyId: string, schoolId: string) =>
    [...gradeKeys.policies(), policyId, schoolId] as const,
  overview: (schoolId: string, academicYearId: string) =>
    [...gradeKeys.all, 'overview', schoolId, academicYearId] as const,
  sectionGrades: () => [...gradeKeys.all, 'section-grades'] as const,
  sectionGrade: (sectionId: string, params?: { schoolId?: string; termId?: string }) =>
    [...gradeKeys.sectionGrades(), sectionId, params] as const,
  studentGrades: () => [...gradeKeys.all, 'student-grades'] as const,
  studentGrade: (studentId: string, params?: { academicYearId?: string; termId?: string }) =>
    [...gradeKeys.studentGrades(), studentId, params] as const,
}

// ============================================================================
// GRADING POLICIES
// ============================================================================

export function useGradingPolicies(schoolId: string, enabled = true) {
  return useQuery<GradingPolicyResponse[], Error>({
    queryKey: gradeKeys.policyList(schoolId),
    queryFn: () => getGradingPolicies(schoolId),
    enabled: enabled && !!schoolId,
    staleTime: 5 * 60 * 1000,
  })
}

/**
 * The school's default grading policy, which the result Lambda reads at
 * generation time (no per-exam policy until B16). `missing` once the list has
 * loaded with no active default.
 */
export function useDefaultGradingPolicy(schoolId: string, enabled = true) {
  const query = useGradingPolicies(schoolId, enabled)
  const policy = query.data?.find((p) => p.isDefault && p.isActive !== false)
  const scheme: 'letter_gpa' | 'division' = policy?.schemeType === 'division' ? 'division' : 'letter_gpa'
  return { ...query, policy, scheme, missing: query.isSuccess && !policy }
}

const academicsT = (key: string, options?: Record<string, unknown>): string => String(i18n.t(`academics:${key}`, options))

export function useCreateGradingPolicy() {
  const queryClient = useQueryClient()

  return useMutation<GradingPolicyResponse, Error, CreateGradingPolicyParams>({
    mutationFn: (data) => createGradingPolicy(data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: gradeKeys.policyList(variables.schoolId),
      })
      toast.success('Grading policy created successfully')
    },
    onError: (error, variables) => {
      toast.error(policyErrorMessage(error, academicsT))
      if (isPolicyDefaultConflict(error)) queryClient.invalidateQueries({ queryKey: gradeKeys.policyList(variables.schoolId) })
    },
  })
}

export function useUpdateGradingPolicy() {
  const queryClient = useQueryClient()

  return useMutation<
    GradingPolicyResponse,
    Error,
    { policyId: string; schoolId: string; data: UpdateGradingPolicyParams }
  >({
    mutationFn: ({ policyId, schoolId, data }) =>
      updateGradingPolicy(policyId, schoolId, data),
    onSuccess: (result, variables) => {
      queryClient.invalidateQueries({
        queryKey: gradeKeys.policyList(variables.schoolId),
      })
      queryClient.setQueryData(
        gradeKeys.policy(variables.policyId, variables.schoolId),
        result
      )
      toast.success('Grading policy updated successfully')
    },
    onError: (error, variables) => {
      toast.error(policyErrorMessage(error, academicsT))
      if (isPolicyDefaultConflict(error)) queryClient.invalidateQueries({ queryKey: gradeKeys.policyList(variables.schoolId) })
    },
  })
}

// ============================================================================
// SECTION GRADEBOOK
// ============================================================================

export function useSectionGrades(
  sectionId: string,
  params: { schoolId: string; termId?: string },
  enabled = true
) {
  return useQuery<SectionGradebookResponse, Error>({
    queryKey: gradeKeys.sectionGrade(sectionId, params),
    queryFn: () => getSectionGrades(sectionId, params),
    enabled: enabled && !!sectionId && !!params.schoolId,
    staleTime: 60 * 1000,
  })
}

/**
 * Batch-fetch gradebooks for multiple sections (the Gradebook launchpad needs a
 * per-section rollup, and the aggregate overview endpoint stops at course
 * granularity). Mirrors `useBulkSectionRosters` — one query per section via
 * `useQueries`; results are index-aligned to `sectionIds`. Presentation-only
 * derivation (avg / GPA / at-risk / completion) is computed by the caller.
 */
export function useBulkSectionGrades(
  sectionIds: string[],
  params: { schoolId: string; termId?: string },
  enabled = true
) {
  return useQueries({
    queries: sectionIds.map((sectionId) => ({
      queryKey: gradeKeys.sectionGrade(sectionId, params),
      queryFn: ({ signal }) => perClassroomGate(() => getSectionGrades(sectionId, params), signal),
      enabled: enabled && !!sectionId && !!params.schoolId,
      staleTime: 60 * 1000,
    })),
  })
}

// ============================================================================
// STUDENT GRADES
// ============================================================================

export function useStudentGrades(
  studentId: string,
  params?: { schoolId?: string; academicYearId?: string; termId?: string },
  enabled = true
) {
  return useQuery<StudentGradesResponse, Error>({
    queryKey: gradeKeys.studentGrade(studentId, params),
    queryFn: () => getStudentGrades(studentId, { ...params, schoolId: requireSchool(params?.schoolId) }),
    enabled: enabled && !!studentId && !!params?.schoolId,
    staleTime: 2 * 60 * 1000,
  })
}

// ============================================================================
// FINALIZE GRADE
// ============================================================================

/** Reopens a classroom's finalized term; the caller words the outcome and any refusal. */
export function useBulkUnfinalizeGrades() {
  const queryClient = useQueryClient()
  return useMutation<BulkUnfinalizeResult, Error, BulkUnfinalizeBody>({
    mutationFn: (data) => bulkUnfinalizeGrades(data),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: gradeKeys.sectionGrades() })
      queryClient.invalidateQueries({ queryKey: gradeKeys.studentGrades() })
    },
  })
}

export function useUpdateAssessment() {
  const queryClient = useQueryClient()
  return useMutation<AssessmentChangeResult, Error, { assignmentId: string; data: UpdateAssessmentBody }>({
    mutationFn: ({ assignmentId, data }) => updateAssessment(assignmentId, data),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: gradeKeys.sectionGrades() })
      queryClient.invalidateQueries({ queryKey: gradeKeys.studentGrades() })
    },
  })
}

export function useDeleteAssessment() {
  const queryClient = useQueryClient()
  return useMutation<AssessmentChangeResult, Error, { assignmentId: string; ref: AssessmentRef }>({
    mutationFn: ({ assignmentId, ref }) => deleteAssessment(assignmentId, ref),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: gradeKeys.sectionGrades() })
      queryClient.invalidateQueries({ queryKey: gradeKeys.studentGrades() })
    },
  })
}
