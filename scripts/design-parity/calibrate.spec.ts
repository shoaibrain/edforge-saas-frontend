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
 *           ground) scores < max, so the score stays sensitive
 *   structure each approved screen against an edited copy of itself (structure.mjs):
 *           self and shifted pass, other row texts still pass; each planted drift
 *           (a breadcrumb, a serif font, a grey ground, an extra card, a renamed dock
 *           entry, an invented in-page tab, a second filled button, a renamed button,
 *           and the style drifts: a heavier heading, capital labels, a gradient, a card
 *           at radius 24 with a shadow, a bigger second heading, recoloured body text,
 *           heavier buttons, a text-less icon tile, and the independent checker's
 *           sixteen CSS drifts in CSS_DRIFTS) fails a hard check, unless it changes
 *           nothing visible on that screen; uat's old pages (slop) fail at least
 *           `minFailed` checks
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
import { compareStructure, landmarks } from './structure.mjs'
import { CALIBRATION, MAP, OUT, designUrl, openDesign, openReact, settle, slug, viewport, type Device, type Screen } from './common'

interface Expect { screens?: string[]; screen?: string; base?: string; others?: string[]; devices: Device[]; themes: string[]; min?: number; max?: number; faults?: string[]; shift?: number }
const X = CALIBRATION.expect as unknown as Record<'self' | 'cross' | 'broken' | 'nearMiss', Expect>
interface StructureExpect {
  screens: string[]
  devices: Device[]
  themes: string[]
  cases: Record<string, { min?: number; failed?: number; critical?: number }>
  slop: { screens: string[]; devices: Device[]; themes: string[]; minFailed: number }
}
const XS = (CALIBRATION.expect as unknown as { structure: StructureExpect }).structure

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
  await openDesign(page, designUrl(s, d, theme, s.lang ?? 'en'), s)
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

/**
 * The independent checker's style drifts on #1454 (design-v2-checks/tools/s0-style-drifts.mjs), as CSS
 * over the approved page, plus the divider drift on the cells that draw the table's lines.
 */
const CSS_DRIFTS: Record<string, string> = {
  'h2-weight-700': 'main h2{font-weight:700!important}',
  'h2-uppercase-small': 'main h2,main h3{text-transform:uppercase!important;letter-spacing:.08em!important;font-size:12px!important}',
  'main-gradient': 'main{background-image:linear-gradient(135deg,#7c3aed33,#f59e0b33)!important}',
  'chips-red': 'main [class*=chip],main [class*=pill],main [class*=badge],main [class*=tag]{background:rgb(220,38,38)!important;color:#fff!important}',
  'card-corners-24': 'main [class*=group],main [class*=card],main section{border-radius:24px!important;box-shadow:0 8px 24px rgba(0,0,0,.25)!important}',
  'later-heading-28': 'main h2:nth-of-type(n+2), main section:nth-of-type(n+2) h2{font-size:28px!important}',
  'body-grey-blue': 'main td, main li, main p{color:rgb(90,110,160)!important}',
  'body-tracking': 'main td, main li, main p{letter-spacing:.06em!important}',
  'row-dividers-tint': 'main tr, main li, main [role=row]{border-color:rgb(43,111,122)!important;border-bottom-width:2px!important}',
  'cell-dividers-tint': 'main td, main th{border-bottom-color:rgb(43,111,122)!important}',
  'body-serif': 'main td, main li, main p, main span{font-family:Georgia,serif!important}',
  'link-colour': 'main a{color:rgb(200,40,140)!important}',
  'icons-orange': 'main svg{color:rgb(220,120,0)!important;stroke:rgb(220,120,0)!important}',
  'row-padding-20': 'main td, main [role=row]>*{padding-top:20px!important;padding-bottom:20px!important}',
  'main-ground-tint': 'main{background-color:rgb(246,243,255)!important}',
  'secondary-italic': 'main small, main [class*=secondary], main [class*=muted]{font-style:italic!important}',
  'svg-fill-added': 'main svg{fill:rgb(124,58,237)!important}',
  'icons-28': 'main svg{width:28px!important;height:28px!important}',
  'button-radius-2': 'main button{border-radius:2px!important}',
  'title-tint': 'main h1{color:rgb(43,111,122)!important}',
  'row-shadow': 'main tr, main li{box-shadow:0 2px 6px rgba(0,0,0,.2)!important}',
  'chip-border-red': 'main [class*=pill],main [class*=chip]{border:1px solid rgb(220,38,38)!important}',
  'body-faded': 'main td, main li{opacity:.6!important}',
  'body-leading-2': 'main td, main li, main p{line-height:2!important}',
}

