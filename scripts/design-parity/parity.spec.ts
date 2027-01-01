/**
 * Design parity capture (W0-7): each mapped screen (map.json) as the approved
 * HTML and as the React page, at the map's device widths, light and dark,
 * deviceScaleFactor 1. Writes per case into DESIGN_PARITY_OUT:
 *   <case>--design.png, <case>--react.png, <case>--diff.png, <case>--side.png
 * and one JSON line in results.jsonl: the parity score with its parts and
 * worst regions (composeDiff in probes.mjs, parameters in calibration.json).
 * A React page that never loses its loading placeholders is recorded as
 * FAILED (load) and never scored. An entry with `score: false` (a loading
 * state) is captured while it loads and written the same way, with no score
 * (`scored: false` in results.jsonl). Run it through `pnpm design:parity`, which
 * serves the designs, starts the app and writes index.html. It reports; it
 * never fails on a diff.
 */

import type { Page } from '@playwright/test'
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from '../../e2e/fixtures/test'
import { composeDiff } from './probes.mjs'
import { compareParts, pageParts, sampleNames } from './parts.mjs'
import { compareStructure, flattenFaces, landmarks, motionDone, readAgain, excusedFigure, figureGap, placeFigure } from './structure.mjs'
import { CALIBRATION, MASK_COLOR, OUT, captureFlags, designUrl, gapMasks, openDesign, openReact, screens, slug, themesFor, viewport } from './common'

mkdirSync(OUT, { recursive: true })
/** A golden capture (`<locked id>@golden-<name>`) is compared on main only: a golden page draws its kit, not the frame. */
const GOLDEN = /@golden-[a-z0-9-]+$/

/**
 * What our dock chose and what is under it, in the app's own page (never the design's): a dock picks
 * its look from the four points across its middle (useShellScroll lookOf), so a surface edge there
 * decides it. Printed beside a failing capture, to tell a stale choice from a moved surface.
 */
function dockReading(): string | undefined {
  const dock = document.querySelector('.ef-dock')
  if (!dock) return undefined
  const r = dock.getBoundingClientRect()
  const mid = r.top + r.height / 2
  const under = (x: number, y: number) => {
    let el: Element | null = document.elementsFromPoint(x, y).find((e) => !dock.contains(e)) ?? null
    while (el && !el.getAttribute('data-surface') && /rgba\(.*, 0\)|transparent/.test(getComputedStyle(el).backgroundColor)) el = el.parentElement
    return el
  }
  const points = [0.2, 0.5, 0.8, 0.95].map((f) => {
    const el = under(r.left + r.width * f, mid)
    if (!el) return 'nothing'
    return `${el.getAttribute('data-surface') ?? getComputedStyle(el).backgroundColor} from y=${Math.round(el.getBoundingClientRect().top * 10) / 10}`
  })
  const look = /ef-look-(\w+)/.exec(dock.className)?.[1] ?? 'theme'
  return `look ${look}, middle y=${Math.round(mid * 10) / 10}, fonts ${document.fonts.status}, under: ${points.join(' | ')}`
}

/**
 * The look the design page's dock is on, and the look it takes when told to read again (its own
 * resize listener). Read after the design has been captured, so it changes no score. A dock reads
 * only on load, scroll and resize, so content drawn later can leave it on a stale look.
 */
async function designDockReading(design: Page): Promise<string | undefined> {
  const look = () => design.evaluate(() => {
    const dock = document.querySelector('.dock')
    return dock ? /ef-look-(\w+)/.exec(dock.className)?.[1] ?? 'theme' : undefined
  })
  const before = await look()
  if (!before) return undefined
  await design.evaluate(() => new Promise<void>((done) => {
    window.dispatchEvent(new Event('resize'))
    requestAnimationFrame(() => requestAnimationFrame(() => done()))
  }))
  return `look ${before}, after reading again ${await look()}`
}

/** `pnpm design:parts`: list the drawn parts the page lacks, and nothing else. Pages not marked built are checked too. */
const PARTS = !!process.env.DESIGN_PARTS
const SCHOOL = process.env.DESIGN_SOURCE_DIR ? join(process.env.DESIGN_SOURCE_DIR, 'sample-school/school.json') : ''
const names = () => (SCHOOL ? sampleNames(JSON.parse(readFileSync(SCHOOL, 'utf8'))) : [])

