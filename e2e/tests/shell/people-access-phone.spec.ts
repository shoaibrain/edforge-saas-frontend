// Settings, People & access on a phone: the page is as wide as the screen, the next
// people load under the ones shown as the end comes near, and the dock carries Invite a person.

import { test, expect } from '../../fixtures/test'
import { expectNoHorizontalOverflow } from '../../fixtures/sheet'

const person = (i: number) => ({
  userId: `user-${i}`, email: `person${i}@school.example`, firstName: 'Person', lastName: `Number ${i}`, globalRole: 'StandardUser', status: 'active',
  accountStatus: i % 5 === 0 ? 'expired' : 'active', schoolRoles: [], lastLoginAt: '2026-11-24T06:00:00.000Z', createdAt: '2026-11-01T06:00:00.000Z', updatedAt: '2026-11-01T06:00:00.000Z',
})
const people = Array.from({ length: 120 }, (_, i) => person(i + 1))

test.describe('People & access on a phone', () => {
  test.use({ role: 'TenantAdmin' })

  for (const width of [320, 390]) {
    test(`fits a ${width} wide screen and loads more people on scroll @phone`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.route('**/api/users?**', (r) => {
        const q = new URL(r.request().url()).searchParams
        const limit = Number(q.get('limit'))
        const from = Number(q.get('cursor') ?? 0)
        const more = from + limit < people.length
        return r.fulfill({ json: { items: people.slice(from, from + limit), hasMore: more, ...(more ? { lastEvaluatedKey: String(from + limit) } : {}) } })
      })
      await page.goto('/settings/organization/access')
      await expect(page.getByText(/^(25|50) of 120$/)).toBeVisible()
      await expect(page.getByText('Online now')).toHaveCount(0)
      await expect(page.getByText('Rows per page')).toHaveCount(0)
      await expectNoHorizontalOverflow(page)
      await expect(async () => {
        await page.getByText(/^\d+ of 120$/).scrollIntoViewIfNeeded()
        await expect(page.getByText('120 of 120')).toBeVisible({ timeout: 500 })
      }).toPass()
      await expect(page.getByRole('button', { name: /^Show \d+ more$/ })).toHaveCount(0)
      await expectNoHorizontalOverflow(page)
      await page.locator('[data-dock]').getByRole('button', { name: 'Invite a person' }).click()
      await expect(page.getByRole('dialog', { name: 'Invite a person' })).toBeVisible()
    })
  }
})
