/** The card on a day with no school (design today.js, state "closed"). */
import { CalendarDays } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { ErrorState, OverviewTask } from '@edforge/ui'
import { getCalendarDates } from '../../../services/calendar.service'
import { closedDay } from './model/closed-day'
import { useSaid } from './said'

// Far enough to reach past the longest break.
const AHEAD_DAYS = 90

export function NoSchool({ schoolId, today }: { schoolId: string; today: string }) {
  const { said } = useSaid()
  const until = new Date(Date.parse(`${today}T00:00:00Z`) + AHEAD_DAYS * 86_400_000).toISOString().slice(0, 10)
  const dates = useQuery({
    queryKey: ['calendar-dates', schoolId, today, until],
    queryFn: () => getCalendarDates(schoolId, { startDate: today, endDate: until, limit: 100 }),
    staleTime: 5 * 60_000,
  })
  const { name, line } = closedDay(dates.data?.items ?? [], today)
  const task = (
    <OverviewTask
      eyebrow={name && <><span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded-[7px] bg-area-academics-tile text-on-badge [&>svg]:h-3.75 [&>svg]:w-3.75 [&>svg]:stroke-2"><CalendarDays /></span>{name}</>}
      title={said('No school today')}
      line={dates.isLoading ? '\u00a0' : line}
    />
  )
  // Unread dates name no holiday and no next school day, which would read as there being none.
  if (!dates.isError || dates.data) return task
  return <>{task}<ErrorState size="inline" title="Couldn’t load the school calendar." onRetry={() => void dates.refetch()} /></>
}