for (const s of screens({ design: PARTS })) {
  for (const theme of themesFor(s, ['light', 'dark'])) {
    test.describe(`${s.id} ${theme}`, () => {
      test.use({ role: s.role, theme: theme as 'light' | 'dark', colorScheme: theme as 'light' | 'dark', language: s.lang ?? 'en', deviceScaleFactor: 1 })
      for (const d of s.devices) {
        test(`${s.id} ${d} ${theme}`, async ({ page, context }) => {
          const name = slug(s.id, d, theme)
          const design = await context.newPage()
          await design.setViewportSize(viewport(d))
          const url = designUrl(s, d, theme, s.lang ?? 'en')
          await openDesign(design, url, s)
          await design.evaluate(motionDone)
          await design.evaluate(readAgain)
          await design.evaluate(motionDone)
          if (PARTS) {
            const drawn = await design.evaluate(pageParts)
            await design.close()
            const row = { id: s.id, device: d, theme }
            try {
              await openReact(page, s, d)
            } catch (e) {
              appendFileSync(join(OUT, 'parts.jsonl'), JSON.stringify({ ...row, error: String((e as Error).message).split('\n')[0].slice(0, 200) }) + '\n')
              return
            }
            await page.evaluate(motionDone)
            appendFileSync(join(OUT, 'parts.jsonl'), JSON.stringify({ ...row, parts: compareParts(drawn, await page.evaluate(pageParts), names()) }) + '\n')
            return
          }
          const designMasks = await gapMasks(design, s.gaps, 'design')
          const read = { ignore: (s.gaps ?? []).map((g) => g.design).filter(Boolean), kit: GOLDEN.test(s.id) }
          const gap = figureGap(s.persona)
          const place = gap?.place ?? 'People'
          writeFileSync(join(OUT, `${name}--design.json`), JSON.stringify(await design.evaluate(() => {
  const out = []
  const hex = (c) => { const m = c.match(/[\d.]+/g); if (!m) return c; return m.slice(0, 3).map((x) => Math.round(+x)).join(',') + (m[3] && +m[3] < 1 ? '/' + (+m[3]).toFixed(2) : '') }
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg') && el.tagName !== 'svg') continue
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el)
    if (r.width < 2 || r.height < 1 || cs.visibility === 'hidden' || r.left > innerWidth) continue
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim()
    const bg = /, 0\)$|transparent/.test(cs.backgroundColor) ? '' : hex(cs.backgroundColor)
    const b = ['Top', 'Right', 'Bottom', 'Left'].map((s) => (parseFloat(cs['border' + s + 'Width']) > 0 && cs['border' + s + 'Style'] !== 'none' ? cs['border' + s + 'Width'] : '0')).join(' ')
    const svg = el.tagName === 'svg'
    if (!own && !bg && b === '0 0 0 0' && !svg && cs.boxShadow === 'none') continue
    out.push({ t: el.tagName.toLowerCase(), c: String(el.getAttribute('class') || '').slice(0, 260), x: own.slice(0, 90), al: el.getAttribute('aria-label') || '', f: own || svg ? `${parseFloat(cs.fontSize)}/${cs.fontWeight} lh${cs.lineHeight} ${hex(cs.color)} ${cs.fontFamily.split(',')[0].replace(/"/g, '')}` : '', bg, b, r: cs.borderRadius, sh: cs.boxShadow === 'none' ? '' : 'sh', box: [r.left, r.top, r.width, r.height].map(Math.round).join(' ') })
  }
  return out
}
)))
          const designFigure = await design.evaluate(placeFigure, { place })
          const designMarks = { ...(await design.evaluate(landmarks, read)), figure: designFigure }
          // Read once more without the figure, for a page that turns out to draw none.
          let bareMarks = null
          if (excusedFigure(s.persona, designFigure, null)) {
            await design.evaluate(placeFigure, { place, mode: 'hide' })
            bareMarks = await design.evaluate(landmarks, read)
            await design.evaluate(placeFigure, { place, mode: 'restore' })
          }
          await design.evaluate(flattenFaces)
          const designPng = await design.screenshot({ animations: 'disabled', mask: designMasks.map((m) => m.locator), maskColor: MASK_COLOR })
          const designDock = await designDockReading(design)
          await design.close()

          let openNote: string | undefined
          try {
            openNote = await openReact(page, s, d)
          } catch (e) {
            appendFileSync(join(OUT, 'results.jsonl'), JSON.stringify({
              id: s.id, status: s.status, device: d, theme, persona: s.persona, role: s.role, state: s.state, size: s.size,
              route: s.route, design: url, failed: /^FAILED \(load\)/.test((e as Error).message) ? 'load' : 'capture',
              error: String((e as Error).message).split('\n')[0].slice(0, 300),
            }) + '\n')
            throw e
          }
          await page.evaluate(motionDone)
          const flags = await captureFlags(page, s)
          const reactMasks = await gapMasks(page, s.gaps, 'react')
          const reactMarks = await page.evaluate(landmarks, { ignore: (s.gaps ?? []).map((g) => g.react).filter(Boolean), kit: GOLDEN.test(s.id) })
          writeFileSync(join(OUT, `${name}--react.json`), JSON.stringify(await page.evaluate(() => {
  const out = []
  const hex = (c) => { const m = c.match(/[\d.]+/g); if (!m) return c; return m.slice(0, 3).map((x) => Math.round(+x)).join(',') + (m[3] && +m[3] < 1 ? '/' + (+m[3]).toFixed(2) : '') }
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg') && el.tagName !== 'svg') continue
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el)
    if (r.width < 2 || r.height < 1 || cs.visibility === 'hidden' || r.left > innerWidth) continue
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim()
    const bg = /, 0\)$|transparent/.test(cs.backgroundColor) ? '' : hex(cs.backgroundColor)
    const b = ['Top', 'Right', 'Bottom', 'Left'].map((s) => (parseFloat(cs['border' + s + 'Width']) > 0 && cs['border' + s + 'Style'] !== 'none' ? cs['border' + s + 'Width'] : '0')).join(' ')
    const svg = el.tagName === 'svg'
    if (!own && !bg && b === '0 0 0 0' && !svg && cs.boxShadow === 'none') continue
    out.push({ t: el.tagName.toLowerCase(), c: String(el.getAttribute('class') || '').slice(0, 260), x: own.slice(0, 90), al: el.getAttribute('aria-label') || '', f: own || svg ? `${parseFloat(cs.fontSize)}/${cs.fontWeight} lh${cs.lineHeight} ${hex(cs.color)} ${cs.fontFamily.split(',')[0].replace(/"/g, '')}` : '', bg, b, r: cs.borderRadius, sh: cs.boxShadow === 'none' ? '' : 'sh', box: [r.left, r.top, r.width, r.height].map(Math.round).join(' ') })
  }
  return out
}
)))
          const appFigure = await page.evaluate(placeFigure, { place })
          const excused = bareMarks && excusedFigure(s.persona, designFigure, appFigure)
          const structure = compareStructure(excused ? bareMarks : designMarks, { ...reactMarks, figure: appFigure }, CALIBRATION.structure)
          const dock = await page.evaluate(dockReading)
          await page.evaluate(flattenFaces)
          const reactPng = await page.screenshot({ animations: 'disabled', mask: reactMasks.map((m) => m.locator), maskColor: MASK_COLOR })
          const masks = [...designMasks.map((m) => ({ side: 'design', ...m })), ...reactMasks.map((m) => ({ side: 'react', ...m }))].map(({ side, selector, count, share, reason }) => ({ side, selector, count, share: Math.round(share * 1000) / 1000, reason }))

          const tool = await context.newPage()
          const r = await tool.evaluate(composeDiff, [
            designPng.toString('base64'),
            reactPng.toString('base64'),
            [`Approved design: ${s.id}`, `React: ${s.route}`, 'Diff (red = differs, blue = worst tiles)'],
            CALIBRATION.score,
          ])
          await tool.close()

          writeFileSync(join(OUT, `${name}--design.png`), designPng)
          writeFileSync(join(OUT, `${name}--react.png`), reactPng)
          writeFileSync(join(OUT, `${name}--diff.png`), Buffer.from(r.diff, 'base64'))
          writeFileSync(join(OUT, `${name}--side.png`), Buffer.from(r.sideBySide, 'base64'))
          const scored = s.score !== false
          const row = {
            id: s.id, status: s.status, device: d, theme, lang: s.lang ?? 'en', persona: s.persona, role: s.role,
            state: s.state, size: s.size, route: s.route, design: url, react: page.url(), scored,
            width: r.width, height: r.height,
            ...(scored ? { structure, score: r.score, pixels: r.pixels, regions: r.regions, worst: r.worst, detail: r.detail, areas: r.areas, worstTiles: r.worstTiles } : {}),
            threshold: CALIBRATION.score.threshold,
            files: { design: `${name}--design.png`, react: `${name}--react.png`, diff: `${name}--diff.png`, side: `${name}--side.png` },
            ...(masks.length ? { masks } : {}),
            flags,
            ...(excused && gap ? { known: [gap.known] } : {}),
            ...(dock ? { dock } : {}),
            ...(designDock ? { designDock } : {}),
            note: [s.note, openNote].filter(Boolean).join(' '),
          }
          appendFileSync(join(OUT, 'results.jsonl'), JSON.stringify(row) + '\n')
        })
      }
    })
  }
}
