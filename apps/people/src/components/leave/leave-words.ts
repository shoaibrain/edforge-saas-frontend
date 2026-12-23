/** A request's dates and type in the school's words, for the leave sheet, the month and the Decide panel. */
import { useTranslation } from '@edforge/i18n'
import { useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { isHalfDay, leaveTypeKey, type LeaveRow } from '../../lib/people'

export function useLeaveRange() {
  const { format, formatRange } = useSchoolDate()
  return (a: string, b: string, o?: { calendar: 'gregorian' }) => (a.slice(0, 10) === b.slice(0, 10) ? format(a, 'monthDay', o) : formatRange(a, b, 'monthDay', o))
}

export function useLeaveTypeWord() {
  const { t } = useTranslation('people')
  const archetype = useTenantContext().archetype ?? null
  return (row: Pick<LeaveRow, 'leave'>) => {
    const type = t(leaveTypeKey(row.leave.leaveType, archetype))
    return isHalfDay(row.leave.durationType) ? t('today.halfDay', { what: type }) : type
  }
}
