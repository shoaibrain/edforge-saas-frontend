import { useEffect, useState } from 'react'
import { clockIn } from '../../../lib/teacher-day'

/** "HH:MM" in the school's zone, kept current to the minute while Today is open. */
export function useSchoolClock(timeZone: string | null | undefined): string {
  const [now, setNow] = useState(() => clockIn(timeZone))
  useEffect(() => {
    setNow(clockIn(timeZone))
    const timer = setInterval(() => setNow(clockIn(timeZone)), 60_000)
    return () => clearInterval(timer)
  }, [timeZone])
  return now
}
