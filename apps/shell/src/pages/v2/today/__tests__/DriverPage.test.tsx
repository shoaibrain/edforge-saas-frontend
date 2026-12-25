// The design's driver at Alder Ridge School: Bus 2 on the Mill Creek route, between the two trips.
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi, beforeAll, beforeEach } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { driverDayOf } from '../model/driver-today'
import { BUS_2_ROUTE } from '../../../../../../../test-utils/fixtures/sample-school/transport'

const read = vi.hoisted(() => ({ state: 'ready', items: [] as unknown[] }))
vi.mock('@edforge/api-client/hooks', () => ({ useMyTrips: () => ({ state: read.state, data: { items: read.items }, refetch: () => {} }) }))
vi.mock('../../../../lib/shell-context', () => ({ useShell: () => ({ setActiveSchool: () => {} }), useSettings: () => ({ timezone: 'UTC' }) }))
vi.mock('../../PageTitle', () => ({ PageTitle: ({ title }: { title: string }) => <h1>{title}</h1> }))
vi.mock('../useTermName', () => ({ useTermName: () => 'Winter term' }))

import { DriverPage } from '../DriverPage'

/** Riders are not in the sample school, so a few get on and off here. */
const stop = (name: string) => BUS_2_ROUTE.stops.find((s) => s.name === name)!.stopId
const riders = (['Mill Creek bus stop', 'Maple Avenue', 'Maple Avenue', 'Cedar'] as const).map((name) => ({ pickupStopId: stop(name), dropStopId: stop(name) }))
const route = { routeId: BUS_2_ROUTE.routeId, routeName: BUS_2_ROUTE.name, vehicle: { vehicleId: 'v', label: 'Bus 2' }, crewRole: 'driver', stops: BUS_2_ROUTE.stops, riders }

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  read.state = 'ready'
  read.items = [route]
})

describe('a driver’s day', () => {
  it('is the morning trip before it, the afternoon once the morning is over, and the morning again at night', () => {
    expect(driverDayOf([route], '07:00')!.next.way).toBe('morning')
    const between = driverDayOf([route], '10:40')!
    expect(between.next.way).toBe('afternoon')
    expect(between.setsOutFrom?.name).toBe('School')
    expect(between.day).toMatchObject({ current: 'between', wait: 330 })
    expect(between.first.map((s) => [s.name, s.time, s.riders])).toEqual([['Maple Avenue', '16:53', 2], ['Cedar', '16:41', 1], ['Mill Creek bus stop', '17:05', 1]].sort((a, b) => String(a[1]).localeCompare(String(b[1]))))
    const night = driverDayOf([route], '20:00')!
    expect([night.next.way, night.day]).toEqual(['morning', null])
  })

  it('leaves out a route the person only rides as the aide', () => {
    expect(driverDayOf([{ ...route, crewRole: 'aide' }], '07:00')).toBeNull()
  })

  it('shows the trip and its first stops, with no button to a page that is not on', () => {
    vi.useFakeTimers({ now: new Date('2027-02-10T10:40:00Z'), toFake: ['Date'] })
    render(<DriverPage schoolId="s" href={() => null} />)
    expect(screen.getByRole('heading', { name: 'Leave School at 4:10 PM' })).toBeInTheDocument()
    expect(screen.getByText('4 children on this route. 3 stops.')).toBeInTheDocument()
    expect(screen.getByText('2 get off')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    vi.useRealTimers()
  })

  it('says the trips couldn’t be read rather than that there are none', () => {
    read.state = 'failed'
    render(<DriverPage schoolId="s" href={() => null} />)
    expect(screen.getByText("Couldn't load your trips")).toBeInTheDocument()
  })
})
