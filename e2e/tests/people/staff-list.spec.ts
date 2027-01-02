// spec: approved design 2.0.1, people-staff-staff (modules/people/staff/staff.html)
// fixture: e2e/fixtures/sample-school.ts (test-utils/mocks/sample-school.ts)
//
// People › Staff on the US sample school, Wednesday, February 10, 2027 at 10:48 AM: 44 of 48 are
// in, three are away and Paige Lawson isn't in yet. A leader gets the Today card (who has each
// class, and Find a cover on the one that has no cover) and the day's presets; a preset filters through the URL; a row opens the quick look on a desktop and pushes the
// profile on a phone; Department and search narrow the list; offline, Mark in waits on the device
// and sends when the connection is back. Colleagues get the directory only.

import { test, expect, type E2ERole } from '../../fixtures/test'
import { mockSampleSchool } from '../../fixtures/sample-school'
import { SAMPLE, samplePersona } from '../../../test-utils/fixtures/sample-school'
import type { Page } from '@playwright/test'

const staffId = (first: string, last: string) => SAMPLE.staff.find((p) => p.firstName === first && p.lastName === last)!.id

/** Opens Staff on the sample school; returns every save of the day the page sends, which the school answers. */
async function open(page: Page, persona: string, search = ''): Promise<unknown[]> {
  const puts: unknown[] = []
  await mockSampleSchool(page, { persona })
  await page.route('**/api/schools/*/staff-attendance/*', (route) => {
    if (route.request().method() === 'PUT') puts.push(route.request().postDataJSON())
    return route.fallback()
  })
  await page.goto(`/people/staff${search}`)
  await expect(page.locator('main').getByText('Margaret Whitfield').first()).toBeVisible({ timeout: 30_000 })
  return puts
}

