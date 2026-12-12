/**
 * Deleting a shift (SET-B7). The server refuses a bell that is the default
 * (`BELL_SCHEDULE_IN_USE`, reason `default`) or that dates from today on
 * still use (reason `calendar_dates`). For the second, the dates are read from
 * the calendar-dates list, cleared in bulk-updates of at most 100 days, and
 * the delete is sent again.
 */
import { useQueryClient } from '@tanstack/react-query'
import { deleteBellSchedule } from '@/services/bell-schedule.service'
import { bulkUpdateCalendarDates, getCalendarDates } from '@/services/calendar.service'
import { REFUSAL_SHOWN } from '@/hooks/useWriteErrorToast'
import { schedulingErrorKey } from '@/lib/scheduling/errors'
import { invalidateAfterBellWrite, invalidateAfterCalendarDateBellWrite } from '@/lib/scheduling/invalidate'

export const CLEAR_CHUNK_DAYS = 100
const PAGE_LIMIT = 400
const MAX_PAGES = 20

export type DeleteRefusal = 'default' | 'calendar_dates'

export function deleteRefusal(err: unknown): DeleteRefusal | null {
  const { key } = schedulingErrorKey(err)
  if (key === 'scheduling:errors.bellInUse.default') return 'default'
  if (key === 'scheduling:errors.bellInUse.calendarDates') return 'calendar_dates'
  return null
}

/** The dates from `from` on that carry this bell, or null when the list can't be read. */
export async function findBellDates(schoolId: string, bellScheduleId: string, from: string): Promise<string[] | null> {
  const found: string[] = []
  let cursor: string | undefined
  try {
    for (let page = 0; page < MAX_PAGES; page++) {
      const res = await getCalendarDates(schoolId, { startDate: from, limit: PAGE_LIMIT, ...(cursor && { cursor }) })
      for (const d of res.items ?? []) {
        const date = d.date.slice(0, 10)
        if (d.bellScheduleId === bellScheduleId && date >= from) found.push(date)
      }
      cursor = res.cursor ?? res.lastEvaluatedKey
      if (!res.hasMore || !cursor) break
    }
  } catch {
    return null
  }
  return [...new Set(found)].sort()
}

export function chunks<T>(items: readonly T[], size = CLEAR_CHUNK_DAYS): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

export function useShiftDelete(schoolId: string) {
  const queryClient = useQueryClient()
  const remove = async (bellScheduleId: string) => {
    await deleteBellSchedule(schoolId, bellScheduleId, REFUSAL_SHOWN)
    await invalidateAfterBellWrite(queryClient, schoolId)
  }
  const clearDates = async (dates: readonly string[]) => {
    try {
      for (const part of chunks(dates)) await bulkUpdateCalendarDates(schoolId, { dates: part, updates: { bellScheduleId: null } }, REFUSAL_SHOWN)
    } finally {
      await invalidateAfterCalendarDateBellWrite(queryClient, schoolId)
    }
  }
  return { remove, clearDates, findDates: (bellScheduleId: string, from: string) => findBellDates(schoolId, bellScheduleId, from) }
}
