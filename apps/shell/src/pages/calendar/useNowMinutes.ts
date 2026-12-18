import { useEffect, useState } from 'react'
import { useSchoolSettings } from '@edforge/date-utils'
import { minutesInZone } from '../../lib/calendar/clock'

/** The school's minute of the day, refreshed each minute while `active`. */
export function useNowMinutes(active: boolean): number | null {
  const zone = useSchoolSettings()?.timezone
  const [now, setNow] = useState(() => minutesInZone(new Date(), zone))
  useEffect(() => {
    if (!active) return
    setNow(minutesInZone(new Date(), zone))
    const timer = setInterval(() => setNow(minutesInZone(new Date(), zone)), 60_000)
    return () => clearInterval(timer)
  }, [active, zone])
  return active ? now : null
}
