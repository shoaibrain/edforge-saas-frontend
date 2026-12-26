/**
 * A bus aide holds the server's crew role, which has no staff rights. Their own
 * bus's trip opens for them; the rest of People stays shut.
 */
import { expect, test } from '../../fixtures/test'
import { mockShellApi } from '../../fixtures/network'
import { E2E_TENANT, ROLE_USERS } from '../../fixtures/role-data.mjs'
import { mockDriveApi, MILL_CREEK } from '../../fixtures/transport'

test.use({ role: 'Staff' })

const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

test('@phone a bus aide opens their trip and nothing else of People', async ({ page }) => {
  test.setTimeout(180_000)
  await page.addInitScript(() => window.localStorage.setItem('edforge-language-choice', 'en'))
  await mockShellApi(page, 'Staff')
  await mockDriveApi(page)
  const user = ROLE_USERS.Staff
  const assignments = [{ schoolId: E2E_TENANT.schoolId, schoolName: E2E_TENANT.schoolName, role: 'TransportCrew', roles: ['TransportCrew'] }]
  await page.route('**/api/users/me', (r) =>
    r.fulfill(json({ id: user.id, tenantId: E2E_TENANT.tenantId, email: user.email, firstName: 'Agent', lastName: 'Aide', globalRole: 'StandardUser', assignments })),
  )
  await page.route('**/api/users/me/permissions**', (r) =>
    r.fulfill(json({ schools: assignments.map((a) => ({ ...a, permissions: ['calendar:view', 'transport-crew:view', 'transport-crew:enter'] })) })),
  )
  await page.route('**/api/tenants/my/settings**', (r) => r.fulfill(json({ featureSwitches: { acadTransport: true, acadBusTracking: true, acadBusAides: true } })))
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
