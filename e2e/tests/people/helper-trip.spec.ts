/**
 * The bus helper's trip, mocked (design 2.0.7 helper-trip): children get on by face, and at a
 * drop a named adult takes each one. SHOTS=1 also writes captures to /tmp/shots.
 */
import { expect, test } from '../../fixtures/test'

test.use({ role: 'Staff' })

const stops = [
  { stopId: 's1', name: 'Mill Creek plaza', pickupTime: '08:12', dropTime: '16:42' },
  { stopId: 's2', name: 'Cedar', pickupTime: '08:33', dropTime: '16:30' },
]
const rider = (studentId: string, name: string, stopId: string, over: object = {}) => ({
  studentId, name, gradeLevel: '8', pickupStopId: stopId, dropStopId: stopId, collectors: [], ...over,
})

const helperTrip = (direction: 'to_school' | 'from_school') => ({
  routeId: 'rt-mill-creek', routeName: 'Mill Creek', crewRole: 'aide', driverFirstName: 'Robert',
  vehicle: { vehicleId: 'bus-2', label: 'Bus 2' }, stops,
  riders:
    direction === 'to_school'
      ? [rider('a', 'Theo', 's1'), rider('b', 'Lily', 's1'), rider('c', 'Zoe', 's1')]
      : [
          rider('a', 'Ethan', 's2', { collectors: [{ collectorId: 'c1', name: 'Maya', relationship: 'aunt' }, { collectorId: 'c2', name: 'Sarah', relationship: 'mother' }], neverHandTo: [{ name: 'Kurt Carter' }] }),
          rider('b', 'Aaron', 's2', { mayWalkHome: true }),
        ],
  rides: [],
  trip: { tripId: `trip-${direction}`, routeId: 'rt-mill-creek', direction, startedAt: direction === 'to_school' ? '2027-02-10T07:45:00' : '2027-02-10T16:10:00', stale: false },
})

for (const direction of ['to_school', 'from_school'] as const) {
  test(`the helper's ${direction} stop @phone`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(direction === 'to_school' ? '2027-02-10T08:12:00' : '2027-02-10T16:41:00'))
    const scans: unknown[] = []
    const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    await page.route('**/api/tenants/my/settings**', (r) => r.fulfill(json({ featureSwitches: { acadTransport: true, acadBusTracking: true } })))
    await page.route('**/api/academics/transport/my-trips?**', (r) => r.fulfill(json({ items: [helperTrip(direction)] })))
    await page.route('**/api/academics/transport/routes/*/trips/*/scans', (r) => {
      scans.push(...(r.request().postDataJSON() as { scans: unknown[] }).scans)
      return r.fulfill(json({ results: [] }))
    })
    await page.goto('/people/transport/trip')
    await expect(page.getByRole('heading', { name: direction === 'to_school' ? 'Mill Creek plaza' : 'Cedar' })).toBeVisible({ timeout: 90_000 })
    if (direction === 'to_school') await page.getByRole('button', { name: 'Theo' }).click()
    else {
      await expect(page.getByText('Never hand to Kurt Carter')).toBeVisible()
      await page.getByRole('button', { name: /Maya/ }).click()
    }
    await expect.poll(() => scans.length).toBe(1)
    if (process.env.SHOTS) await page.screenshot({ path: `/tmp/shots/helper-${direction}-${page.viewportSize()?.width}.png`, fullPage: true })
  })
}
