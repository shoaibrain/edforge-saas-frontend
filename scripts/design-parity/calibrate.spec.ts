/**
 * Calibration of the parity score (W0-7): the checks calibration.json's
 * `expect` lists, so a verifier can trust a parity number.
 *
 *   self    an approved screen against a second load of itself scores >= min
 *   cross   approved Today against approved screens with other layouts scores < max
 *   broken  the React Today with its data held forever (a loading skeleton) and a
 *           blank ground: the capture is FAILED (load), and its picture, scored
 *           anyway, stays < max
 *
 *   nearMiss the approved Today with one deliberate fault (a serif font, a grey
 *           ground, everything shifted) scores < max, so the score stays sensitive
 *
 * One JSON line per check in DESIGN_PARITY_OUT/calibration.jsonl, with `ok`.
 * Run it through `pnpm design:calibrate`, which also runs the design sweep on
 * the approved HTML (the `sweep` expectation), prints the table and exits 1
 * when any expectation fails. The tests themselves only record.
 */

import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { test } from '../../e2e/fixtures/test'
import { mockSchoolAtScale } from '../../e2e/fixtures/scale'
import { freezeSchoolDay, SCHOOL_DAY } from '../../e2e/fixtures/core-routes'
import { composeDiff } from './probes.mjs'
import { CALIBRATION, MAP, OUT, designUrl, openDesign, openReact, settle, slug, viewport, type Device, type Screen } from './common'

interface Expect { screens?: string[]; screen?: string; base?: string; others?: string[]; devices: Device[]; themes: string[]; min?: number; max?: number; faults?: string[]; shift?: number }
const X = CALIBRATION.expect as unknown as Record<'self' | 'cross' | 'broken' | 'nearMiss', Expect>

mkdirSync(OUT, { recursive: true })
const record = (row: Record<string, unknown>) => appendFileSync(join(OUT, 'calibration.jsonl'), JSON.stringify(row) + '\n')

function screen(id: string): Screen {
  const e = MAP.screens[id]
  if (!e?.route || !e.persona) throw new Error(`calibration.json names ${id}, which map.json does not map`)
  return { ...e, id, route: e.route, persona: e.persona, role: MAP.personas[e.persona] ?? 'TenantAdmin' }
}

async function shootDesign(page: Page, s: Screen, d: Device, theme: string): Promise<Buffer> {
  await page.setViewportSize(viewport(d))
  await page.emulateMedia({ colorScheme: theme === 'dark' ? 'dark' : 'light' })
  await openDesign(page, designUrl(s, d, theme, s.lang ?? 'en'))
  return page.screenshot({ animations: 'disabled' })
}

async function score(helper: Page, a: Buffer, b: Buffer, labels: string[], name: string) {
  const r = await helper.evaluate(composeDiff, [a.toString('base64'), b.toString('base64'), labels, CALIBRATION.score])
  writeFileSync(join(OUT, `${name}--side.png`), Buffer.from(r.sideBySide, 'base64'))
  return { score: r.score, pixels: r.pixels, regions: r.regions, worst: r.worst, detail: r.detail, areas: r.areas.slice(0, 3), side: `${name}--side.png` }
}

for (const id of X.self.screens ?? []) {
  test(`self ${id}`, async ({ context }) => {
    test.setTimeout(120_000)
    const s = screen(id)
    const [one, two, helper] = [await context.newPage(), await context.newPage(), await context.newPage()]
    for (const d of X.self.devices.filter((x) => s.devices.includes(x))) {
      for (const theme of X.self.themes) {
        const r = await score(helper, await shootDesign(one, s, d, theme), await shootDesign(two, s, d, theme), [`${id} (load 1)`, `${id} (load 2)`, 'Diff'], slug('cal-self', id, d, theme))
        record({ check: 'self', a: id, b: id, device: d, theme, ...r, expect: `>= ${X.self.min}`, ok: r.score >= X.self.min! })
      }
    }
  })
}

test('cross', async ({ context }) => {
  test.setTimeout(240_000)
  const base = screen(X.cross.base!)
  const [one, two, helper] = [await context.newPage(), await context.newPage(), await context.newPage()]
  for (const d of X.cross.devices) {
    for (const theme of X.cross.themes) {
      const a = await shootDesign(one, base, d, theme)
      for (const other of X.cross.others ?? []) {
        const s = screen(other)
        if (!s.devices.includes(d)) continue
        const r = await score(helper, a, await shootDesign(two, s, d, theme), [base.id, other, 'Diff'], slug('cal-cross', other, d, theme))
        record({ check: 'cross', a: base.id, b: other, device: d, theme, ...r, expect: `< ${X.cross.max}`, ok: r.score < X.cross.max! })
      }
    }
  }
})

