/**
 * Extended Playwright test for agent-generated EdForge suites.
 *
 * Every test gets an authenticated, fully API-mocked session for a chosen
 * role before the page ever navigates:
 *
 *   import { test, expect } from '../../fixtures/test'
 *
 *   test.describe('teacher view', () => {
 *     test.use({ role: 'Teacher' })
 *     test('sees classrooms', async ({ page }) => { ... })
 *   })
 *
 * Fixtures:
 *   - role     option fixture, default 'TenantAdmin' (any of the 10 E2E roles)
 *   - strictApi option fixture, default false — when true, the test fails if
 *     any API call was only handled by the catch-all mock (coverage honesty)
 *   - captured  the CapturedTraffic recorder from mockShellApi (assert writes)
 *   - language option fixture, default 'en' — the device language the page
 *     starts in. The mocked workspace's default is ne-NP and the mocked
 *     preferences hold no saved language, so without a device choice the
 *     sign-in language (apps/shell/src/hooks/useLanguagePreference.ts) follows
 *     the workspace once its settings load and English specs raced Nepali.
 *     'en' / 'ne' seed the device choice; 'workspace' leaves it unset.
 *   - every test fails if the page requests a host outside ALLOWED_HOSTS
 *     (privacy: no name or id may reach a third party, e.g. an avatar API),
 *     or loads an avatar image from anywhere but a same-origin, hash-seeded
 *     `/avatar/v1/<style>/<seed>.svg`
 *
 * Never import raw @playwright/test for authenticated surfaces — an unmocked
 * 401 invalidates the seeded session (apps/shell/src/lib/api.ts).
 */

import { test as base, expect } from '@playwright/test'
import { schoolProblem } from '../../test-utils/mocks/school-check'
import { seedRoleSession } from './roles'
import { mockShellApi, type CapturedTraffic } from './network'
import type { E2ERole } from './role-data.mjs'

// The app under test, its mocked API and auth hosts. Extra hosts for a run
// against a deployed preview: E2E_ALLOWED_HOSTS=host1,host2.
const ALLOWED_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  new URL(process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000').hostname,
  // Webfonts: static files, no tenant data in the URL.
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  ...(process.env.E2E_ALLOWED_HOSTS ?? '').split(',').map((h) => h.trim()).filter(Boolean),
])

function isAllowedRequest(url: string, appHost: string): boolean {
  const { protocol, hostname } = new URL(url)
  if (protocol === 'data:' || protocol === 'blob:' || protocol === 'about:') return true
  return hostname === appHost || ALLOWED_HOSTS.has(hostname) || hostname.endsWith('.localhost')
}

const AVATAR_PATH = /^\/avatar\/v1\/(adventurer|lorelei)\/[0-9a-f]{32}\.svg$/

function isAvatarViolation(url: string, appOrigin: string): boolean {
  const u = new URL(url)
  if (u.protocol === 'data:' || u.protocol === 'blob:') return false
  if (!/avatar|seed=/i.test(u.pathname + u.search + u.hostname)) return false
  return u.origin !== appOrigin || !AVATAR_PATH.test(u.pathname) || u.search !== ''
}

interface EdforgeFixtures {
  role: E2ERole
  strictApi: boolean
  /** The seeded colour theme (the app cookie), for light and dark screenshots. */
  theme: 'light' | 'dark'
  /** The device language the page starts in; 'workspace' lets the workspace default (ne-NP) decide. */
  language: 'en' | 'ne' | 'workspace'
  captured: CapturedTraffic
}

export const test = base.extend<EdforgeFixtures>({
  role: ['TenantAdmin', { option: true }],
  strictApi: [false, { option: true }],
  theme: ['light', { option: true }],
  language: ['en', { option: true }],

  // auto:true seeds the session + mocks for every test, even ones that never
  // read `captured` directly.
  captured: [
    async ({ page, role, strictApi, theme, language, baseURL }, use) => {
      const appUrl = new URL(baseURL ?? 'http://localhost:3000')
      const appOrigin = appUrl.origin
      const thirdParty: string[] = []
      const badAvatars: string[] = []
      // Seen as the page sends them, so a spec's own route handler can't skip the check.
      const noSchool: string[] = []
      page.on('request', (req) => {
        if (new URL(req.url()).pathname.startsWith('/api/')) {
          let body: unknown
          try { body = req.postDataJSON() } catch { body = undefined }
          const found = schoolProblem(req.method(), req.url(), body)
          if (found) noSchool.push(`${found.route}: ${found.why} (${req.url()})`)
        }
        if (!isAllowedRequest(req.url(), appUrl.hostname)) thirdParty.push(req.url())
        if (req.resourceType() === 'image' && isAvatarViolation(req.url(), appOrigin)) badAvatars.push(req.url())
      })
      await seedRoleSession(page, role, { theme, baseURL: appOrigin })
      if (language !== 'workspace') {
        // Seeded once: a choice the test makes in the page (or a later init script) is kept.
        await page.addInitScript((lang) => {
          if (window.localStorage.getItem('edforge-language-choice')) return
          window.localStorage.setItem('edforge-language-choice', lang)
          window.localStorage.setItem('edforge-language', lang)
        }, language)
      }
      const captured = await mockShellApi(page, role)
      await use(captured)
      expect(noSchool, `The server would refuse these requests:\n${noSchool.join('\n')}`).toEqual([])
      expect(thirdParty, `Requests to hosts outside the e2e allowlist:\n${thirdParty.join('\n')}`).toEqual([])
      expect(badAvatars, `Avatar images not from same-origin /avatar/v1/<style>/<seed>.svg:\n${badAvatars.join('\n')}`).toEqual([])
      if (strictApi) {
        expect(
          captured.unmocked,
          `Unmocked API calls (add routes to e2e/fixtures/network.ts or the suite's own mock layer):\n${captured.unmocked.join('\n')}`,
        ).toEqual([])
      }
    },
    { auto: true },
  ],
})

export { expect }
export type { E2ERole, CapturedTraffic }
