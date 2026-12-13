import { useMutation, useQueryClient } from '@tanstack/react-query'
import { bulkUpdateCalendarDates } from '@/services/calendar.service'
import { REFUSAL_SHOWN } from '@/hooks/useWriteErrorToast'
import { invalidateAfterCalendarDateBellWrite } from '@/lib/scheduling/invalidate'
import type { BellScheduleResponseDto } from '@edforge/types/scheduling'

export const MAX_RANGE_DAYS = 100

export interface ApplyBellToDates {
  from: string
  to: string
  /** `null` clears the dates' own bell, so each day's usual bell applies again. */
  bellScheduleId: string | null
}

/** Inclusive day count between two ISO dates, or 0 when either is missing or the range runs backwards. */
export function rangeDays(from: string, to: string): number {
  if (!from || !to) return 0
  const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000
  return Number.isFinite(days) && days >= 0 ? Math.round(days) + 1 : 0
}

/** Active, and in effect on every day of the range. */
export function bellCoversRange(bell: BellScheduleResponseDto, from: string, to: string): boolean {
  return bell.isActive && bell.effectiveDate <= from && (!bell.endDate || bell.endDate >= to)
}

export function useApplyBellToDates(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ from, to, bellScheduleId }: ApplyBellToDates) =>
      bulkUpdateCalendarDates(schoolId, { from, to, updates: { bellScheduleId } }, REFUSAL_SHOWN),
    onSuccess: () => invalidateAfterCalendarDateBellWrite(queryClient, schoolId),
  })
}
