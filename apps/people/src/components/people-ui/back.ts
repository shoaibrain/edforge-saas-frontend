import { useSchoolDate, useSchoolToday } from '@edforge/date-utils'
import { addDays } from '../../lib/people'
import { useActiveSchoolId } from '../../stores/app.store'
import { useSchoolDays } from '../../hooks/usePeopleData'

/** The first school day after `end`. */
function backOn(end: string, schoolDays: readonly number[]): string {
  let d = addDays(end, 1)
  for (let i = 0; i < 7 && !schoolDays.includes(new Date(`${d}T00:00:00Z`).getUTCDay()); i += 1) d = addDays(d, 1)
  return d
}

/** When someone on leave until `end` is back: "Sun 14" within the week, "1 Poush" further out. */
export function useBackLabel(): (end: string) => string {
  const { format } = useSchoolDate()
  const now = useSchoolToday()
  const schoolDays = useSchoolDays(useActiveSchoolId())
  return (end: string) => {
    const d = backOn(end.slice(0, 10), schoolDays)
    const day = format(d, 'monthDay')
    if ((Date.parse(d) - Date.parse(now)) / 86_400_000 > 6) return day
    return `${format(d, 'weekday').split(',')[0].slice(0, 3)} ${day.match(/[\d०-९]+/)?.[0] ?? day}`
  }
}
