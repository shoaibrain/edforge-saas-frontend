/**
 * The design team's machine checks against the React app (W0-7), so a
 * verifier holds React to the rules the approved screens were held to:
 *
 *   sweep  matrix-sweep/sweep.js per-page checks; each mapped screen's
 *          devices x the four themes x en/ne, at sweep.js's viewports
 *          (phone 390x844, iPad 1180x820, desktop 1440x900)
 *   wide   matrix-sweep/wide.js (R-57) on iPad and desktop, light, English
 *   glass  glass-probe probe.js + analyze.py (DK-7): the chrome's words and
 *          glyphs against what is behind them, at scroll positions down the page
 *   voice  matrix-sweep/voice.py (W-12) on the rendered words
 *
 * The probes are in probes.mjs; this file only loads pages. Writes
 * sweep.jsonl, wide.jsonl, glass.jsonl, voice.jsonl into DESIGN_PARITY_OUT
 * (one line per combination, findings or not). DESIGN_SWEEP_TARGET=design
 * runs the same loading against the approved HTML instead, as a baseline.
 * Run it through `pnpm design:sweep`. It reports; it never fails on a finding.
 */

import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { test } from '../../e2e/fixtures/test'
import {
  CHROME_DESIGN, CHROME_REACT, VOICE, WIDE,
  glassCollect, glassHideCss, glassMeasure, glassModalOpen, sweepProbe, wideProbe,
} from './probes.mjs'
import { OUT, designUrl, openDesign, openReact, screens, type Device, type Screen } from './common'

const SWEEP_DEV: Record<Device, { width: number; height: number }> = {
  phone: { width: 390, height: 844 },
  ipad: { width: 1180, height: 820 },
  desktop: { width: 1440, height: 900 },
}
const THEMES = (process.env.DESIGN_PARITY_THEMES ?? 'light,dark,light-more-contrast,dark-more-contrast').split(',')
const LANGS = (process.env.DESIGN_SWEEP_LANGS ?? 'en,ne').split(',') as ('en' | 'ne')[]
const TARGET = process.env.DESIGN_SWEEP_TARGET === 'design' ? 'design' : 'react'
const CHROME = TARGET === 'design' ? CHROME_DESIGN : `${CHROME_DESIGN}, ${CHROME_REACT}`

mkdirSync(OUT, { recursive: true })
const write = (file: string, row: object) => appendFileSync(join(OUT, file), JSON.stringify(row) + '\n')

/** Open one combination on the target; returns the URL to report and the script errors while it loaded. */
async function open(page: Page, s: Screen, d: Device, theme: string, lang: string): Promise<{ url: string; errors: string[] }> {
  const errors: string[] = []
  const onError = (e: Error) => errors.push(e.message.slice(0, 120))
  page.on('pageerror', onError)
  try {
    return { url: await load(page, s, d, theme, lang), errors }
  } finally {
    page.off('pageerror', onError)
  }
}

async function load(page: Page, s: Screen, d: Device, theme: string, lang: string): Promise<string> {
  await page.setViewportSize(SWEEP_DEV[d])
  // The design's *-more-contrast themes; React only has light and dark, so it gets prefers-contrast: more.
  await page.emulateMedia({ colorScheme: theme.startsWith('dark') ? 'dark' : 'light', contrast: theme.endsWith('more-contrast') ? 'more' : 'no-preference' })
  if (TARGET === 'design') {
    const url = designUrl(s, d, theme, lang)
    await openDesign(page, url, s)
    return url
  }
  await mockAndOpen(page, lang === 'en' ? s : { ...s, expect: undefined }, d)
  return page.url()
}

async function mockAndOpen(page: Page, s: Screen, d: Device) {
  const note = await openReact(page, s, d)
  // openReact sizes to the parity widths; the sweep measures at sweep.js's own.
  await page.setViewportSize(SWEEP_DEV[d])
  await page.waitForTimeout(Number(process.env.SETTLE || 200))
  if (note) throw new Error(note)
}

/** glass-probe: shots at scroll positions down #main-content, measured in a helper page. */
async function glass(page: Page, helper: Page, d: Device) {
  await page.addStyleTag({ content: glassHideCss(CHROME) })
  await page.waitForTimeout(500)
  const H = SWEEP_DEV[d].height
  const max = await page.evaluate(() => { const m = document.getElementById('main-content'); return m ? m.scrollHeight - m.clientHeight : 0 })
  const ys = [0]
  for (let y = Math.round(H * 0.45); y < max; y += Math.round(H * 0.45)) ys.push(y)
  if (max > 0) ys.push(max)
  const shots = []
  for (const y of ys.slice(0, 10)) {
    await page.evaluate((y) => { const m = document.getElementById('main-content'); if (m) m.scrollTop = y }, y)
    await page.waitForTimeout(450)
    const els = await page.evaluate(glassCollect, CHROME)
    if (!els.length) continue
    await page.evaluate(() => document.documentElement.classList.add('gp-hide'))
    await page.waitForTimeout(40)
    const png = await page.screenshot()
    await page.evaluate(() => document.documentElement.classList.remove('gp-hide'))
    const modal = await page.evaluate(glassModalOpen)
    if (modal) { shots.push({ y, modal, measured: 0, below: [] }); continue }
    const measured = await helper.evaluate(glassMeasure, [png.toString('base64'), els])
    const below = measured.filter((e) => e.p10 < e.need).map((e) => ({ k: e.k, t: e.t || e.cls, ico: e.ico, p10: Math.round(e.p10 * 100) / 100, need: e.need }))
    shots.push({ y, modal, measured: measured.length, below })
  }
  return shots
}

// A capture-only entry (score: false) is a loading page: nothing settled to sweep.
for (const s of screens({ design: TARGET === 'design' }).filter((x) => x.score !== false)) {
  for (const theme of THEMES) {
    for (const lang of LANGS) {
      test.describe(`${s.id} ${theme} ${lang}`, () => {
        const base = theme.startsWith('dark') ? 'dark' : 'light'
        test.use({ role: s.role, theme: base, colorScheme: base, language: lang, deviceScaleFactor: 1 })
        test(`${s.id} ${theme} ${lang} ${TARGET}`, async ({ page, context }) => {
          test.setTimeout(60_000 * s.devices.length)
          const helper = await context.newPage()
          for (const d of s.devices) {
            const key = { id: s.id, target: TARGET, route: s.route, d, th: theme, lg: lang, pe: s.persona, sz: s.size, st: s.state }
            let url = ''
            try {
              const o = await open(page, s, d, theme, lang)
              url = o.url
              const f: [string, string][] = await page.evaluate(sweepProbe, d)
              for (const e of o.errors) f.push(['script-error', e])
              write('sweep.jsonl', { ...key, url, f })
              const words = await page.evaluate(() => document.body.innerText)
              const hits = [...words.matchAll(VOICE)].map((m) => m[0]).filter((w) => w.trim())
              write('voice.jsonl', { ...key, url, hits })
              if (theme === 'light' && lang === 'en' && d !== 'phone') {
                write('wide.jsonl', { ...key, url, runs: await page.evaluate(wideProbe, [WIDE.MINH, WIDE.FRAC, TARGET === 'design' ? '' : CHROME_REACT]) })
              }
              if ((theme === 'light' || theme === 'dark') && lang === 'en') {
                write('glass.jsonl', { ...key, url, shots: await glass(page, helper, d) })
              }
            } catch (e) {
              write('sweep.jsonl', { ...key, url, f: [['load-failed', String((e as Error).message).slice(0, 100)]] })
            }
          }
          await helper.close()
        })
      })
    }
  }
}
