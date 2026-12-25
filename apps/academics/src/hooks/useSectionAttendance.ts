/**
 * useSectionAttendance Hooks
 *
 * React Query hooks for section-level attendance CRUD.
 * Query keys include sectionId to ensure proper cache isolation
 * between sections (fixes the cross-section attendance bug).
 */

import {
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { toast } from 'sonner'
import type { BulkSectionAttendanceResponseDto } from '@aibrains/shared-types'
import { showErrorToast } from '../lib/requestIdToast'
import { i18n } from '@edforge/i18n'
import { isCode, isTransientError } from '@edforge/api-client/errors'
import {
  recordSectionAttendance,
  recordBulkSectionAttendance,
  getSectionAttendanceByDate,
  updateSectionAttendance,
  clearSectionAttendance,
  parseApiError,
  type CreateSectionAttendanceParams,
  type BulkSectionAttendanceParams,
  type SectionAttendanceRecord,
  type AttendanceStatus,
} from '../services/academics.service'
import { attendanceKeys } from './useAttendance'
import { sectionsSummaryKeys } from './sectionsSummaryKeys'
import { summarizeByBucket } from '../components/attendance/attendanceStatus'
import { rollRefusalText } from '../lib/progress-steps'

/** A closed classroom refuses every attendance write (409 SECTION_CLOSED), whatever the flag here. */
function closedText(error: unknown): string | null {
  if (isCode(error, 'SECTION_CLOSED')) return String(i18n.t('academics:classrooms.progress.refusal.sectionClosed'))
  if (isCode(error, 'ATTENDANCE_SECTION_NOT_MEETING')) return String(i18n.t('academics:classrooms.progress.refusal.sectionNotMeeting'))
  if (isCode(error, 'ATTENDANCE_VERSION_CONFLICT')) return String(i18n.t('academics:classrooms.progress.refusal.markChanged'))
  return null
}

// ============================================================================
// QUERY KEYS — sectionId is ALWAYS in the key to prevent cross-section leaks
// ============================================================================

export const sectionAttendanceKeys = {
  all: ['section-attendance'] as const,
  records: (sectionId: string, schoolId: string, date: string) =>
    [...sectionAttendanceKeys.all, 'records', sectionId, schoolId, date] as const,
  studentHistory: (studentId: string, sectionId?: string) =>
    [...sectionAttendanceKeys.all, 'student', studentId, sectionId] as const,
}

// ============================================================================
// GET SECTION ATTENDANCE BY DATE
// ============================================================================

export function useSectionAttendanceRecords({
  sectionId,
  schoolId,
  date,
  enabled = true,
}: {
  sectionId: string
  schoolId: string
  date: string
  enabled?: boolean
}) {
  return useQuery<SectionAttendanceRecord[], Error>({
    queryKey: sectionAttendanceKeys.records(sectionId, schoolId, date),
    queryFn: async () => {
      const result = await getSectionAttendanceByDate(sectionId, schoolId, date)
      return result.items
    },
    enabled: enabled && !!sectionId && !!schoolId && !!date,
    staleTime: 30 * 1000,
    refetchOnWindowFocus: true,
  })
}

// ============================================================================
// RECORD SINGLE SECTION ATTENDANCE
// ============================================================================

export function useRecordSectionAttendance() {
  const queryClient = useQueryClient()

  return useMutation<SectionAttendanceRecord, Error, CreateSectionAttendanceParams>({
    mutationFn: (data) => recordSectionAttendance(data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: sectionAttendanceKeys.records(variables.sectionId, variables.schoolId, variables.date),
      })
      // Also invalidate school-level attendance (derivation will update it)
      queryClient.invalidateQueries({
        queryKey: attendanceKeys.all,
      })
      // The Classrooms list reads the day's attendance from the sections summary (NET-1).
      queryClient.invalidateQueries({ queryKey: sectionsSummaryKeys.all })
      queryClient.invalidateQueries({ queryKey: sectionsSummaryKeys.shared })
      toast.success('Attendance recorded')
    },
    onError: (error) => {
      showErrorToast(closedText(error) ?? parseApiError(error).message, error)
    },
  })
}

// ============================================================================
// RECORD BULK SECTION ATTENDANCE
// ============================================================================

