/**
 * Drive mode, mocked (design 2.0.1 driver-trip, approved difference): the
 * route's driver sees when to leave and Start trip; the first start asks for
 * the location agreement; a running trip sends the bus's place and shows
 * Help as a call to the school; a staff member who drives no route gets no
 * page. SHOTS=1 also writes the capture set to /tmp/shots.
 */
import { expect, test } from '../../fixtures/test'
import { mockDriveApi } from '../../fixtures/transport'

test.use({ role: 'Staff', geolocation: { latitude: 39.7392, longitude: -104.9903 }, permissions: ['geolocation'] })

const shot = async (page: import('@playwright/test').Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `/tmp/shots/drive-${name}.png` })
}

test('the driver starts the trip after agreeing once, and Help calls the school', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-02-10T07:30:00'))
  const capture = await mockDriveApi(page, { agreed: false })
  await page.goto('/people/transport/drive')
  await expect(page.getByText(/^Leave 7:45/)).toBeVisible({ timeout: 90_000 })
  await expect(page.getByText('SBX 4417')).toBeVisible()
  await shot(page, 'before')
  await page.getByRole('button', { name: 'Start trip' }).click()
  const sheet = page.getByRole('alertdialog')
  await expect(sheet.getByText('Share your location during trips')).toBeVisible()
  await page.waitForTimeout(500)
  await shot(page, 'consent')
  await sheet.getByRole('button', { name: 'Share during trips' }).click()
  await expect(page.getByText('Started', { exact: true })).toBeVisible()
  expect(capture.consents).toHaveLength(1)
  expect(capture.starts).toEqual([expect.objectContaining({ direction: expect.stringMatching(/to_school|from_school/) })])
  const help = page.getByRole('link', { name: 'Help' })
  await expect(help).toHaveAttribute('href', 'tel:5550102000')
  await expect(page.getByRole('button', { name: 'Delay' })).toHaveCount(0)
  await shot(page, 'running')
  await page.getByRole('button', { name: 'End trip' }).click()
  await expect(page.getByText('Trip done', { exact: true })).toBeVisible()
  expect(capture.ends).toHaveLength(1)
  await shot(page, 'done')
})

test('the afternoon trip runs from school on the drop times', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-02-10T15:30:00'))
  await mockDriveApi(page)
  await page.goto('/people/transport/drive')
  await expect(page.getByText(/^Leave 4:10/)).toBeVisible({ timeout: 90_000 })
  await expect(page.getByText(/^School · 6 stops · 29 children$/)).toBeVisible()
  await shot(page, 'afternoon')
})

test('a staff member who drives no route gets no Drive page', async ({ page }) => {
  await mockDriveApi(page, { driver: false })
  await page.goto('/people/transport/drive')
  await expect(page.getByText('Drive mode is for the bus driver')).toBeVisible({ timeout: 90_000 })
  await expect(page.getByRole('button', { name: 'Start trip' })).toHaveCount(0)
})

test('transport switched off: no page and nothing sent', async ({ page }) => {
  const capture = await mockDriveApi(page, { off: true })
  await page.goto('/people/transport/drive')
  await expect(page.getByText('Drive mode is for the bus driver')).toBeVisible({ timeout: 90_000 })
  expect([...capture.starts, ...capture.fixes, ...capture.consents]).toHaveLength(0)
})

test('reopening Drive while the trip runs picks it up from the server @phone', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-02-10T08:05:00'))
  await mockDriveApi(page, { agreed: true, running: '2027-02-10T07:45:00' })
  await page.goto('/people/transport/drive')
  await expect(page.getByText('Started', { exact: true })).toBeVisible({ timeout: 90_000 })
  await expect(page.getByText('7:45 AM', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Help' })).toHaveAttribute('href', 'tel:5550102000')
  await shot(page, `resumed-${page.viewportSize()?.width}`)
})
