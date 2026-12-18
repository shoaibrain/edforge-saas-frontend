// spec: S1-17 (#822) — the service worker keeps the app shell and the hashed
// files it has used, and never a person's data: no API, avatar, AWS or Cognito
// URL ends up in CacheStorage.

import { test, expect } from '../../fixtures/test'

const ROUTES = ['/academics/students', '/academics/classrooms', '/finance/invoices', '/people/staff', '/calendar']
const NEVER = /\/api\/|\/avatar\/|amazonaws\.com|amazoncognito\.com/

test.describe('Service worker caches (S1-17)', () => {
  test('after five routes the caches hold the shell and used chunks, and no API, avatar, AWS or Cognito URL', async ({ page }) => {
    await page.goto('/home')
    await expect(page.getByRole('complementary', { name: 'Navigation', exact: true })).toBeVisible()
    // Production builds register the worker themselves (S1-18); registering here too keeps this test standalone.
    await page.evaluate(async () => {
      await navigator.serviceWorker.register('/sw.js')
      await navigator.serviceWorker.ready
    })
    await page.reload()
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)

    for (const path of ROUTES) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
    }

    const cached = await page.evaluate(async () => {
      const urls: string[] = []
      const keys = await caches.keys()
      for (const k of keys) {
        const cache = await caches.open(k)
        for (const r of await cache.keys()) urls.push(r.url)
      }
      return { keys, urls }
    })
    expect(cached.keys.sort()).toEqual([expect.stringMatching(/^edforge-shell-/), expect.stringMatching(/^edforge-static-/)])
    expect(cached.urls.filter((u) => NEVER.test(u))).toEqual([])
    expect(cached.urls.some((u) => u.endsWith('/offline.html'))).toBe(true)
    // Lazy chunks are cached when used, not precached.
    expect(cached.urls.some((u) => u.includes('/static/js/async/'))).toBe(true)
  })

  test('the production build registers the worker by itself and is installable (S1-18)', async ({ page }) => {
    await page.goto('/home')
    await expect(page.getByRole('complementary', { name: 'Navigation', exact: true })).toBeVisible()
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.reload()
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL ?? null)).toMatch(/\/sw\.js$/)
    // DevTools' own installability check (Lighthouse has no PWA category any more).
    const cdp = await page.context().newCDPSession(page)
    const { installabilityErrors } = (await cdp.send('Page.getInstallabilityErrors')) as { installabilityErrors: Array<{ errorId: string }> }
    // A Playwright context is a throwaway (incognito) profile: Chrome says so, and nothing else may be wrong.
    expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== 'in-incognito')).toEqual([])
  })
})
