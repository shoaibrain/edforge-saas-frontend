/** The instant of a day and a clock time in the school's zone; null when either is empty or unreadable. */
export function zonedInstant(day: string, time: string, timeZone?: string): string | null {
  const wall = Date.parse(`${day}T${time}:00Z`)
  if (!day || !time || Number.isNaN(wall)) return null
  const clock = new Intl.DateTimeFormat('en-CA', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
  const offset = (at: number) => {
    const p = Object.fromEntries(clock.formatToParts(at).map((x) => [x.type, x.value]))
    return Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!, +p.second!) - at
  }
  // Asked twice so a time beside a clock change lands on the right side of it.
  return new Date(wall - offset(wall - offset(wall))).toISOString()
}
