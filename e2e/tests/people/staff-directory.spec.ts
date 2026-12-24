// spec: specs/people/staff-directory.md
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).
//
// People › Staff directory (P3): leaders see Today and Last seen; presets filter through the URL; the quick look carries the leave taken
// this year; ticking rows offers Give logins, one POST per person. Colleagues
// see the plain directory: Classes and Work email, no presets, presence as words only.
// No one sees a who-is-on-now strip or an online count (design 2.0.1, PC-6).

import { test, expect } from '../../fixtures/test'
import { collectConsoleErrors, expectNoConsoleErrors } from '../../fixtures/roles'
import { mockPeopleApi } from '../../fixtures/people'

test.describe('People › Staff', () => {
  test.beforeEach(async ({ page }) => {
    await mockPeopleApi(page)
  })

  test('header, presets and rows agree, with no online count @smoke', async ({ page }) => {
    const errors = await collectConsoleErrors(page)
    await page.goto('/people/staff')

    await expect(page.getByRole('heading', { name: 'Staff' })).toBeAttached()
    // 12 on file, 10 on staff (two left); Bikash and Anita opened EdForge in the last few minutes.
    await expect(page.getByText('10 people')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Who is on now' })).toHaveCount(0)
    await expect(page.getByText(/on EdForge right now/)).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^All\s*10$/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Away\s*3$/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Can't sign in\s*4$/ })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Last seen' })).toBeVisible()
    await expect(page.getByRole('row', { name: /Anita Gurung/ }).getByText('On now')).toBeVisible()
    await expect(page.getByRole('row', { name: /Prakash Adhikari/ }).getByText('No login yet')).toBeVisible()

    await expectNoConsoleErrors(errors.filter((e) => !e.includes('Failed to load resource')))
  })

  test('a preset filters through the URL and the quick look opens', async ({ page }) => {
    await page.goto('/people/staff')
    await page.getByRole('button', { name: /^Can't sign in\s*4$/ }).click()
    await expect(page).toHaveURL(/show=cantSignIn/)
    await expect(page.getByRole('row', { name: /Prakash Adhikari/ })).toBeVisible()
    await expect(page.getByRole('row', { name: /Anita Gurung/ })).toHaveCount(0)

    await page.getByRole('button', { name: /^All\s*10$/ }).click()
    await page.getByRole('row', { name: /Anita Gurung/ }).click()
    await expect(page).toHaveURL(/sel=staff-anita/)
    const look = page.getByRole('complementary', { name: 'Staff quick look' })
    await expect(look.getByText('Last seen')).toBeVisible()
    // Anita has no leave taken or ahead, so the line is left out, as the frame draws it.
    await expect(look.getByText('Leave this year')).toHaveCount(0)
    await expect(look.getByText('985•• ••• 021')).toBeVisible()
    await expect(look.getByRole('link', { name: 'Open full page' })).toHaveAttribute('href', '/people/staff/staff-anita')
    await expect(look.getByRole('button', { name: 'Record leave' })).toBeVisible()
  })

  test('ticking rows offers Give logins, one POST per person without a login', async ({ page }) => {
    const posts: string[] = []
    await page.route('**/api/staff/*/account', (r) => {
      posts.push(new URL(r.request().url()).pathname.split('/').slice(-2)[0])
      return r.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ staffId: 'x', userId: 'u', created: true }) })
    })
    await page.goto('/people/staff')
    await page.getByRole('checkbox', { name: 'Select Prakash Adhikari' }).check()
    await page.getByRole('checkbox', { name: 'Select Chandra Adhikari' }).check()
    await page.getByRole('checkbox', { name: 'Select Anita Gurung' }).check()
    await page.getByRole('button', { name: 'Give logins' }).click()
    await expect(page.getByText('Logins sent to 2 people')).toBeVisible()
    expect(posts.sort()).toEqual(['staff-chandra', 'staff-prakash'])
  })
})

test.describe('People › Staff — a colleague', () => {
  test.use({ role: 'Teacher' })

  test('sees Classes and Work email, no presets, and presence as words only', async ({ page }) => {
    await mockPeopleApi(page)
    await page.goto('/people/staff')
    await expect(page.getByRole('columnheader', { name: 'Work email' })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Last seen' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Away/ })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Who is on now' })).toHaveCount(0)
    await expect(page.getByRole('row', { name: /Anita Gurung/ }).getByText('anita.gurung@e2e.edforge.test')).toBeVisible()
    for (const row of await page.getByRole('row').all()) await expect(row).not.toContainText(/\d{1,2}:\d{2}/)
  })
})

test.describe('People › Staff — empty', () => {
  test.beforeEach(async ({ page }) => {
    await mockPeopleApi(page, { empty: true })
  })

  test('says no staff are added yet', async ({ page }) => {
    await page.goto('/people/staff')
    await expect(page.getByText('No staff added yet')).toBeVisible()
  })
})