/**
 * What the page paints, element by element, scrolled out of view or not: each box and, where it is drawn,
 * its fill, gradient, borders, radius, shadow, text style and icon paint. Equal before and after a drift
 * means the drift changed nothing a person could see. An element that is animating, or inside one,
 * is left out: it changes between two looks on its own.
 */
const paintPrint = (): string => {
  const moving = new Set(document.getAnimations().filter((a) => a.playState === 'running').map((a) => (a.effect as KeyframeEffect | null)?.target))
  return [...document.querySelectorAll('body *')]
    .map((el) => {
      for (let n: Element | null = el; n; n = n.parentElement) if (moving.has(n)) return ''
      const cs = getComputedStyle(el)
      const r = el.getBoundingClientRect()
      if (r.width < 1 || r.height < 1 || cs.visibility === 'hidden' || cs.display === 'none') return ''
      const sides = ['Top', 'Right', 'Bottom', 'Left'].map((s) => (['none', 'hidden'].includes(cs.getPropertyValue(`border-${s.toLowerCase()}-style`)) ? '' : `${cs.getPropertyValue(`border-${s.toLowerCase()}-width`)} ${cs.getPropertyValue(`border-${s.toLowerCase()}-color`)}`))
      const drawn = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || sides.some(Boolean) || cs.boxShadow !== 'none'
      const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent?.trim()).join(' ').trim()
      const text = own !== ''
      return [
        el.tagName, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), cs.backgroundColor, cs.backgroundImage, sides.join('|'), cs.boxShadow,
        drawn ? cs.borderTopLeftRadius : '',
        text ? [own, cs.color, cs.fontFamily, cs.fontSize, cs.fontWeight, cs.fontStyle, cs.textTransform, cs.letterSpacing].join(' ') : '',
        el instanceof SVGElement ? [cs.fill, cs.stroke, cs.strokeWidth].join(' ') : '',
      ].join(';')
    })
    .join('\n')
}

