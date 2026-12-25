// spec: specs/shell/auth-session.md

import { test as unauthedTest, expect as unauthedExpect } from '@playwright/test'
import { test, expect } from '../../fixtures/test'

// Scenarios 1–2 exercise the UNauthenticated boundary — plain @playwright/test,
// no seeded session, no API mocks needed (public surfaces + guard redirect).

unauthedTest.describe('Login surface', () => {
  unauthedTest('Login page renders the sign-in form', async ({ page }) => {
    await page.goto('/login')
    await unauthedExpect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    await unauthedExpect(page.getByLabel(/email/i)).toBeVisible()
    await unauthedExpect(page.getByLabel(/^password/i)).toBeVisible()
  })
})

unauthedTest.describe('Protected-route guard', () => {
  unauthedTest('Unauthenticated protected route redirects to /login', async ({ page }) => {
    await page.goto('/home')
    await page.waitForURL('**/login')
    await unauthedExpect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  })
})

test.describe('Seeded session', () => {
  test('Seeded TenantAdmin session lands on the dashboard @smoke', async ({ page }) => {
    await page.goto('/home')
    await expect(page.getByRole('complementary', { name: 'Navigation', exact: true })).toBeVisible()
    expect(new URL(page.url()).pathname).toBe('/home')
  })
})

test.describe('Shared device (S1-10, H5)', () => {
  test('signing out leaves no draft or user-scoped key on the device; the theme stays', async ({ page }) => {
    await page.goto('/home')
    await expect(page.getByRole('complementary', { name: 'Navigation', exact: true })).toBeVisible()
    await page.evaluate(() => {
      const owner = { userId: 'e2e-tenant-admin', tenantId: 'tenant-e2e' }
      localStorage.setItem('attendance:school-e2e:sec-1:2026-12-06', JSON.stringify({ entries: [], lastSavedAt: 1, dirty: false, owner }))
      localStorage.setItem('exam-marks:ex-1:ec-1:6', JSON.stringify({ edits: { e1: { total: '40' } }, at: Date.now(), owner }))
      sessionStorage.setItem('payment_verified_cs_1', '{}')
      localStorage.setItem('edforge-theme', JSON.stringify({ state: { theme: 'dark', contrast: 'system', glass: 'clear' }, version: 2 }))
    })

    // The e2e tenant may come up in Nepali: match the menu in either language.
    await page.getByRole('button', { name: /^(Your account|तपाईंको खाता)/ }).click()
    await page.getByRole('button', { name: /^(Sign out|साइन आउट)$/ }).click()
    await page.waitForURL((url) => url.pathname !== '/home')

    // Sign-out can redirect more than once (/home → / → /login); a read that
    // lands mid-navigation loses its context, so poll until the page settles.
    const read = () =>
      page.evaluate(() => ({
        local: Object.keys(localStorage).filter((k) => /^(attendance:|exam-marks:|edforge-active-school-)/.test(k)),
        session: Object.keys(sessionStorage).filter((k) => /^(payment_verified_|edforge-school-session)/.test(k)),
        theme: localStorage.getItem('edforge-theme'),
      })).catch(() => null)
    await expect.poll(async () => {
      const left = await read()
      return left && { local: left.local, session: left.session }
    }).toEqual({ local: [], session: [] })
    // The theme store's own key (a device setting) survives, with the choice in it (#1607).
    await expect.poll(async () => (await read())?.theme ?? '').toContain('"theme":"dark"')
  })
})
