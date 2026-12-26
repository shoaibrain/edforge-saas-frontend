/**
 * Transport mock layer for Drive mode (people/transport/drive): the switches,
 * the signed-in staff member's profile (its staffId makes them the driver),
 * the school's routes and buses, the live trips, the location agreement and
 * the trip writes. Layer it on top of the shell mocks; later routes win.
 * Data is the design's sample school (Alder Ridge, Bus 2 on the Mill Creek route).
 */
import type { Page } from '@playwright/test'
import { E2E_TENANT } from './role-data.mjs'

const { schoolId: SCHOOL_ID } = E2E_TENANT

function json(body: unknown, status = 200) {
  return { status, contentType: 'application/json', body: JSON.stringify(body) }
}

const DRIVER = 'st-robert'

export const MILL_CREEK = {
  routeId: 'rt-mill-creek',
  schoolId: SCHOOL_ID,
  name: 'Mill Creek',
  vehicleId: 'bus-2',
  driverStaffId: DRIVER,
  isActive: true,
  riderCount: 29,
  stops: [
    { stopId: 's1', name: 'Mill Creek bus stop', pickupTime: '07:45', dropTime: '16:58' },
    { stopId: 's2', name: 'Maple Avenue', pickupTime: '08:03', dropTime: '16:50' },
    { stopId: 's3', name: 'Mill Creek plaza', pickupTime: '08:12', dropTime: '16:42' },
    { stopId: 's4', name: 'Cedar', pickupTime: '08:33', dropTime: '16:30' },
    { stopId: 's5', name: 'Dogwood Drive', pickupTime: '08:44', dropTime: '16:22' },
    { stopId: 's6', name: 'School', pickupTime: '08:56', dropTime: '16:10' },
  ],
}

const BUS_2 = { vehicleId: 'bus-2', schoolId: SCHOOL_ID, label: 'Bus 2', registrationNumber: 'SBX 4417', capacity: 40, driverStaffId: DRIVER, isActive: true }

export interface DriveMockOptions {
  /** The signed-in user drives the route. */
  driver?: boolean
  /** The location agreement is already given. */
  agreed?: boolean
  /** A trip is running: started at this ISO time. */
  running?: string
  /** acadTransport is off at the school. */
  off?: boolean
}

export interface DriveCapture {
  starts: unknown[]
  fixes: unknown[]
  ends: string[]
  consents: unknown[]
}

export async function mockDriveApi(page: Page, opts: DriveMockOptions = {}): Promise<DriveCapture> {
  const { driver = true, agreed = true, running, off = false } = opts
  const capture: DriveCapture = { starts: [], fixes: [], ends: [], consents: [] }
  const trip = (startedAt: string) => ({ routeId: MILL_CREEK.routeId, tripId: 'trip-1', direction: 'to_school', startedAt, vehicleId: 'bus-2', stale: false })
  let live = running ? [trip(running)] : []
  let consent = agreed ? { status: 'granted', consentVersion: 'v1' } : null

  await page.route('**/api/tenants/my/settings**', (r) =>
    r.fulfill(json({ featureSwitches: { acadTransport: !off, acadBusTracking: !off } })),
  )
  await page.route(/\/api\/users\/(?!me\b|summary\b)[^/?]+$/, (r) =>
    r.request().method() === 'GET' ? r.fulfill(json({ userId: 'e2e-staff', staffId: driver ? DRIVER : 'st-other', firstName: 'Robert', lastName: 'Turner' })) : r.fallback(),
  )
  await page.route('**/api/academics/transport/routes?**', (r) => r.fulfill(json({ items: [MILL_CREEK] })))
  await page.route('**/api/academics/transport/vehicles?**', (r) => r.fulfill(json({ items: [BUS_2] })))
  await page.route('**/api/academics/transport/live?**', (r) => r.fulfill(json({ items: live })))
  await page.route('**/api/academics/transport/location-consent**', async (r) => {
    if (r.request().method() === 'PUT') {
      capture.consents.push(r.request().postDataJSON())
      consent = { status: 'granted', consentVersion: 'v1' }
      return r.fulfill(json(consent))
    }
    return r.fulfill(json({ consentVersion: 'v1', consent }))
  })
  await page.route('**/api/academics/transport/routes/*/trips', async (r) => {
    if (r.request().method() !== 'POST') return r.fallback()
    capture.starts.push(r.request().postDataJSON())
    const t = trip('2027-02-10T07:45:00')
    live = [t]
    return r.fulfill(json(t))
  })
  await page.route('**/api/academics/transport/routes/*/trips/*/locations', async (r) => {
    capture.fixes.push(r.request().postDataJSON())
    return r.fulfill(json({ kept: true }))
  })
  await page.route(/\/api\/academics\/transport\/routes\/[^/]+\/trips\/[^/]+(\/end)?(\?.*)?$/, async (r) => {
    const m = r.request().method()
    if (m === 'GET') return r.fallback()
    capture.ends.push(r.request().url())
    live = []
    return r.fulfill(json({ ended: true }))
  })
  await page.route('**/api/schools/*', (r) =>
    r.request().method() === 'GET'
      ? r.fulfill(json({ schoolId: SCHOOL_ID, name: 'Alder Ridge School', institutionTelephones: [{ telephoneNumber: '(555) 010-2000', institutionTelephoneNumberTypeDescriptor: 'Main' }] }))
      : r.fallback(),
  )
  return capture
}
