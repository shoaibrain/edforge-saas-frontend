import { useEffect, useState } from 'react'
import { useSettings } from '../../../lib/shell-context'

export interface SchoolClock {
  date: string
  /** Minutes from midnight at the school. */
  minute: number
}

function clockIn(timeZone: string | undefined): SchoolClock {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date())
  const of = (type: string) => parts.find((part) => part.type === type)?.value ?? '00'
  return { date: `${of('year')}-${of('month')}-${of('day')}`, minute: Number(of('hour')) * 60 + Number(of('minute')) }
}

/** Now at the school, minute by minute. */
export function useSchoolClock(): SchoolClock {
  const timeZone = useSettings()?.timezone
  const [now, setNow] = useState(() => clockIn(timeZone))
  useEffect(() => {
    const tick = () =>
      setNow((was) => {
        const next = clockIn(timeZone)
        return next.date === was.date && next.minute === was.minute ? was : next
      })
    tick()
    const timer = setInterval(tick, 10_000)
    return () => clearInterval(timer)
  }, [timeZone])
  return now
}

/** Where a day has got to: the minute today, Infinity once it is over, -Infinity before it. */
export function minuteOn(date: string, now: SchoolClock): number {
  if (date === now.date) return now.minute
  return date < now.date ? Infinity : -Infinity
}
