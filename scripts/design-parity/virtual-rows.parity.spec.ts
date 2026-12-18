/**
 * FS-15 scroll trace: /dev/table's 2,412 students on desktop and on a
 * mid-range phone profile (4x CPU slowdown). Scrolls the list top to bottom
 * in steps and records how many rows are in the page at each step and the
 * frame times while it scrolls. Writes virtual-rows-<device>.json into
 * DESIGN_PARITY_OUT. Runs only with DESIGN_PARITY_VIRTUAL=1:
 *
 *   DESIGN_PARITY_VIRTUAL=1 pnpm design:parity /tmp/virtual --screens none
 */

import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { test } from '../../e2e/fixtures/test'
import { mockSchoolAtScale } from '../../e2e/fixtures/scale'
import { SCHOOL_DAY } from '../../e2e/fixtures/core-routes'
import { OUT, viewport, type Device } from './common'

const RUN = process.env.DESIGN_PARITY_VIRTUAL === '1'

test.describe('virtual rows (FS-15)', () => {
  test.skip(!RUN, 'set DESIGN_PARITY_VIRTUAL=1')
  test.use({ role: 'TenantAdmin', deviceScaleFactor: 1 })

  for (const [d, slow] of [['desktop', 1], ['phone', 4]] as [Device, number][]) {
    test(`2,412 students scroll on ${d}${slow > 1 ? ` at ${slow}x slower CPU` : ''}`, async ({ page }) => {
      test.setTimeout(180_000)
      await page.setViewportSize(viewport(d))
      await mockSchoolAtScale(page, 'TenantAdmin', { today: SCHOOL_DAY, size: 'parity' })
      await page.goto('/dev/table?persona=admin&state=big')
      const row = d === 'phone' ? '[data-table] [role="list"] [data-row-id]' : 'tr[data-row-id]'
      await expect(page.locator(row).first()).toBeVisible({ timeout: 60_000 })
      if (slow > 1) {
        const cdp = await page.context().newCDPSession(page)
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow })
      }
      const trace = await page.evaluate(async (sel) => {
        const first = document.querySelector(sel) as HTMLElement
        let sc: HTMLElement | null = first.parentElement
        while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement
        const target = sc ?? document.scrollingElement!
        const frames: number[] = []
        let last = performance.now()
        let on = true
        const tick = (t: number) => {
          frames.push(t - last)
          last = t
          if (on) requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
        const counts: number[] = []
        const height = target.scrollHeight
        for (let y = 0; y < height; y += 400) {
          target.scrollTop = y
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
          counts.push(document.querySelectorAll(sel).length)
        }
        on = false
        target.scrollTop = target.scrollHeight
        await new Promise((r) => setTimeout(r, 600))
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        const lastRow = Array.from(document.querySelectorAll(sel)).pop()?.getAttribute('data-row-id')
        const sorted = frames.slice(2).sort((a, b) => a - b)
        const pct = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0
        return { height, steps: counts.length, maxRows: Math.max(...counts), meanRows: counts.reduce((a, b) => a + b, 0) / counts.length, lastRow, frames: sorted.length, p50: pct(0.5), p95: pct(0.95), worst: sorted[sorted.length - 1] ?? 0 }
      }, row)
      writeFileSync(join(OUT, `virtual-rows-${d}.json`), JSON.stringify({ device: d, cpuSlowdown: slow, ...trace }, null, 2))
      expect(trace.maxRows).toBeLessThan(60)
      expect(trace.lastRow).toBe('2411')
    })
  }
})
