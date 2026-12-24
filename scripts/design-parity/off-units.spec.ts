/**
 * The proof that a unit switched off in a place's roles.ts is not drawn by its v2 page (gate part 2c).
 * A unit is one screen for one role. For each capture DESIGN_OFF_UNITS names (reach.mjs offUnits: a role
 * the v2 page is shown to, a screen not on for it), the capture is opened as map.json says, on every device
 * it lists, in light, and no element of the page may carry data-unit="<screen id>".
 * - The page's own view (no open, no steps): the old page must draw it. PlacePage marks a v2 page on
 *   <html data-v2-place>.
 * - A panel (opened by open/steps): no button may lead nowhere. Its button must open another existing page
 *   (another path, not the not-found page), which the verifier checks does the same job. A button missing
 *   or opening nothing means the panel must be on before the role.
 * Writes one JSON line per capture to DESIGN_PARITY_OUT/off-units.jsonl; it never scores.
 */

import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from '../../e2e/fixtures/test'
import { OUT, openReact, type Device, type Screen } from './common'

const MAP = JSON.parse(readFileSync(new URL('./map.json', import.meta.url), 'utf8'))
const ids = (process.env.DESIGN_OFF_UNITS ?? '').split(',').filter(Boolean)
mkdirSync(OUT, { recursive: true })

for (const id of ids) {
  // `<id>@<persona>`: a state judged as another persona (map.json `as`).
  const [base, as] = id.split('@')
  const e = MAP.screens[base]
  if (!e) continue
  const persona = as ?? e.persona
  const s: Screen = { ...e, id, persona, role: MAP.personas[persona] ?? 'TenantAdmin' }
  test.describe(id, () => {
    test.use({ role: s.role, theme: 'light', colorScheme: 'light', language: 'en', deviceScaleFactor: 1 })
    for (const d of e.devices as Device[]) test(`${id} ${d} off`, async ({ page }) => {
      const ownView = !s.open && !(s.steps ?? []).length
      const panel = ownView ? undefined : { ...s, open: undefined, steps: [] }
      if (panel) await openReact(page, panel, d)
      const before = new URL(page.url()).pathname
      const note = await openReact(page, s, d)
      const unit = base.split('--')[0]
      const drawn = await page.locator(`[data-unit="${unit}"]`).count()
      const v2 = await page.evaluate(() => document.documentElement.dataset.v2Place ?? null)
      const after = new URL(page.url()).pathname
      const lost = await page.getByText(/page not found|doesn.t exist/i).count()
      const problem = drawn
        ? `the v2 page draws ${unit} (data-unit)`
        : ownView
          ? v2 ? `the v2 page (${v2}) draws this view, not the old page` : null
          : note
            ? `its button leads nowhere (${note}): switch this panel on before the role, or make the button open the existing page that does its job`
            : after === before || lost
              ? `its button opens nothing on another page (still ${after}${lost ? ', not found' : ''}): switch this panel on before the role`
              : null
      appendFileSync(join(OUT, 'off-units.jsonl'), JSON.stringify({ id, device: d, persona: s.persona, opens: ownView ? null : after, note, problem }) + '\n')
    })
  })
}
