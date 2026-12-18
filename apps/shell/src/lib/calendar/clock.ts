/** Minutes since midnight at `now` in the school's time zone (the device's when none is set). */
export function minutesInZone(now: Date, timeZone?: string): number {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(now)
      const part = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
      return part('hour') * 60 + part('minute') + part('second') / 60
    } catch {
      // An unknown zone reads the device's clock.
    }
  }
  return now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60
}
