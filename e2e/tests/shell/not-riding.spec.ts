/**
 * One "not riding" notice followed across the pages that must agree: the
 * parent sends it, the driver and the helper see it, the parent cancels it and
 * both lose it. The three share one mocked list of notices.
 */
import type { Browser, Page } from '@playwright/test'
import { expect, test } from '../../fixtures/test'
import { mockChildBusApi, type ChildBusMockOptions } from '../../fixtures/child-bus'
import { mockDriveApi, MILL_CREEK } from '../../fixtures/transport'
import { mockShellApi } from '../../fixtures/network'
import { seedRoleSession } from '../../fixtures/roles'

test.use({ role: 'Parent' })

const AFTERNOON = new Date('2027-02-10T15:30:00')
const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

type Notices = NonNullable<ChildBusMockOptions['notices']>

async function crewPage(browser: Browser, baseURL: string, crewRole: 'driver' | 'aide', notices: Notices): Promise<Page> {
  const page = await (await browser.newContext({ baseURL })).newPage()
  await page.clock.setFixedTime(AFTERNOON)
  await seedRoleSession(page, 'Staff', { baseURL })
  await page.addInitScript(() => window.localStorage.setItem('edforge-language-choice', 'en'))
  await mockShellApi(page, 'Staff')
  await mockDriveApi(page)
  await page.route('**/api/tenants/my/settings**', (r) => r.fulfill(json({ featureSwitches: { acadTransport: true, acadBusTracking: true, acadBusAides: true, acadTransportPlanChanges: true } })))
  await page.route('**/api/academics/transport/my-trips?**', (r) =>
    r.fulfill(
      json({
        items: [
          {
            routeId: MILL_CREEK.routeId, routeName: 'Mill Creek', crewRole, stops: MILL_CREEK.stops, vehicle: { vehicleId: 'bus-2', label: 'Bus 2' }, rides: [],
            riders: [{ studentId: 'k-ethan', name: 'Ethan Carter', pickupStopId: 's3', dropStopId: 's3', collectors: [], ...(notices.length && { notRiding: notices }) }],
            trip: crewRole === 'aide' ? { tripId: 'trip-1', routeId: MILL_CREEK.routeId, direction: 'from_school', startedAt: '2027-02-10T15:10:00', stale: false } : null,
          },
        ],
      }),
    ),
  )
  return page
}

test('@phone a not-riding notice reaches the driver and the helper, and cancelling takes it back', async ({ page, browser, baseURL }) => {
  test.setTimeout(180_000)
  const notices: Notices = []
  await page.clock.setFixedTime(AFTERNOON)
  await mockChildBusApi(page, { collectors: true, trip: 'none', notices })
  await page.goto('/home/bus/k-ethan')
  await page.getByRole('button', { name: /^Not riding/ }).click({ timeout: 90_000 })
  await page.getByRole('button', { name: 'Not riding this afternoon' }).click()
  await expect(page.getByText('Ethan isn’t riding: Today, afternoon.')).toBeVisible()

  const driver = await crewPage(browser, baseURL!, 'driver', notices)
  await driver.goto('/people/transport/drive')
  await expect(driver.getByText('Ethan Carter isn’t riding this afternoon. Don’t wait for them.')).toBeVisible({ timeout: 90_000 })
  if (process.env.SHOTS) await driver.screenshot({ path: '/tmp/shots/not-riding-driver.png' })

  const helper = await crewPage(browser, baseURL!, 'aide', notices)
  await helper.goto('/people/transport/trip')
  await expect(helper.getByText(/Ethan Carter isn.t riding · Sam Carter/).first()).toBeVisible({ timeout: 90_000 })
  if (process.env.SHOTS) await helper.screenshot({ path: '/tmp/shots/not-riding-helper.png' })

  await page.getByRole('button', { name: 'Cancel, Ethan rides as usual' }).click()
  await expect(page.getByText('Ethan isn’t riding: Today, afternoon.')).toHaveCount(0)

  await driver.reload()
  await expect(driver.getByText(/^Leave /)).toBeVisible({ timeout: 90_000 })
  await expect(driver.getByText(/isn’t riding/)).toHaveCount(0)
  await helper.reload()
  await expect(helper.getByRole('listitem', { name: 'Ethan Carter' })).toBeVisible({ timeout: 90_000 })
  await expect(helper.getByText(/isn.t riding/)).toHaveCount(0)
})
