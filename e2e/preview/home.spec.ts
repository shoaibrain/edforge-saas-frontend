/**
 * Preview smoke (S0-05): `/home` renders signed in on the built deploy at
 * phone, tablet and desktop width.
 *
 *   PREVIEW_URL=https://<branch preview> pnpm test:e2e:preview
 *   pnpm test:e2e:preview            # no PREVIEW_URL: the build on :3000
 */

import { test, expect } from '../fixtures/test'
import { SIZES, openSignedIn, type SizeName } from './harness'

for (const size of Object.keys(SIZES) as SizeName[]) {
  test(`/home renders signed in at ${size} width`, async ({ page, captured }, testInfo) => {
    await openSignedIn(page, '/home', size)
    await expect(page.getByRole('heading').first()).toBeVisible()
    await testInfo.attach(`home-${size}.png`, { body: await page.screenshot(), contentType: 'image/png' })
    expect([...new Set(captured.unmocked)], 'API calls only the catch-all answered').toEqual([])
  })
}
