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
  title: string
  sub: string
}

const TRIP = { to_school: 'Trip to school', from_school: 'Trip home' } as const

export function busCheck(live: readonly TripViewDto[], checks: readonly TripCheckRead[], routeName: (routeId: string) => string | undefined, at: (iso: string) => string): BusCheckItem[] {
  const help = live.flatMap((t) => (t.help ? [{
    key: `help-${t.tripId}`,
    title: `The driver on ${routeName(t.routeId) ?? 'a bus route'} asked for help`,
    sub: `At ${at(t.help.at)} · ${TRIP[t.direction]}`,
  }] : []))
  // A trip still running has children on board as it should.
  const left = checks.flatMap((c) => {
    const n = c.leftOnBoard.length
    return c.status === 'open' || n === 0 ? [] : [{
      key: `left-${c.tripId}`,
      title: `${n} ${n === 1 ? 'child is' : 'children are'} still marked on ${routeName(c.routeId) ?? 'a bus route'}`,
      sub: `${TRIP[c.direction]} ended without ${n === 1 ? 'them' : 'all of them'} marked off`,
    }]
  })
  return [...help, ...left]
}