/** Applies one deliberate fault to the open approved page. */
async function applyFault(page: Page, fault: string, shift: number): Promise<void> {
  if (fault in CSS_DRIFTS) {
    await page.addStyleTag({ content: CSS_DRIFTS[fault] })
  } else if (fault === 'star-tile') {
    await page.evaluate(() => {
      const t = document.createElement('div')
      t.style.cssText = 'display:inline-grid;place-items:center;width:44px;height:44px;border-radius:12px;background:rgb(124,58,237);color:#fff;margin-right:12px'
      t.textContent = '★'
      document.querySelector('main h1')?.prepend(t)
    })
  } else if (fault === 'serif-font') {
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
    await page.addStyleTag({ content: `main > :first-child { margin-top: ${shift}px !important; }` })
  } else if (fault === 'breadcrumb') {
    await page.evaluate(() => {
      const nav = document.createElement('nav')
      nav.setAttribute('aria-label', 'Breadcrumb')
      nav.style.cssText = 'height: 36px'
      nav.textContent = 'Today › Page'
      document.querySelector('main')?.prepend(nav)
    })
  } else if (fault === 'texts') {
    await page.evaluate(() => {
      for (const cell of document.querySelectorAll('main td, main li')) {
        for (const leaf of cell.querySelectorAll('*')) if (!leaf.children.length && leaf.textContent?.trim()) leaf.textContent = `Other ${leaf.textContent.length}`
      }
    })
  } else if (fault === 'extra-card') {
    await page.evaluate(() => {
      const card = document.createElement('section')
      card.style.cssText = 'margin: 16px 0; width: 70%; height: 140px; border: 1px solid rgba(0,0,0,.12); border-radius: 12px; background: #fff'
      card.textContent = 'Extra card'
      document.querySelector('main')?.append(card)
    })
  } else if (fault === 'wrong-dock') {
    await page.evaluate(() => {
      const entry = [...document.querySelectorAll('nav a, aside a, nav button, aside button, [role=navigation] a, [role=tablist] [role=tab], .dock a, .dock button, [data-dock] a, [data-dock] button')]
        .find((el) => {
          if (el.closest('main') || el.closest('[aria-label*=readcrumb i]') || !el.textContent?.trim()) return false
          const r = el.getBoundingClientRect()
          if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return false
          for (let x: Element | null = el; x; x = x.parentElement) {
            const c = getComputedStyle(x)
            if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0) return false
          }
          return true
        })
      if (!entry) throw new Error('wrong-dock: the screen draws no navigation entry on screen')
      const leaf = [...entry.querySelectorAll('*')].reverse().find((n) => !n.children.length && n.textContent?.trim()) ?? entry
      leaf.textContent = 'Reports'
      entry.setAttribute('aria-label', 'Reports')
    })
  } else if (fault === 'invented-tab') {
    await page.evaluate(() => {
      const list = document.createElement('div')
      list.setAttribute('role', 'tablist')
      list.innerHTML = '<button role="tab" aria-selected="true">Overview</button><button role="tab" aria-selected="false">Insights</button>'
      const h1 = document.querySelector('main h1')
      if (h1) h1.after(list)
      else document.querySelector('main')?.prepend(list)
    })
  } else if (fault === 'second-filled-button') {
    await page.evaluate(() => {
      const b = document.createElement('button')
      b.textContent = 'Export'
      b.style.cssText = 'height: 36px; padding: 0 16px; border: 0; border-radius: 10px; color: #fff; background: rgb(0, 102, 204)'
      const h1 = document.querySelector('main h1')
      if (h1) h1.after(b)
      else document.querySelector('main')?.prepend(b)
    })
  } else if (fault === 'renamed-button') {
    await page.evaluate(() => {
      // A button outside the rows; on a screen with none, its first section heading or column header.
      const named = (sel: string) => [...document.querySelectorAll(sel)].find((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.top < innerHeight && !el.closest('tbody tr, [role=row], [data-row-id], [role=listitem], li, nav') && !el.getAttribute('aria-label') && /^[A-Za-z]+( [A-Za-z]+)*$/.test(el.textContent?.trim() ?? '')
      })
      const button = named('main button, main [role=button]') ?? named('main h2, main h3, main th')
      if (!button) throw new Error('renamed-button: the screen has no fixed word to rename')
      const leaf = [...button.querySelectorAll('*')].reverse().find((n) => !n.children.length && n.textContent?.trim()) ?? button
      const words = leaf.textContent!.trim().split(' ')
      leaf.textContent = words.length > 1 ? [words[0], 'a', ...words.slice(1)].join(' ') : `${words[0]} all`
    })
  } else if (fault === 'heading-weight') {
    await page.evaluate(() => {
      const h = document.querySelector<HTMLElement>('main h1') ?? document.querySelector<HTMLElement>('main h2')
      if (!h) throw new Error('heading-weight: the screen has no heading')
      h.style.setProperty('font-weight', String(+getComputedStyle(h).fontWeight + 100), 'important')
    })
  } else if (fault === 'uppercase-labels') {
    await page.evaluate(() => {
      const leaves = [...document.querySelectorAll<HTMLElement>('main *')].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()) && el.getBoundingClientRect().width > 0)
      const smallest = Math.min(...leaves.map((el) => parseFloat(getComputedStyle(el).fontSize)))
      for (const el of leaves) if (parseFloat(getComputedStyle(el).fontSize) === smallest) el.style.setProperty('text-transform', 'uppercase', 'important')
    })
  } else if (fault === 'gradient') {
    await page.addStyleTag({ content: `main { background-image: linear-gradient(180deg, rgba(10, 132, 255, 0.08), rgba(10, 132, 255, 0)) !important; }` })
  } else if (fault === 'card-radius-shadow') {
    await page.evaluate(() => {
      const ground = getComputedStyle(document.body).backgroundColor
      const card = [...document.querySelectorAll<HTMLElement>('main div, main section, main article, main ul')].find((el) => {
        const cs = getComputedStyle(el)
        const r = el.getBoundingClientRect()
        return r.width >= 240 && r.height >= 40 && (parseFloat(cs.borderTopWidth) > 0 || (cs.backgroundColor !== ground && !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor)))
      }) ?? document.querySelector<HTMLElement>('main > *')
      if (!card) throw new Error('card-radius-shadow: the screen has no surface')
      card.style.setProperty('border-radius', '24px', 'important')
      card.style.setProperty('box-shadow', '0 8px 24px rgba(0, 0, 0, 0.12)', 'important')
    })
  } else if (fault === 'bigger-heading') {
    await page.evaluate(() => {
      const heads = [...document.querySelectorAll<HTMLElement>('main h2, main h3')].filter((el) => el.getBoundingClientRect().width > 0)
      const h = heads[1] ?? heads[0] ?? document.querySelector<HTMLElement>('main h1')
      if (!h) throw new Error('bigger-heading: the screen has no heading')
      h.style.setProperty('font-size', `${parseFloat(getComputedStyle(h).fontSize) + 4}px`, 'important')
    })
  } else if (fault === 'body-colour') {
    await page.evaluate(() => {
      for (const el of document.querySelectorAll<HTMLElement>('main td, main li, main p')) el.style.setProperty('color', 'rgb(0, 90, 160)', 'important')
    })
  } else if (fault === 'button-weight') {
    await page.evaluate(() => {
      const buttons = [...document.querySelectorAll<HTMLElement>('main button, main [role=button]')].filter((el) => el.getBoundingClientRect().width > 0 && el.textContent?.trim())
      if (!buttons.length) throw new Error('button-weight: the screen has no button with a name')
      for (const b of buttons) b.style.setProperty('font-weight', String(+getComputedStyle(b).fontWeight + 100), 'important')
    })
  } else if (fault === 'icon-tile') {
    await page.evaluate(() => {
      const tile = document.createElement('div')
      tile.style.cssText = 'display: inline-grid; place-items: center; width: 40px; height: 40px; border-radius: 10px; background: rgba(10, 132, 255, 0.12)'
      tile.innerHTML = '<svg width="20" height="20" viewBox="0 0 20 20"><circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
      const h1 = document.querySelector('main h1')
      if (h1) h1.before(tile)
      else document.querySelector('main')?.prepend(tile)
    })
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

test('structure', async ({ context }) => {
  test.setTimeout(2_400_000)
  const [one, two] = [await context.newPage(), await context.newPage()]
  for (const id of XS.screens) {
    const s = screen(id)
    for (const d of XS.devices.filter((x) => s.devices.includes(x))) {
      for (const theme of XS.themes) {
        await shootDesign(one, s, d, theme)
        const base = await one.evaluate(landmarks, [])
        for (const [fault, want] of Object.entries(XS.cases)) {
          await shootDesign(two, s, d, theme)
          // A drift that changes nothing a person could see on this screen (no element it matches) can't be asked to fail.
          const before = want.critical ? await two.evaluate(paintPrint) : null
          if (fault !== 'self') await applyFault(two, fault, 20)
          if (before != null && before === (await two.evaluate(paintPrint))) {
            record({ check: 'structure', a: id, b: fault, device: d, theme, score: '-', pixels: '-', regions: '-', worst: '-', failed: [], expect: 'nothing visible changed: not applicable', ok: true })
            continue
          }
          const r = compareStructure(base, await two.evaluate(landmarks, []), CALIBRATION.structure)
          const ok = (want.min == null || r.score >= want.min) && (want.failed == null || r.failed.length === want.failed) && (want.critical == null || r.critical >= want.critical)
          const expect = [want.min != null && `>= ${want.min}`, want.failed != null && `exactly ${want.failed} failed`, want.critical != null && `>= ${want.critical} critical`].filter(Boolean).join(', ')
          record({ check: 'structure', a: id, b: fault, device: d, theme, score: r.score, pixels: '-', regions: '-', worst: '-', failed: r.failed.map((c) => c.name), expect, ok })
        }
      }
    }
  }
})

for (const id of XS.slop.screens) {
  const s = screen(id)
  for (const d of XS.slop.devices.filter((x) => s.devices.includes(x))) {
    for (const theme of XS.slop.themes) {
      test.describe(`slop ${id} ${d} ${theme}`, () => {
        test.use({ role: s.role, theme: theme as 'light' | 'dark', colorScheme: theme as 'light' | 'dark', language: s.lang ?? 'en', deviceScaleFactor: 1 })
        test(`slop ${id} ${d} ${theme}`, async ({ page, context }) => {
          test.setTimeout(180_000)
          const helper = await context.newPage()
          await shootDesign(helper, s, d, theme)
          const design = await helper.evaluate(landmarks, [])
          await openReact(page, s, d)
          const r = compareStructure(design, await page.evaluate(landmarks, []), CALIBRATION.structure)
          const ok = r.failed.length >= XS.slop.minFailed && (r.score < CALIBRATION.structure.pass || r.critical > 0)
          record({ check: 'structure', a: id, b: 'uat React (old page)', device: d, theme, score: r.score, pixels: '-', regions: '-', worst: '-', failed: r.failed.map((c) => c.name), expect: `fails, >= ${XS.slop.minFailed} failed checks`, ok })
        })
      })
    }
  }
}
