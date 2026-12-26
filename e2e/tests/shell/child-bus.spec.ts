/**
 * My child's bus, mocked (design 2.0.2 parent-bus, approved difference): the
 * parent sees "On the way" as of the bus's last fix with timetable times and
 * no minutes, got on from the card scan, the office's number when the
 * position is stale, and only their own child. SHOTS=1 writes the capture set
 * to /tmp/shots.
 */
import { expect, test } from '../../fixtures/test'
import { mockChildBusApi } from '../../fixtures/child-bus'

test.use({ role: 'Parent' })

const shot = async (page: import('@playwright/test').Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `/tmp/shots/bus-${name}.png` })
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-02-10T08:05:00'))
})

test('the parent sees the bus on the way as of its last fix, with timetable times', async ({ page }) => {
  await mockChildBusApi(page)
  await page.goto('/home/bus/k-ethan')
  await expect(page.getByRole('heading', { level: 1, name: 'Ethan’s bus' })).toBeVisible({ timeout: 90_000 })
  await expect(page.getByText('On the way')).toBeVisible()
  await expect(page.getByText('As of 8:04 AM')).toBeVisible()
  await expect(page.getByText('Mill Creek plaza · your stop')).toBeVisible()
  await expect(page.getByText(/\bmin(utes)?\b/)).toHaveCount(0)
  await shot(page, 'default')
})

test('got on comes from the card scan', async ({ page }) => {
  await mockChildBusApi(page, { boardedAt: '2027-02-10T08:12:00' })
  await page.goto('/home/bus/k-ethan')
  await expect(page.getByText('Ethan got on at 8:12 AM.')).toBeVisible({ timeout: 90_000 })
  await shot(page, 'on-board')
})

test('a stale position says so and offers the office', async ({ page }) => {
  await mockChildBusApi(page, { trip: 'stale' })
  await page.goto('/home/bus/k-ethan')
  await expect(page.getByText('Last update at 8:04 AM. The bus may be out of signal here.')).toBeVisible({ timeout: 90_000 })
  await expect(page.getByRole('link', { name: /Call the school office/ })).toHaveAttribute('href', 'tel:5550102000')
  await shot(page, 'error')
})

test('two children switch by face', async ({ page }) => {
  const { asked } = await mockChildBusApi(page, { twoChildren: true })
  await page.goto('/home/bus/k-ethan')
  await expect(page.getByText('On the way')).toBeVisible({ timeout: 90_000 })
  await shot(page, 'two-children')
  await page.getByRole('button', { name: /Anna/ }).click()
  await expect(page).toHaveURL(/\/home\/bus\/k-anna$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Anna’s bus' })).toBeVisible()
  expect(asked).toContain('k-anna')
})

test('a child without a bus, and another family’s child', async ({ page }) => {
  const { asked } = await mockChildBusApi(page, { noBus: true })
  await page.goto('/home/bus/k-ethan')
  await expect(page.getByText('Ethan doesn’t ride a school bus')).toBeVisible({ timeout: 90_000 })
  await shot(page, 'no-bus')
  await page.goto('/home/bus/k-someone-else')
  await expect(page.getByText('This bus is for the child’s own family')).toBeVisible({ timeout: 90_000 })
  expect(asked).not.toContain('k-someone-else')
})

test('@phone a parent names who collects their child this afternoon', async ({ page }) => {
  const { sent } = await mockChildBusApi(page, { collectors: true })
  await page.goto('/home/bus/k-ethan')
  await page.getByRole('button', { name: /Someone else collects/ }).click({ timeout: 90_000 })
  await expect(page.getByRole('heading', { level: 1, name: 'Who collects Ethan today' })).toBeVisible()
  await page.getByRole('button', { name: /Maya Carter/ }).click()
  await shot(page, 'collect')
  await page.getByRole('button', { name: 'Maya Carter collects Ethan today' }).click()
  await expect.poll(() => sent.length).toBe(1)
  expect(sent[0]).toMatchObject({ kind: 'otherCollector', collectorId: 'c-maya', directions: ['from_school'], dates: ['2027-02-10'] })
})

test('on a phone the dock is Back to Today and Search, with no places @phone', async ({ page }) => {
  await mockChildBusApi(page)
  await page.goto('/home/bus/k-ethan')
  await expect(page.getByText('On the way')).toBeVisible({ timeout: 90_000 })
  await expect(page.getByRole('link', { name: 'Back to Today' }).or(page.getByRole('button', { name: 'Back to Today' }))).toBeVisible()
  await expect(page.getByRole('link', { name: 'Fees' })).toHaveCount(0)
  await shot(page, `dock-${page.viewportSize()?.width}`)
})

test('@phone a parent says their child is not riding this afternoon', async ({ page }) => {
  const { sent } = await mockChildBusApi(page, { collectors: true })
  await page.goto('/home/bus/k-ethan')
  await page.getByRole('button', { name: /^Not riding/ }).click({ timeout: 90_000 })
  await expect(page.getByRole('heading', { name: 'Ethan isn’t riding' })).toBeVisible()
  await shot(page, 'not-riding')
  await page.getByRole('button', { name: 'Not riding this afternoon' }).click()
  await expect.poll(() => sent.length).toBe(1)
  expect(sent[0]).toMatchObject({ kind: 'notRiding', directions: ['from_school'], dates: ['2027-02-10'] })
})
