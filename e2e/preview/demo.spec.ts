/**
 * Sprint demo routes on the built deploy (S0-05). Each sprint's demo names its
 * routes; run them at phone, tablet and desktop width and attach a screenshot
 * of each:
 *
 *   PREVIEW_ROUTES=/finance,/finance/payments PREVIEW_URL=… pnpm test:e2e:preview demo
 *
 * Skipped when PREVIEW_ROUTES is unset, so the smoke run stays one spec.
 */

import { test, expect } from '../fixtures/test'
import { SIZES, openSignedIn, type SizeName } from './harness'

const ROUTES = (process.env.PREVIEW_ROUTES ?? '').split(',').map((r) => r.trim()).filter(Boolean)

test.describe('sprint demo routes', () => {
  test.skip(ROUTES.length === 0, 'set PREVIEW_ROUTES to a comma-separated route list')
  for (const route of ROUTES) {
    for (const size of Object.keys(SIZES) as SizeName[]) {
      test(`${route} at ${size} width`, async ({ page, captured }, testInfo) => {
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await openSignedIn(page, route, size)
        await testInfo.attach(`${route.replace(/[^a-z0-9]+/gi, '_')}-${size}.png`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
        expect(errors, 'uncaught page errors').toEqual([])
        expect([...new Set(captured.unmocked)], 'API calls only the catch-all answered').toEqual([])
      })
    }
  }
})