test.describe('People › Staff on the sample school — a leader on a desktop', () => {
  test.use({ role: samplePersona('principal').sessionRole as E2ERole })

  test('the Today card and the presets tell the same day: 48 = 44 + 3 + 1', async ({ page }) => {
    await open(page, 'principal')
    const card = page.getByRole('region', { name: 'Who is here today' })
    await expect(card.getByText('44 of 48 are in. 3 are away and Paige Lawson isn\u2019t in yet.')).toBeVisible({ timeout: 15_000 })
    for (const [label, n] of [['All', 48], ['In today', 44], ['Away', 3], ['Not marked', 1]] as const) {
      await expect(page.getByRole('button', { name: new RegExp(`^${label}\\s*${n}$`) })).toBeVisible()
    }
    await expect(page.getByRole('button', { name: /^Can't sign in/ })).toHaveCount(0)
    await expect(card.getByText('Every class is covered except Art, 6 A, in Period 2.')).toBeVisible({ timeout: 15_000 })
    await expect(card.getByText('Art, 6 A, Period 2 in Room 107 has no cover')).toBeVisible()
    await expect(card.getByRole('button', { name: 'Find a cover' })).toBeVisible()
    await expect(card.getByText('5 A goes to Kyle Lindgren')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Who is on now' })).toHaveCount(0)
  })

  test('pressing Away filters through the URL, hides the card and shows Person · Away · Classes go to · Back', async ({ page }) => {
    await open(page, 'principal')
    await page.getByRole('button', { name: /^Away\s*3$/ }).click()
    await expect(page).toHaveURL(/show=leave/)
    await expect(page.getByRole('button', { name: /^Away\s*3$/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('region', { name: 'Who is here today' })).toHaveCount(0)
    await expect(page.getByRole('columnheader', { name: 'Back' })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Classes go to' })).toBeVisible()
    await expect(page.getByRole('row', { name: /Allison Porter/ }).getByText('Tomorrow, Feb 11')).toBeVisible()
    await expect(page.getByRole('row', { name: /Ryan Doyle/ }).getByText('10 A goes to Paige Young, 11 B Science to Walter Lawson')).toBeVisible()
    await expect(page.getByRole('row', { name: /Margaret Whitfield/ })).toHaveCount(0)
  })

  test('a row opens the quick look, whose Open full page pushes the profile', async ({ page }) => {
    await open(page, 'principal')
    await page.getByRole('row', { name: /Allison Porter/ }).click()
    const id = staffId('Allison', 'Porter')
    await expect(page).toHaveURL(new RegExp(`sel=${id}`))
    const look = page.getByRole('complementary', { name: 'Staff quick look' })
    const full = look.getByRole('link', { name: 'Open full page' })
    await expect(full).toHaveAttribute('href', `/people/staff/${id}`)
    await full.click()
    await expect(page).toHaveURL(new RegExp(`/people/staff/${id}$`))
  })

  test('offline, Mark in is kept on the device as pending and sends when the connection is back', async ({ page, context }) => {
    const puts = await open(page, 'principal')
    await page.getByRole('button', { name: /^Not marked\s*1$/ }).click()
    const paige = page.getByRole('row', { name: /Paige Lawson/ })
    const mark = paige.getByRole('link', { name: 'Mark Paige Lawson in' })
    await expect(mark).toBeVisible({ timeout: 15_000 })
    await context.setOffline(true)
    await expect(page.getByText(/^No internet · as of .* · some things won’t load or save until you’re back online$/)).toBeVisible()
    await mark.click()
    await expect(paige.getByText('Saved on this phone · sends when online')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Not marked\s*1$/ })).toBeVisible()
    expect(puts).toHaveLength(0)
    await context.setOffline(false)
    await expect(page.getByRole('button', { name: /^Not marked\s*0$/ })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('button', { name: /^In today\s*45$/ })).toBeVisible()
    expect(puts).toHaveLength(1)
  })

  test('search narrows the list to the people it names', async ({ page }) => {
    await open(page, 'principal')
    await page.getByRole('searchbox').fill('Porter')
    await expect(page.getByRole('row', { name: /Allison Porter/ })).toBeVisible()
    await expect(page.getByRole('row', { name: /Margaret Whitfield/ })).toHaveCount(0)
    await expect(page).toHaveURL(/q=Porter/)
  })
})

test.describe('People › Staff on the sample school — the admin', () => {
  test.use({ role: samplePersona('admin').sessionRole as E2ERole })

  test("Can't sign in lists the two people with no login yet", async ({ page }) => {
    await open(page, 'admin')
    await page.getByRole('button', { name: /^Can't sign in\s*2$/ }).click()
    await expect(page).toHaveURL(/show=cantSignIn/)
    await expect(page.getByRole('row', { name: /Rebecca Sanders/ })).toBeVisible()
    await expect(page.getByRole('row', { name: /Walter Dawson/ })).toBeVisible()
    await expect(page.getByRole('row', { name: /Margaret Whitfield/ })).toHaveCount(0)
  })
})

test.describe('People › Staff on the sample school — a teacher', () => {
  test.use({ role: samplePersona('teacher').sessionRole as E2ERole })

  test('sees the directory only: no card, no presets, never a time or a login state', async ({ page }) => {
    await open(page, 'teacher')
    await expect(page.getByRole('columnheader', { name: 'Work email' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Who is here today' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^In today/ })).toHaveCount(0)
    await expect(page.getByRole('checkbox')).toHaveCount(0)
    await expect(page.locator('main')).not.toContainText(/\d{1,2}:\d{2}|min ago|No login yet/)
  })
})

test.describe('People › Staff on the sample school — a phone', () => {
  test.use({ role: samplePersona('principal').sessionRole as E2ERole })

  test('a row pushes the profile @phone', async ({ page }) => {
    await open(page, 'principal')
    const paige = page.getByRole('list', { name: 'Staff' }).getByRole('listitem').filter({ hasText: 'Paige Lawson' }).first()
    await paige.click()
    await expect(page).toHaveURL(new RegExp(`/people/staff/${staffId('Paige', 'Lawson')}$`))
  })

  test('the Department sheet and search narrow the list @phone', async ({ page }) => {
    await open(page, 'principal')
    // The phone keeps presets and Department in one Show sheet (the table kit).
    // The bar title says the same thing once a filter is picked, so take the list's own button.
    const show = page.getByRole('button', { name: /^Show: .*Change$/ }).and(page.locator(':not([data-bar-title])'))
    const department = (choice: string) => page.getByRole('dialog').getByRole('radiogroup', { name: 'Department' }).getByRole('radio', { name: choice })
    await show.click()
    await department('Transport').click()
    await expect(page).toHaveURL(/dept=/)
    await page.keyboard.press('Escape')
    const list = page.getByRole('list', { name: 'Staff' })
    await expect(list.getByText('Robert Turner')).toBeVisible()
    await expect(list.getByText('Margaret Whitfield')).toHaveCount(0)

    await show.click()
    await department('All').click()
    await page.keyboard.press('Escape')
    // A phone searches from the dock (DK-13).
    await page.locator('[data-dock-search]').click()
    await page.getByRole('searchbox').fill('Lawson')
    await expect(list.getByText('Paige Lawson')).toBeVisible()
    await expect(list.getByText('Margaret Whitfield')).toHaveCount(0)
  })
})
