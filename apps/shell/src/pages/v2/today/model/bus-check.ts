/**
 * Buses a leader has to act on: a driver who asked for help on a running trip,
 * and a finished trip that still has a child marked on board.
 */
import type { TripViewDto } from '@aibrains/shared-types'

export interface TripCheckRead {
  tripId: string
  routeId: string
  direction: TripViewDto['direction']
  status: 'checked' | 'open' | 'missed'
  leftOnBoard: string[]
}

export interface BusCheckItem {
  key: string
  kind: 'left' | 'help'
  title: string
  sub: string
}

const WAY = { to_school: 'on the way to school', from_school: 'on the way home' } as const
const TRIP = { to_school: 'morning', from_school: 'afternoon' } as const

/** A child on a bus comes before a driver's call (design 2.0.17). */
export function busCheck(
  live: readonly TripViewDto[],
  checks: readonly TripCheckRead[],
  earlier: readonly TripCheckRead[],
  routeName: (routeId: string) => string | undefined,
  at: (iso: string) => string,
): BusCheckItem[] {
  const bus = (routeId: string) => {
    const name = routeName(routeId)
    // A route already named "Bus 2" is not "the Bus 2 bus".
    return !name ? 'a bus' : /\bbus\b/i.test(name) ? name : `the ${name} bus`
  }
  const left = (list: readonly TripCheckRead[], yesterday: boolean) => list.flatMap((c) => {
    const n = c.leftOnBoard.length
    // A trip still running today has children on board as it should; one from yesterday does not.
    if (n === 0 || (!yesterday && c.status === 'open')) return []
    const trip = yesterday ? `Yesterday’s ${TRIP[c.direction]} trip` : `The ${TRIP[c.direction]} trip`
    const ended = yesterday && c.status === 'open' ? 'was never ended' : 'ended'
    return [{
      key: `left-${c.tripId}`,
      kind: 'left' as const,
      title: `${n} ${n === 1 ? 'student' : 'students'} may still be on ${bus(c.routeId)}`,
      sub: `${trip} ${ended} and no one recorded ${n === 1 ? 'the student' : 'them'} getting off. Have someone check the bus now.`,
    }]
  })
  const help = live.flatMap((t) => (t.help ? [{
    key: `help-${t.tripId}`,
    kind: 'help' as const,
    title: `The driver on ${routeName(t.routeId) ?? 'a bus route'} asked for help`,
    sub: `At ${at(t.help.at)}, ${WAY[t.direction]}. This stays here until the trip ends.`,
  }] : []))
  return [...left(checks, false), ...left(earlier, true), ...help]
}
