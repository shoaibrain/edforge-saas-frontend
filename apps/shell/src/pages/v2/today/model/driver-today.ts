/** A driver's day from their own route: the next leg, who gets on or off where, and the gap between the two. */
import { minutesOf } from '../../../../lib/teacher-day'

export interface DrivenRoute {
  crewRole: string
  stops: readonly { stopId: string; name: string; pickupTime?: string; dropTime?: string }[]
  riders: readonly { pickupStopId: string; dropStopId: string }[]
}

export interface LegStop {
  stopId: string
  name: string
  time: string
  /** Its place in the leg, from 1. */
  order: number
  riders: number
}

export interface Leg {
  way: 'morning' | 'afternoon'
  stops: LegStop[]
  start: string
  end: string
}

function legOf(route: DrivenRoute, way: Leg['way']): Leg | null {
  const stops = route.stops
    .flatMap((s) => {
      const time = way === 'morning' ? s.pickupTime : s.dropTime
      return time ? [{ stopId: s.stopId, name: s.name, time, riders: route.riders.filter((r) => (way === 'morning' ? r.pickupStopId : r.dropStopId) === s.stopId).length }] : []
    })
    .sort((a, b) => a.time.localeCompare(b.time))
    .map((s, i) => ({ ...s, order: i + 1 }))
  return stops.length ? { way, stops, start: stops[0].time, end: stops[stops.length - 1].time } : null
}

export function driverDayOf<R extends DrivenRoute>(routes: readonly R[], now: string) {
  const days = routes
    .filter((route) => route.crewRole === 'driver')
    .flatMap((route) => {
      const morning = legOf(route, 'morning')
      const afternoon = legOf(route, 'afternoon')
      // The leg not yet finished; once both are, the next is the morning's again.
      const next = [morning, afternoon].find((leg) => !!leg && now < leg.end) ?? morning ?? afternoon
      return next ? [{ route, morning, afternoon, next, done: now >= next.end }] : []
    })
  const day = days.sort((a, b) => Number(a.done) - Number(b.done) || a.next.start.localeCompare(b.next.start))[0]
  if (!day) return null
  const { route, morning, afternoon, next, done } = day
  const served = next.stops.filter((s) => s.riders > 0)
  const at = minutesOf(now)
  const gap = morning && afternoon && morning.end < afternoon.start ? { morning, afternoon } : null
  return {
    route,
    next,
    riders: route.riders.length,
    stops: served.length,
    first: served.slice(0, 3),
    /** The leg starts somewhere nobody gets on or off, which is where the bus sets out from. */
    setsOutFrom: next.stops[0].riders ? undefined : next.stops[0],
    /** The two trips and the wait between them, until the day's driving is over. */
    day:
      gap && !done
        ? {
            periods: [gap.morning, { start: gap.morning.end, end: gap.afternoon.start }, gap.afternoon].map((p) => ({ start: minutesOf(p.start), end: minutesOf(p.end) })),
            now: at,
            current: at < minutesOf(gap.morning.start) ? undefined : at < minutesOf(gap.morning.end) ? ('morning' as const) : at < minutesOf(gap.afternoon.start) ? ('between' as const) : ('afternoon' as const),
            wait: minutesOf(gap.afternoon.start) - at,
          }
        : null,
  }
}
