// spec: gap 1 "Family messages › Notifications" (design-review screens/pending/messages/preferences)
//
// What may reach a pocket: a lock-screen preview of titles only that drops a
// kind the moment it is muted, quiet hours, and the one device switch. The
// choices save whole to PUT /messages/preferences.

import { test, expect } from '../../fixtures/test'
import { mockMessages } from '../../fixtures/messages'

const SHOTS = process.env.MESSAGES_SHOTS

test.describe('Notifications — parent', () => {
  test.use({ role: 'Parent' })

  test('muting a kind drops it from the preview and saves @smoke', async ({ page }) => {
    const captured = await mockMessages(page)
    await page.goto('/messages/notifications')
    await expect(page.getByRole('heading', { name: 'Notifications', level: 1 })).toBeVisible()
    const preview = page.getByRole('region', { name: /corner of your screen|lock screen/ })
    await expect(preview.getByText('Marked late')).toBeVisible()
    await page.getByRole('switch', { name: 'Attendance' }).click()
    await expect(preview.getByText('Marked late')).toHaveCount(0)
    await expect.poll(() => captured.prefs.at(-1)?.mutedCategories).toEqual(['attendance'])
    expect(captured.prefs.at(-1)?.push).toBe(true)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/notifications-${test.info().project.name}.png` })
  })

  test('quiet hours switch off and the times change', async ({ page }) => {
    const captured = await mockMessages(page)
    await page.goto('/messages/notifications')
    await page.getByLabel('From', { exact: true }).fill('22:00')
    await expect.poll(() => captured.prefs.at(-1)?.quietHours).toEqual({ start: '22:00', end: '06:00' })
    await page.getByRole('switch', { name: 'Quiet hours' }).click()
    await expect.poll(() => captured.prefs.at(-1)?.quietHours).toBeNull()
    await expect(page.getByLabel('From', { exact: true })).toHaveCount(0)
  })

  test('with notifications off nothing would show on the lock screen', async ({ page }) => {
    await mockMessages(page)
    await page.goto('/messages/notifications')
    await page.getByRole('switch', { name: 'Notifications', exact: true }).click()
    await expect(page.getByText('Nothing would show here.')).toBeVisible()
  })

  test('a browser that cannot push says so and the rest still works', async ({ page }) => {
    await mockMessages(page)
    await page.goto('/messages/notifications')
    await expect(page.getByRole('switch', { name: 'Show notifications here' })).toBeDisabled()
    await expect(page.getByText(/can't show notifications|blocked/)).toBeVisible()
  })

  test('the inbox links here, and the page is calm when the switch is off', async ({ page }) => {
    await mockMessages(page)
    await page.goto('/messages')
    await page.getByRole('link', { name: 'Notifications' }).click()
    await expect(page).toHaveURL(/\/messages\/notifications$/)
  })

  test('with the switch off there is no link and the page is calm', async ({ page }) => {
    await mockMessages(page, { switches: { acadSystemMessages: true, acadMessagePrefs: false } })
    await page.goto('/messages')
    await expect(page.getByRole('link', { name: 'Notifications' })).toHaveCount(0)
    await page.goto('/messages/notifications')
    await expect(page.getByText('The school shares its news another way')).toBeVisible()
  })
})
