import { formatSchoolDate, weekdayName } from '@edforge/date-utils'
import type { StudentLeave } from '@edforge/api-client/school-life'
import type { StatusWordTone } from '@edforge/ui'

type T = (key: string, options?: Record<string, unknown>) => string

/** The status a family reads: a word always, colour only by role (C-1, C-3). */
export function leaveStatusWord(leave: Pick<StudentLeave, 'status'>, t: T): { tone: StatusWordTone; label: string } {
  switch (leave.status) {
    case 'pending':
      return { tone: 'warning', label: t('leave.status.pending') }
    case 'approved':
      return { tone: 'success', label: t('leave.status.approved') }
    case 'rejected':
      return { tone: 'neutral', label: t('leave.status.rejected') }
    default:
      return { tone: 'neutral', label: t('leave.status.cancelled') }
  }
}

/** "Friday 10 Poush": the weekday and the day in the school's calendar, no year. */
export function shortDay(iso: string, language: string): string {
  return `${weekdayName(new Date(`${iso}T00:00:00Z`).getUTCDay(), language)} ${formatSchoolDate(iso, 'monthDay', { language })}`
}