/** `quiet` is for a page that says the outcome itself (Take attendance): no saved toast, none for a save it can retry. */
export function useRecordBulkSectionAttendance({ quiet = false }: { quiet?: boolean } = {}) {
  const queryClient = useQueryClient()

  return useMutation<BulkSectionAttendanceResponseDto, Error, BulkSectionAttendanceParams>({
    mutationFn: (data) => recordBulkSectionAttendance(data),
    onSuccess: (result, variables) => {
      // Invalidate this section's records
      queryClient.invalidateQueries({
        queryKey: sectionAttendanceKeys.records(variables.sectionId, variables.schoolId, variables.date),
      })
      // Invalidate school-level attendance (derivation updates it)
      queryClient.invalidateQueries({
        queryKey: attendanceKeys.all,
      })
      // The Classrooms list reads the day's attendance from the sections summary (NET-1).
      queryClient.invalidateQueries({ queryKey: sectionsSummaryKeys.all })
      queryClient.invalidateQueries({ queryKey: sectionsSummaryKeys.shared })
      // F2.T2 — surface the present/absent/excused breakdown the teacher just saved
      // (Story 1: "✓ recorded for 70 students (68 present, 2 absent, 1 excused)").
      // Tardy is attending, but a teacher who just marked someone tardy expects to see it named.
      const b = summarizeByBucket(variables.records.map((r) => r.status))
      const tardy = variables.records.filter((r) => r.status === 'late').length
      const counts = { present: b.present - tardy, late: tardy, absent: b.absent, excused: b.excused }
      // Per-row outcomes (edforge#1659): the roll call names who wasn't saved and why.
      const notSaved = result.outcomes
        ? result.outcomes.filter((o) => !['created', 'updated', 'cleared', 'unchanged'].includes(o.result)).length
        : result.errors.length
      if (notSaved > 0 && result.outcomes) return
      if (notSaved > 0) {
        toast.warning(String(i18n.t('academics:classrooms.toasts.attendancePartly', { ...counts, errors: result.errors.length })))
      } else if (!quiet) {
        toast.success(String(i18n.t('academics:classrooms.toasts.attendanceSaved', { ...counts, count: result.totalProcessed, n: result.totalProcessed })))
      }
    },
    onError: (error, variables) => {
      // A refusal is worded by its kind, never with the server's own message; a dropped connection keeps the save.
      const refused = isTransientError(error) ? parseApiError(error).message : rollRefusalText(error, (key, options) => String(i18n.t(`academics:${key}`, options)))
      if (!quiet || !isTransientError(error)) showErrorToast(closedText(error) ?? refused, error)
      // Revert UI by refetching server state
      queryClient.invalidateQueries({
        queryKey: sectionAttendanceKeys.records(variables.sectionId, variables.schoolId, variables.date),
      })
    },
  })
}

// ============================================================================
// UPDATE SECTION ATTENDANCE
// ============================================================================

export function useUpdateSectionAttendance() {
  const queryClient = useQueryClient()

  return useMutation<
    SectionAttendanceRecord,
    Error,
    {
      date: string
      sectionId: string
      studentId: string
      status: AttendanceStatus
      notes?: string
      excuseReason?: string
      schoolId: string
      expectedVersion?: number
      mutationId?: string
    }
  >({
    mutationFn: ({ date, sectionId, studentId, status, notes, excuseReason, expectedVersion, mutationId, schoolId }) =>
      updateSectionAttendance(date, sectionId, studentId, { status, notes, excuseReason, expectedVersion, mutationId }, schoolId),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: sectionAttendanceKeys.records(variables.sectionId, variables.schoolId, variables.date),
      })
      queryClient.invalidateQueries({
        queryKey: attendanceKeys.all,
      })
      // The Classrooms list reads the day's attendance from the sections summary (NET-1).
      queryClient.invalidateQueries({ queryKey: sectionsSummaryKeys.all })
      queryClient.invalidateQueries({ queryKey: sectionsSummaryKeys.shared })
      toast.success('Attendance updated')
    },
    onError: (error, variables) => {
      const parsed = parseApiError(error)
      const closed = closedText(error)
      if (closed) {
        showErrorToast(closed, error)
      } else if (parsed.statusCode === 409) {
        showErrorToast('Someone else updated this record. Refresh to see their changes.', error)
      } else {
        showErrorToast(parsed.message, error)
      }
      // Revert UI by refetching server state
      queryClient.invalidateQueries({
        queryKey: sectionAttendanceKeys.records(variables.sectionId, variables.schoolId, variables.date),
      })
    },
  })
}

// ============================================================================
// STUDENT SECTION ATTENDANCE HISTORY
// ============================================================================

/** Clears one saved mark; the caller words the outcome and any refusal. */
export function useClearSectionAttendance() {
  const queryClient = useQueryClient()
  return useMutation<void, Error, { date: string; sectionId: string; studentId: string; schoolId: string; expectedVersion?: number; mutationId?: string }>({
    mutationFn: ({ date, sectionId, studentId, schoolId, expectedVersion, mutationId }) => clearSectionAttendance(date, sectionId, studentId, schoolId, { expectedVersion, mutationId }),
    onSettled: (_, __, v) => {
      queryClient.invalidateQueries({ queryKey: sectionAttendanceKeys.records(v.sectionId, v.schoolId, v.date) })
      queryClient.invalidateQueries({ queryKey: attendanceKeys.all })
      queryClient.invalidateQueries({ queryKey: sectionsSummaryKeys.all })
      queryClient.invalidateQueries({ queryKey: sectionsSummaryKeys.shared })
    },
  })
}
