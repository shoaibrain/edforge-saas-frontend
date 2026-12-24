/**
 * The proof that a unit switched off in a place's roles.ts is not drawn by its v2 page (gate part 2c).
 * A unit is one screen for one role. For each capture DESIGN_OFF_UNITS names (reach.mjs offUnits: a role
 * the v2 page is shown to, a screen not on for it), the capture is opened as map.json says, on desktop in
 * light, and no element of the page may carry data-unit="<screen id>". When the screen is the page's own
 * view (no open, no steps), the old page must draw it: PlacePage marks the v2 page on <html data-v2-place>.
 * Writes one JSON line per capture to DESIGN_PARITY_OUT/off-units.jsonl; it never scores.
 */

import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from '../../e2e/fixtures/test'
import { OUT, openReact, type Screen } from './common'

const MAP = JSON.parse(readFileSync(new URL('./map.json', import.meta.url), 'utf8'))
const ids = (process.env.DESIGN_OFF_UNITS ?? '').split(',').filter(Boolean)
mkdirSync(OUT, { recursive: true })

for (const id of ids) {
  const e = MAP.screens[id]
  if (!e) continue
  const s: Screen = { ...e, id, devices: ['desktop'], persona: e.persona, role: MAP.personas[e.persona] ?? 'TenantAdmin' }
  test.describe(id, () => {
    test.use({ role: s.role, theme: 'light', colorScheme: 'light', language: 'en', deviceScaleFactor: 1 })
    test(`${id} off`, async ({ page }) => {
      const note = await openReact(page, s, 'desktop')
      const unit = id.split('--')[0]
      const drawn = await page.locator(`[data-unit="${unit}"]`).count()
      const ownView = !s.open && !(s.steps ?? []).length
      const v2 = await page.evaluate(() => document.documentElement.dataset.v2Place ?? null)
      const problem = drawn ? `the v2 page draws ${unit} (data-unit)` : ownView && v2 ? `the v2 page (${v2}) draws this view, not the old page` : null
      appendFileSync(join(OUT, 'off-units.jsonl'), JSON.stringify({ id, persona: s.persona, opened: !note, note, problem }) + '\n')
    })
  })
}
