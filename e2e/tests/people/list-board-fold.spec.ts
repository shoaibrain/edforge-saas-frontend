// spec: S8 exit measurement (#792): the first data row above the fold
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).
//
// Staff, Leave and Users & access on the list board: at 1280×800 and
// 820×1180 the first data row starts inside the viewport, and each list
// shows the 25-row pager rather than growing the page.

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'

const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 820, height: 1180 },
]

function account(i: number) {
  const n = String(i).padStart(2, '0')
  return {
    userId: `user-${n}`,
    email: `person${n}@school.example`,
    firstName: `Person`,
    lastName: n,
    globalRole: 'TenantUser',
    status: 'active',
    accountStatus: 'active',
    schoolRoles: [],
    createdAt: '2026-11-01T06:00:00.000Z',
    updatedAt: '2026-11-01T06:00:00.000Z',
  }
}

test.describe('List board: first row above the fold', () => {
  test.beforeEach(async ({ page }) => {
    await mockPeopleApi(page)
    // Users & access: 30 accounts, paged by the server's limit and cursor.
    await page.route('**/api/users?**', (r) => {
      if (r.request().method() !== 'GET') return r.fallback()
      const url = new URL(r.request().url())
      const limit = Number(url.searchParams.get('limit') ?? 50)
      const from = Number(url.searchParams.get('cursor') ?? 0)
      const all = Array.from({ length: 30 }, (_, i) => account(i))
      const items = all.slice(from, from + limit)
      const more = from + limit < all.length
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items, hasMore: more, ...(more ? { lastEvaluatedKey: String(from + limit) } : {}) }) })
    })
  })

  for (const vp of VIEWPORTS) {
    test(`Staff, Leave and Users & access at ${vp.width}×${vp.height}`, async ({ page }, info) => {
      await page.setViewportSize(vp)
      const lists = [
        { route: '/people/staff', row: page.getByRole('grid', { name: 'Staff' }).getByRole('row').nth(1) },
        { route: '/people/leave', row: page.getByRole('region', { name: /^Waiting for you/ }).getByRole('link').first() },
        { route: '/settings/organization/access', row: page.locator('[data-table="settings.access.admin"] tbody tr').first() },
      ]
      const measured: string[] = []
      for (const list of lists) {
        await page.goto(list.route)
        await expect(list.row).toBeVisible()
        const box = (await list.row.boundingBox())!
        measured.push(`${list.route}: first row top ${Math.round(box.y)} px of ${vp.height}`)
        expect(box.y + Math.min(box.height, 52), `${list.route} first row is above the fold`).toBeLessThanOrEqual(vp.height)
      }
      await info.attach('fold', { body: measured.join('\n'), contentType: 'text/plain' })
      console.log(`[fold ${vp.width}x${vp.height}]\n${measured.join('\n')}`)
    })
  }

  test('Users & access reads one server page and pages by cursor', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/settings/organization/access')
    const rows = page.locator('[data-table="settings.access.admin"] tbody tr')
    await expect(rows).toHaveCount(25)
    await page.getByRole('button', { name: /^Next/ }).click()
    await expect(rows).toHaveCount(5)
    await expect(page.getByText('Page 2')).toBeVisible()
  })
})
