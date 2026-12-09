/**
 * Preview harness (S0-05, #804): open a route on a built deploy — the Vercel
 * preview of the integration branch (PREVIEW_URL), or the CI build output on
 * localhost when no preview is reachable — with a mocked signed-in session
 * and the parity school served at production scale. No real login, no tenant
 * data: every API call is answered in the browser.
 */

import type { Page } from '@playwright/test'
import { expect } from '../fixtures/test'
import { mockSchoolAtScale } from '../fixtures/scale'

export const SIZES = {
  phone: { width: 375, height: 812 },
  tablet: { width: 820, height: 1180 },
  desktop: { width: 1280, height: 800 },
} as const
export type SizeName = keyof typeof SIZES

/**
 * Open `route` signed in at `size` and wait until the app has rendered a page
 * (the start loader is gone and the URL did not bounce to sign-in).
 */
export async function openSignedIn(page: Page, route: string, size: SizeName): Promise<void> {
  await mockSchoolAtScale(page)
  await page.setViewportSize(SIZES[size])
  await page.goto(route)
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => undefined)
  await expect(page, `${route} bounced to sign-in: the mocked session did not hold`).not.toHaveURL(/\/login/)
  await expect(page.locator('main').first()).toBeVisible({ timeout: 15_000 })
}
