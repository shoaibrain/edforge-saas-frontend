/** A request's dates, type, length and age in the school's words, for the Leave place. */
import { useTranslation } from '@edforge/i18n'
import { localDigits, schoolDayOf, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { calendarKindOf, dayNumber, daysBetween, leaveEnd, leaveStart, leaveTypeKey, schoolMonthOf, type LeaveRow } from '../../lib/people'

export function useLeaveWords() {
  const { t, i18n } = useTranslation('people')
  const { today, calendar, format } = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  const kind = calendarKindOf(calendar)
  const n = (v: number) => localDigits(v, i18n.language)

  /** "Feb 12", "Feb 12 to 16", "Feb 26 to Mar 2"; a Bikram Sambat range names its month last, "12 to 16 Falgun". */
  const dates = (from: string, to: string) => {
    if (from === to) return format(from, 'monthDay')
    const oneMonth = schoolMonthOf(from, kind).from === schoolMonthOf(to, kind).from
    return t('leaveBoard.range', {
      from: oneMonth && kind === 'bs' ? n(dayNumber(from, kind)) : format(from, 'monthDay'),
      to: oneMonth && kind === 'ad' ? n(dayNumber(to, kind)) : format(to, 'monthDay'),
    })
  }

  const range = ({ leave }: Pick<LeaveRow, 'leave'>) => dates(leaveStart(leave), leaveEnd(leave))

  /** "Personal", and for half a day "Personal · morning". */
  const type = ({ leave }: Pick<LeaveRow, 'leave'>) => {
    const word = t(leaveTypeKey(leave.leaveType, archetype))
    if (leave.durationType === 'half_day_am') return t('leaveBoard.morning', { type: word })
    if (leave.durationType === 'half_day_pm') return t('leaveBoard.afternoon', { type: word })
    return word
  }

  /** "Asked 2 days ago". */
  const asked = (at: string | undefined) => {
    const day = schoolDayOf(at)
    if (!day) return undefined
    const ago = Math.max(0, daysBetween(day, today).length - 1)
    return ago < 2 ? t(`leaveBoard.asked.${ago ? 'yesterday' : 'today'}`) : t('leaveBoard.asked.days', { count: ago, n: n(ago) })
  }

  return { n, dates, range, type, asked }
}
