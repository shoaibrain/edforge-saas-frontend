// spec: specs/people/staff-directory.md
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).
//
// People › Staff directory (P3): leaders see who is on now, Today and Last
// seen; presets filter through the URL; the quick look carries the leave taken
// this year; ticking rows offers Give logins, one POST per person. Colleagues
// see the plain directory: Classes and Work email, no presets, no presence.

import { test, expect } from '../../fixtures/test'
import { collectConsoleErrors, expectNoConsoleErrors } from '../../fixtures/roles'
import { mockPeopleApi } from '../../fixtures/people'

test.describe('People › Staff', () => {
  test.beforeEach(async ({ page }) => {
    await mockPeopleApi(page)
  })

  test('header, who is on now, presets and rows agree @smoke', async ({ page }) => {
    const errors = await collectConsoleErrors(page)
    await page.goto('/people/staff')

    await expect(page.getByRole('heading', { name: 'Staff' })).toBeAttached()
    // 12 on file, 10 on staff (two left); Bikash and Anita opened EdForge in the last few minutes.
    await expect(page.getByText('10 people')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Who is on now' }).getByText('2 on EdForge right now')).toBeVisible()
    await expect(page.getByRole('button', { name: /^All\s*10$/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^On leave\s*2$/ })).toBeVisible()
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
    await expect(look.getByText('Leave this year')).toBeVisible()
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
    const presence: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('/users/summary')) presence.push(r.url())
    })
    await mockPeopleApi(page)
    await page.goto('/people/staff')
    await expect(page.getByRole('columnheader', { name: 'Work email' })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Last seen' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^On leave/ })).toHaveCount(0)
    // C6: every persona sees who is on, but a colleague gets words, never clock times.
    const strip = page.getByRole('region', { name: 'Who is on now' })
    await expect(strip).toBeVisible()
    await expect(strip).not.toContainText(/\d{1,2}:\d{2}/)
    await expect(page.getByRole('row', { name: /Anita Gurung/ }).getByText('anita.gurung@e2e.edforge.test')).toBeVisible()
    // R-64 reads the presence summary for every persona; the page turns it into words for colleagues.
    expect(presence.length).toBeGreaterThan(0)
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
