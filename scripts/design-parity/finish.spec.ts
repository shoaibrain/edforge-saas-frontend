/**
 * Browser-defaults finish check (G-13): run by the design-finish (Chromium) and design-finish-webkit
 * (WebKit) projects through `node scripts/design-parity/run.mjs finish`.
 *
 *   compare    each mapped capture's approved frame next to its React page; a default the design
 *              replaced and React left (scripts/design-parity/finish.mjs compareFinish) fails
 *   calibrate  DESIGN_FINISH_CALIBRATE=1: each frame against itself with one browser default put
 *              back (FINISH_DRIFTS); every planted default must fail, and the frame must pass itself
 *
 * Rows go to $DESIGN_PARITY_OUT/finish.jsonl, one per capture, device, theme and browser.
 */
import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { MAP, OUT, designUrl, openDesign, openReact, screens, themesFor, viewport, type Device, type Screen } from './common'
import { FINISH_DRIFTS, compareFinish, finishProbe } from './finish.mjs'

mkdirSync(OUT, { recursive: true })
const record = (row: Record<string, unknown>) => appendFileSync(join(OUT, 'finish.jsonl'), JSON.stringify(row) + '\n')
const CALIBRATE = process.env.DESIGN_FINISH_CALIBRATE === '1'
const CALIBRATION_SCREENS = (process.env.DESIGN_FINISH_SCREENS ?? 'shell-today-today,academics-students-list,shell-calendar-week').split(',')

type Probe = Awaited<ReturnType<typeof finishProbe>>
const probe = (page: Page): Promise<Probe> => page.evaluate(finishProbe)

function designScreen(id: string): Screen {
  const e = MAP.screens[id]
  if (!e) throw new Error(`finish: ${id} is not in map.json`)
  return { ...e, id, route: e.route ?? '/', persona: e.persona ?? 'admin', role: MAP.personas[e.persona ?? 'admin'] ?? 'TenantAdmin' }
}

if (CALIBRATE) {
  for (const id of CALIBRATION_SCREENS) {
    const s = designScreen(id)
    for (const d of s.devices as Device[]) {
      for (const theme of ['light', 'dark']) {
        test(`finish calibrate ${id} ${d} ${theme}`, async ({ page, browserName }) => {
          await page.setViewportSize(viewport(d))
          await page.emulateMedia({ colorScheme: theme as 'light' | 'dark' })
          await openDesign(page, designUrl(s, d, theme, 'en'))
          const base = await probe(page)
          const self = compareFinish(base, await probe(page))
          record({ check: 'finish-self', id, device: d, theme, browser: browserName, failed: self.map((f) => f.name), ok: self.length === 0 })
          const missed: string[] = []
          for (const [drift, css] of Object.entries(FINISH_DRIFTS)) {
            if (drift === 'default-focus-ring' && !base.focus) {
              record({ check: 'finish-drift', id, drift, device: d, theme, browser: browserName, failed: [], ok: true, expect: 'not applicable: nothing on this frame takes focus' })
              continue
            }
            await openDesign(page, designUrl(s, d, theme, 'en'))
            await page.addStyleTag({ content: css })
            const failed = compareFinish(base, await probe(page))
            const ok = failed.length > 0
            record({ check: 'finish-drift', id, drift, device: d, theme, browser: browserName, failed: failed.map((f) => f.name), ok })
            if (!ok) missed.push(drift)
          }
          expect(self.map((f) => f.name), 'a frame must pass against itself').toEqual([])
          expect(missed, 'every planted browser default must fail').toEqual([])
        })
      }
    }
  }
} else {
  for (const s of screens()) {
    for (const d of s.devices as Device[]) {
      for (const theme of themesFor(s, ['light', 'dark'])) {
        test(`finish ${s.id} ${d} ${theme}`, async ({ browser, browserName }) => {
          const ctx = await browser.newContext({ viewport: viewport(d), colorScheme: theme as 'light' | 'dark', serviceWorkers: 'block' })
          const page = await ctx.newPage()
          await openDesign(page, designUrl(s, d, theme, 'en'))
          const design = await probe(page)
          await openReact(page, s, d)
          const react = await probe(page)
          const failed = compareFinish(design, react)
          record({ check: 'finish', id: s.id, device: d, theme, browser: browserName, failed, ok: failed.length === 0 })
          await ctx.close()
          expect(failed.map((f) => f.name)).toEqual([])
        })
      }
    }
  }
}
