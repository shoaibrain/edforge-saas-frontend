/**
 * Bus crew hold the server's crew role, which has no staff rights. A driver
 * runs their own bus's trip and an aide opens theirs; the rest of People
 * stays shut.
 */
import { expect, test } from '../../fixtures/test'
import { mockShellApi } from '../../fixtures/network'
import { E2E_TENANT, ROLE_USERS } from '../../fixtures/role-data.mjs'
import { mockDriveApi, MILL_CREEK } from '../../fixtures/transport'
import type { Page } from '@playwright/test'

test.use({ role: 'Staff', geolocation: { latitude: 39.7392, longitude: -104.9903 }, permissions: ['geolocation'] })

const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

async function asCrew(page: Page) {
  await page.addInitScript(() => window.localStorage.setItem('edforge-language-choice', 'en'))
  await mockShellApi(page, 'Staff')
  const capture = await mockDriveApi(page)
  const user = ROLE_USERS.Staff
  const assignments = [{ schoolId: E2E_TENANT.schoolId, schoolName: E2E_TENANT.schoolName, role: 'TransportCrew', roles: ['TransportCrew'] }]
  await page.route('**/api/users/me', (r) =>
    r.fulfill(json({ id: user.id, tenantId: E2E_TENANT.tenantId, email: user.email, firstName: 'Agent', lastName: 'Crew', globalRole: 'StandardUser', assignments })),
  )
  await page.route('**/api/users/me/permissions**', (r) =>
    r.fulfill(json({ schools: assignments.map((a) => ({ ...a, permissions: ['calendar:view', 'transport-crew:view', 'transport-crew:enter'] })) })),
  )
  await page.route('**/api/tenants/my/settings**', (r) => r.fulfill(json({ featureSwitches: { acadTransport: true, acadBusTracking: true, acadBusAides: true } })))
  // The server refuses crew the transport office's reads.
  await page.route(/\/api\/academics\/transport\/(routes|vehicles|live)\?/, (r) => r.fulfill({ ...json({ message: 'Forbidden' }), status: 403 }))
  return capture
}

test('@phone a bus aide opens their trip and nothing else of People', async ({ page }) => {
  test.setTimeout(180_000)
  await asCrew(page)
  await page.route('**/api/academics/transport/my-trips?**', (r) =>
    r.fulfill(
      json({
        items: [
          {
            routeId: MILL_CREEK.routeId, routeName: 'Mill Creek', crewRole: 'aide', stops: MILL_CREEK.stops, vehicle: { vehicleId: 'bus-2', label: 'Bus 2' }, rides: [],
            riders: [{ studentId: 'k-ethan', name: 'Ethan Carter', pickupStopId: 's3', dropStopId: 's3', collectors: [] }],
            trip: { tripId: 'trip-1', routeId: MILL_CREEK.routeId, direction: 'from_school', startedAt: new Date().toISOString(), stale: false },
          },
        ],
      }),
    ),
  )

  await page.goto('/people/transport/trip')
  await expect(page.getByRole('listitem', { name: 'Ethan Carter' })).toBeVisible({ timeout: 90_000 })
  if (process.env.SHOTS) await page.screenshot({ path: '/tmp/shots/bus-aide.png' })

  await page.goto('/people/staff')
  await expect(page.getByRole('listitem', { name: 'Ethan Carter' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: /can.t open People/i })).toBeVisible({ timeout: 90_000 })
})

test('@phone a crew driver starts and ends their trip', async ({ page }) => {
  test.setTimeout(180_000)
  await page.clock.setFixedTime(new Date('2027-02-10T07:30:00'))
  const capture = await asCrew(page)
  await page.route('**/api/academics/transport/my-trips?**', (r) =>
    r.fulfill(
      json({
        items: [
          {
            routeId: MILL_CREEK.routeId, routeName: 'Mill Creek', crewRole: 'driver', stops: MILL_CREEK.stops, vehicle: { vehicleId: 'bus-2', label: 'Bus 2', plate: 'SBX 4417' },
            riders: [{ studentId: 'k-ethan', name: 'Ethan Carter', pickupStopId: 's3', dropStopId: 's3' }],
            trip: capture.starts.length && !capture.ends.length ? { tripId: 'trip-1', routeId: MILL_CREEK.routeId, direction: 'to_school', startedAt: '2027-02-10T07:45:00', stale: false } : null,
          },
        ],
      }),
    ),
  )

  await page.goto('/people/transport/drive')
  await expect(page.getByText('SBX 4417')).toBeVisible({ timeout: 90_000 })
  await page.getByRole('button', { name: 'Start trip' }).click()
  await expect(page.getByText('Started', { exact: true })).toBeVisible()
  if (process.env.SHOTS) await page.screenshot({ path: '/tmp/shots/bus-crew-driver.png' })
  await page.getByRole('button', { name: 'End trip' }).click()
  await expect(page.getByText('Trip done', { exact: true })).toBeVisible()
  expect(capture.starts).toHaveLength(1)
  expect(capture.ends).toHaveLength(1)
})
