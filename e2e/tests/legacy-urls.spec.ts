// S2-01: every old URL in the legacy table, opened on the built output with a
// seeded session, lands where the table says. Vitest proves each target is a
// route; only a real router run proves the shell's redirect wins over a
// module's splat.

import { test, expect } from '../fixtures/test'
import { LEGACY_REDIRECTS } from '../../apps/shell/src/router/legacy-redirects'

test.describe('Legacy URLs (S2-01)', () => {
  for (const entry of LEGACY_REDIRECTS) {
    const query = new URLSearchParams({ ...(entry.when ?? {}), ...(entry.keepSearch ? { keep: '1' } : {}) })
    // A `$sectionId` segment is opened with a sample id and must arrive in the target.
    // A last bare `$` (a deleted area) is opened two levels deep.
    const fill = (path: string) => path.replace(/\/\$$/, '/old/page').replace(/\$[A-Za-z_]\w*/g, 'sec-legacy')
    const from = `${fill(entry.from)}${query.size ? `?${query}` : ''}`
    test(`${from} lands on ${fill(entry.to)} @smoke`, async ({ page }) => {
      await page.goto(from)
      await expect.poll(() => new URL(page.url()).pathname, { timeout: 15_000 }).toBe(fill(entry.to))
      const search = new URL(page.url()).searchParams
      if (entry.keepSearch) expect(search.get('keep')).toBe('1')
      // A `when` key is dropped unless the target sets it again (`?tab=roles` → People & access › Roles).
      for (const key of Object.keys(entry.when ?? {})) if (!entry.search?.[key]) expect(search.has(key)).toBe(false)
      for (const [key, value] of Object.entries(entry.search ?? {})) expect(search.get(key)).toBe(value)
      if (entry.hash) expect(new URL(page.url()).hash).toBe(`#${entry.hash}`)
    })
  }
})