/** Applies one deliberate fault to the open approved page. */
async function applyFault(page: Page, fault: string, shift: number): Promise<void> {
  if (fault === 'serif-font') {
    await page.addStyleTag({ content: `*, *::before, *::after { font-family: Georgia, 'Times New Roman', serif !important; }` })
  } else if (fault === 'grey-ground') {
    await page.evaluate(() => {
      const ground = getComputedStyle(document.body).backgroundColor
      const root = getComputedStyle(document.documentElement).backgroundColor
      for (const el of [document.documentElement, ...document.querySelectorAll<HTMLElement>('body, body *')]) {
        const bg = getComputedStyle(el).backgroundColor
        if (bg === ground || bg === root) el.style.setProperty('background-color', 'rgb(128, 128, 128)', 'important')
      }
    })
  } else if (fault === 'shifted') {
    await page.addStyleTag({ content: `body { transform: translate(${shift}px, ${shift}px) !important; }` })
  } else {
    throw new Error(`calibration.json names the fault ${fault}, which calibrate.spec.ts does not know`)
  }
  await page.waitForTimeout(150)
}

test('nearMiss', async ({ context }) => {
  test.setTimeout(240_000)
  const s = screen(X.nearMiss.screen!)
  const [one, two, helper] = [await context.newPage(), await context.newPage(), await context.newPage()]
  for (const d of X.nearMiss.devices) {
    for (const theme of X.nearMiss.themes) {
      const a = await shootDesign(one, s, d, theme)
      for (const fault of X.nearMiss.faults ?? []) {
        await shootDesign(two, s, d, theme)
        await applyFault(two, fault, X.nearMiss.shift ?? 12)
        const b = await two.screenshot({ animations: 'disabled' })
        const r = await score(helper, a, b, [s.id, `${s.id} (${fault})`, 'Diff'], slug('cal-near', fault, d, theme))
        record({ check: 'nearMiss', a: s.id, b: fault, device: d, theme, ...r, expect: `< ${X.nearMiss.max}`, ok: r.score < X.nearMiss.max! })
      }
    }
  }
})

const broken = screen(X.broken.screen!)
for (const d of X.broken.devices) {
  for (const theme of X.broken.themes) {
    test.describe(`broken ${d} ${theme}`, () => {
      test.use({ role: broken.role, theme: theme as 'light' | 'dark', colorScheme: theme as 'light' | 'dark', language: broken.lang ?? 'en', deviceScaleFactor: 1 })

      test(`skeleton ${d} ${theme}`, async ({ page, context }) => {
        test.setTimeout(180_000)
        const helper = await context.newPage()
        const design = await shootDesign(helper, broken, d, theme)
        // The shell boots on its mocks; every module's data is held forever, so the page keeps its skeletons.
        await mockSchoolAtScale(page, broken.role, { today: SCHOOL_DAY, size: 'parity' })
        await freezeSchoolDay(page)
        for (const glob of ['**/api/academics/**', '**/api/finance/**', '**/api/people/**', '**/api/attendance/**', '**/api/calendar/**', '**/api/dashboard/**', '**/api/schools/*/**']) {
          await page.route(glob, () => undefined)
        }
        let gate = 'settled'
        try {
          await openReact(page, broken, d, { mock: false })
        } catch (e) {
          gate = String((e as Error).message).split('\n')[0].slice(0, 300)
        }
        const r = await score(helper, design, await page.screenshot({ animations: 'disabled' }), [broken.id, 'React, data held', 'Diff'], slug('cal-skeleton', d, theme))
        const failed = gate.startsWith('FAILED (load)')
        record({ check: 'broken', a: broken.id, b: 'React, data held (skeleton)', device: d, theme, gate, ...r, expect: `FAILED (load), picture < ${X.broken.max}`, ok: failed && r.score < X.broken.max! })
      })

      test(`blank ${d} ${theme}`, async ({ page, context }) => {
        const helper = await context.newPage()
        const design = await shootDesign(helper, broken, d, theme)
        await page.setViewportSize(viewport(d))
        // The app's ground with nothing on it: what a render that crashed or never mounted leaves.
        await page.setContent(`<html style="background:${theme === 'dark' ? '#131210' : '#f2efe9'}"><body><main></main></body></html>`)
        let gate = 'settled'
        try {
          await settle(page)
        } catch (e) {
          gate = String((e as Error).message).split('\n')[0].slice(0, 300)
        }
        const r = await score(helper, design, await page.screenshot(), [broken.id, 'Blank ground', 'Diff'], slug('cal-blank', d, theme))
        record({ check: 'broken', a: broken.id, b: 'blank ground', device: d, theme, gate, ...r, expect: `FAILED (load), picture < ${X.broken.max}`, ok: gate.startsWith('FAILED (load)') && r.score < X.broken.max! })
      })
    })
  }
}
