/**
 * Mock layer for My child's bus (/home/bus/$studentId): the switches, the
 * signed-in parent's own children, each child's bus view and the school's
 * phone. Layer it on top of the shell mocks; later routes win. Data is the
 * design's sample school (Alder Ridge, Bus 2 on the Mill Creek route).
 */
import type { Page } from '@playwright/test'
import { E2E_TENANT } from './role-data.mjs'

const { schoolId: SCHOOL_ID } = E2E_TENANT

function json(body: unknown, status = 200) {
  return { status, contentType: 'application/json', body: JSON.stringify(body) }
}

const STOPS = [
  { stopId: 's1', name: 'Mill Creek bus stop', pickupTime: '07:45', dropTime: '16:58' },
  { stopId: 's2', name: 'Maple Avenue', pickupTime: '08:03', dropTime: '16:50' },
  { stopId: 's3', name: 'Mill Creek plaza', pickupTime: '08:12', dropTime: '16:42' },
  { stopId: 's4', name: 'Cedar', pickupTime: '08:33', dropTime: '16:30' },
  { stopId: 's5', name: 'Dogwood Drive', pickupTime: '08:44', dropTime: '16:22' },
  { stopId: 's6', name: 'School', pickupTime: '08:56', dropTime: '16:10' },
]

const child = (studentId: string, firstName: string) => ({ studentId, firstName, lastName: 'Carter', email: '', schoolId: SCHOOL_ID, gradeLevel: '8' })

export interface ChildBusMockOptions {
  /** The trip running this morning, or none. */
  trip?: 'running' | 'stale' | 'none'
  boardedAt?: string
  /** Anna, Ethan's sister, is also the parent's child. */
  twoChildren?: boolean
  /** Ethan has no route. */
  noBus?: boolean
  off?: boolean
  /** The school lets a family name who else collects (with an adult already on Ethan's list). */
  collectors?: boolean
  /** The not-riding notices the school holds, shared with the crew's pages: the parent's send and cancel change it. */
  notices?: { changeId: string; direction: string; date: string; by: { name: string; relation: string } }[]
}

export async function mockChildBusApi(page: Page, { trip = 'running', boardedAt, twoChildren = false, noBus = false, off = false, collectors = false, notices = [] }: ChildBusMockOptions = {}) {
  const asked: string[] = []
  await page.route('**/api/tenants/my/settings**', (r) =>
    r.fulfill(json({ featureSwitches: { acadTransport: !off, acadBusTracking: !off, acadCollectors: collectors, acadTransportPlanChanges: collectors, acadBusAides: collectors } })),
  )
  const sent: unknown[] = []
  await page.route('**/api/academics/students/*/collectors?**', (r) =>
    r.fulfill(json({ studentId: 'k-ethan', items: [{ collectorId: 'c-maya', name: 'Maya Carter', relationship: 'Aunt', kind: 'standing', status: 'active' }] })),
  )
  await page.route('**/api/academics/transport/students/*/plan-changes/*', (r) => {
    notices.splice(0, notices.length, ...notices.filter((n) => !r.request().url().includes(n.changeId)))
    return r.fulfill({ status: 204 })
  })
  await page.route('**/api/academics/transport/students/*/plan-changes', (r) => {
    const body = r.request().postDataJSON() as { kind: string; directions: string[]; dates: string[] }
    sent.push(body)
    if (body.kind === 'notRiding') for (const date of body.dates) for (const direction of body.directions) notices.push({ changeId: 'ch1', date, direction, by: { name: 'Sam Carter', relation: 'father' } })
    return r.fulfill(json({ changeId: 'ch1' }, 201))
  })
  await page.route('**/api/academics/students?**', (r) =>
    r.fulfill(json({ items: twoChildren ? [child('k-ethan', 'Ethan'), child('k-anna', 'Anna')] : [child('k-ethan', 'Ethan')] })),
  )
  await page.route('**/api/academics/transport/students/*/bus?**', (r) => {
    const id = new URL(r.request().url()).pathname.split('/').at(-2) ?? ''
    asked.push(id)
    if (noBus && id === 'k-ethan') return r.fulfill(json({ bus: null }))
    const running = trip !== 'none'
    return r.fulfill(
      json({
        bus: {
          studentId: id,
          routeId: id === 'k-anna' ? 'rt-river' : 'rt-mill-creek',
          routeName: id === 'k-anna' ? 'River Road' : 'Mill Creek',
          pickupStopId: 's3',
          dropStopId: 's3',
          stops: STOPS,
          trip: running
            ? {
                routeId: 'rt-mill-creek', tripId: 'trip-1', direction: 'to_school', startedAt: '2027-02-10T07:45:00', vehicleId: 'bus-2',
                stale: trip === 'stale',
                position: { latitude: 39.74, longitude: -104.99, recordedAt: '2027-02-10T08:04:00' },
              }
            : null,
          ride: running && boardedAt ? { boardedAt } : null,
          notRiding: notices,
        },
      }),
    )
  })
  await page.route('**/api/schools/*', (r) =>
    r.fulfill(json({ schoolId: SCHOOL_ID, name: 'Alder Ridge School', institutionTelephones: [{ institutionTelephoneNumberTypeDescriptor: 'Main', telephoneNumber: '(555) 010-2000' }] })),
  )
  return { asked, sent }
}
