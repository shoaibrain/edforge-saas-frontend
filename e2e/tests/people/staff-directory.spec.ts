// spec: specs/people/staff-directory.md
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).
//
// People › Staff on the page kit: the band agrees with the rows, flags and
// chips filter through the URL, the quick look offers the one next step, and
// ticking rows docks "Give N logins", which sends one POST per person.

import { test, expect } from '../../fixtures/test'
import { collectConsoleErrors, expectNoConsoleErrors } from '../../fixtures/roles'
import { mockPeopleApi } from '../../fixtures/people'

test.describe('People › Staff', () => {
  test.beforeEach(async ({ page }) => {
    await mockPeopleApi(page)
  })

  test('band, chips and rows agree @smoke', async ({ page }) => {
    const errors = await collectConsoleErrors(page)
    await page.goto('/people/staff')

    await expect(page.getByRole('heading', { name: 'Staff' })).toBeAttached()
    const band = page.getByRole('region', { name: 'Staff at a glance' })
    await expect(band).toBeVisible()
    // 12 on file: 10 on staff, 2 left; Anita (sick) and Manisha (maternity) away.
    await expect(page.getByRole('button', { name: /^On staff 10$/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^On leave 2$/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Left 2$/ })).toBeVisible()
    await expect(band.getByRole('button', { name: /1\s*left, still signs in/ })).toBeVisible()
    await expect(page.getByRole('row', { name: /Anita Gurung/ }).getByText('Sick')).toBeVisible()

    await expectNoConsoleErrors(errors.filter((e) => !e.includes('Failed to load resource')))
  })

  test('a flag filters through the URL and opens the person with the next step', async ({ page }) => {
    await page.goto('/people/staff')
    await page.getByRole('region', { name: 'Staff at a glance' }).getByRole('button', { name: /no login/ }).click()
    await expect(page).toHaveURL(/flag=nologin/)
    await expect(page.getByRole('row', { name: /Prakash Adhikari/ })).toBeVisible()
    await expect(page.getByRole('row', { name: /Anita Gurung/ })).toHaveCount(0)

    await page.getByRole('row', { name: /Prakash Adhikari/ }).click()
    await expect(page).toHaveURL(/sel=staff-prakash/)
    const look = page.getByRole('complementary', { name: 'Staff quick look' })
    await expect(look.getByText("Prakash can't sign in yet.")).toBeVisible()
    await expect(look.getByRole('button', { name: 'Give login' })).toBeVisible()
    await expect(look.getByRole('button', { name: 'Open full profile' })).toBeVisible()
  })

  test('ticking rows docks Give N logins, one POST per person', async ({ page }) => {
    const posts: string[] = []
    await page.route('**/api/staff/*/account', (r) => {
      posts.push(new URL(r.request().url()).pathname.split('/').slice(-2)[0])
      return r.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ staffId: 'x', userId: 'u', created: true }) })
    })
    await page.goto('/people/staff')
    await page.getByRole('checkbox', { name: 'Select Prakash Adhikari' }).check()
    await page.getByRole('checkbox', { name: 'Select Chandra Adhikari' }).check()
    await page.getByRole('checkbox', { name: 'Select Anita Gurung' }).check()
    const dock = page.getByRole('toolbar', { name: 'Selected staff' })
    await dock.getByRole('button', { name: 'Give 2 logins' }).click()
    await expect(page.getByText('Logins sent to 2 people')).toBeVisible()
    expect(posts.sort()).toEqual(['staff-chandra', 'staff-prakash'])
  })
})

test.describe('People › Staff — empty', () => {
  test.beforeEach(async ({ page }) => {
    await mockPeopleApi(page, { empty: true })
  })

  test('says nobody is on file yet', async ({ page }) => {
    await page.goto('/people/staff')
    await expect(page.getByText('Nobody on file yet')).toBeVisible()
  })
})
