/**
 * Saving a day's staff attendance, one way on every screen (W2-E2 part 2,
 * S3-17): the register goes up with the version of the day it was read at.
 * A stale save (someone else saved the day since: 409
 * STAFF_ATTENDANCE_VERSION_CONFLICT) says so and reads the day again, so the
 * screen shows their register; any other refusal shows the server's message.
 * The caller decides what follows a save (close a sheet, go back to the day
 * list) from the result.
 */
import { toast } from 'sonner'
import { showErrorToast } from '../lib/requestIdToast'
import { useTranslation } from '@edforge/i18n'
import { useSchoolDate } from '@edforge/date-utils'
import { isUnansweredWrite, readApiError } from '@edforge/api-client/errors'
import { parseApiError } from '../services/people.service'
import type { StaffAttendanceDayDto } from '@aibrains/shared-types'
import { STAFF_ATTENDANCE_VERSION_CONFLICT, toEntries, type RegisterLine } from '../lib/people'
import { useMarkStaffAttendance } from './usePeopleData'

export type SaveDayResult = 'saved' | 'conflict' | 'failed'

/** A stale save: the day was saved by someone else after it was read. */
export function isAttendanceConflict(err: unknown): boolean {
  return readApiError(err).status === 409 && parseApiError(err).code === STAFF_ATTENDANCE_VERSION_CONFLICT
}

export function useSaveStaffDay(schoolId: string | null | undefined, date: string, savedDay: StaffAttendanceDayDto | undefined, reread: () => unknown) {
  const { t } = useTranslation('people')
  const { format } = useSchoolDate()
  const mark = useMarkStaffAttendance(schoolId ?? '')

  const save = async (lines: readonly RegisterLine[]): Promise<SaveDayResult> => {
    try {
      // 0 where nothing was stored when read: a day saved since is refused, not overwritten.
      await mark.mutateAsync({ date, entries: toEntries(lines), expectedVersion: savedDay?.version ?? 0 })
      toast.success(t('attendance.saved', { date: format(date, 'medium') }))
      return 'saved'
    } catch (err) {
      if (isAttendanceConflict(err)) {
        showErrorToast(t('attendance.conflict'), err)
        void reread()
        return 'conflict'
      }
      showErrorToast(isUnansweredWrite(err) ? t('common:unanswered') : parseApiError(err).message, err)
      return 'failed'
    }
  }

  return { save, saving: mark.isPending }
}
