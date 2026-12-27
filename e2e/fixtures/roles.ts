/**
 * Role session fixture — seeds an authenticated EdForge session for any of the
 * 10 E2E roles (TenantAdmin + 9 school roles): the auth snapshot in
 * localStorage and the app store's cookie (see attendance.ts).
 *
 * The cookie is scoped to the run's target origin (PLAYWRIGHT_BASE_URL), and the
 * init script runs on whatever origin loads, so the same fixture works against
 * localhost dev servers and Vercel Previews.
 *
 * A seeded session only satisfies frontend UI-state trust — pair it with
 * `mockShellApi` (network.ts) so no real API call can 401 and invalidate the
 * session. Prefer importing the combined fixture from `e2e/fixtures/test.ts`.
 */

import { expect, type Page } from '@playwright/test'
import { authStorageInitScript, cookiesForRole, roleSlug, E2E_ROLES, E2E_TENANT, ROLE_USERS } from './role-data.mjs'
import type { E2ERole } from './role-data.mjs'

export { E2E_ROLES, E2E_TENANT, ROLE_USERS, roleSlug }
export type { E2ERole }

const TARGET_URL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000'

export interface SeedSessionOptions {
  theme?: 'light' | 'dark'
  /** The origin under test; defaults to PLAYWRIGHT_BASE_URL. The preview project passes its PREVIEW_URL. */
  baseURL?: string
}

export async function seedRoleSession(
  page: Page,
  role: E2ERole,
  opts: SeedSessionOptions = {},
): Promise<void> {
  await page.context().addCookies(cookiesForRole(role, opts.baseURL ?? TARGET_URL, opts))
  await page.addInitScript(...authStorageInitScript(role))
  // Without a real Cognito session, the auth store's initializeAuth() would
  // re-derive auth from Amplify after mount and null out the seeded user
  // (clobbering the sidebar/ABAC context). The session-invalidated flag is the
  // store's own "don't re-derive" seam (auth.store.ts) — setting it preserves
  // the persisted state for the whole test. Nothing else reads the flag
  // except the login page (which clears it).
  await page.addInitScript(() => {
    sessionStorage.setItem('edforge-session-invalidated', 'true')
  })
}

/** Safari says this of the viewport tag's `interactive-widget`, which it ignores. */
export const SAFARI_VIEWPORT_NOTE = 'Viewport argument key "interactive-widget" not recognized'

export async function collectConsoleErrors(page: Page): Promise<string[]> {
  const consoleErrors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes(SAFARI_VIEWPORT_NOTE)) {
      consoleErrors.push(message.text())
    }
  })
  page.on('pageerror', (error) => {
    consoleErrors.push(error.message)
  })
  return consoleErrors
}

export async function expectNoConsoleErrors(consoleErrors: string[]): Promise<void> {
  expect(consoleErrors, consoleErrors.join('\n')).toHaveLength(0)
}
