/**
 * The year's status from the planner header (S5-07, W1-F3, P-8 "Open
 * 2084"), moved from the academics remote's old year page: opening a year is
 * PUT …/academic-years/:yid/status { status: 'active' } and the server
 * enforces the transition. When it refuses, the person may open it anyway
 * with a reason ({ override: true, overrideReason }). The open year then
 * becomes the current one (PUT …/set-current), so every module reads it;
 * the shared current-year entry is refreshed after set-current.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { isRefusal, readApiError, retrySingleHolder } from '@edforge/api-client'
import { currentAcademicYearKey } from '@edforge/api-client/school-reads'
import { tenantService } from '@/services/tenant.service'
import { REFUSAL_SHOWN } from '@/hooks/useWriteErrorToast'
import type { PlanYear } from './plan'

/** A reason the server keeps with an override: long enough to say why. */
export const OVERRIDE_REASON_MIN = 10

export const yearsKey = (schoolId: string) => ['academicYears', schoolId] as const

/** The body that opens a year; with a reason, it overrides the server's transition rule. */
export function openYearBody(reason?: string): { status: 'active'; override?: true; overrideReason?: string } {
  const why = reason?.trim()
  return why ? { status: 'active', override: true, overrideReason: why } : { status: 'active' }
}

/** A refusal the person can override with a reason: the transition rule, not their role or a broken request. */
export function canOverride(err: unknown): boolean {
  if (isRefusal(err)) return false
  const status = readApiError(err).status
  return status === 409 || status === 422 || status === 400
}

/** "OPEN 2084", typed in any case. */
export function confirmMatches(typed: string, phrase: string): boolean {
  return typed.trim().replace(/\s+/g, ' ').toUpperCase() === phrase.toUpperCase()
}

export class SetCurrentError extends Error {
  constructor(readonly failure: unknown) {
    super('set-current failed')
  }
}

export function useYearStatus(schoolId: string) {
  const queryClient = useQueryClient()
  const settleYears = () => void queryClient.invalidateQueries({ queryKey: yearsKey(schoolId) })
  const settleCurrent = () => void queryClient.invalidateQueries({ queryKey: currentAcademicYearKey(schoolId) })
  const setCurrent = async (yearId: string) => {
    try {
      await retrySingleHolder(() => tenantService.setCurrentAcademicYear(schoolId, yearId, REFUSAL_SHOWN))
    } catch (failure) {
      throw new SetCurrentError(failure)
    } finally {
      settleCurrent()
    }
  }
  const open = useMutation({
    mutationFn: async ({ year, reason }: { year: PlanYear; reason?: string }) => {
      await tenantService.updateAcademicYearStatus(schoolId, year.id, openYearBody(reason), REFUSAL_SHOWN)
      if (!year.isCurrent) await setCurrent(year.id)
    },
    onSettled: settleYears,
  })
  const makeCurrent = useMutation({
    mutationFn: (year: PlanYear) => setCurrent(year.id),
    onSettled: settleYears,
  })
  return { open, makeCurrent }
}
