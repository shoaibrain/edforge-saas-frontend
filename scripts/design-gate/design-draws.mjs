#!/usr/bin/env node
/**
 * What the locked design itself draws: node scripts/design-gate/design-draws.mjs --app <dir>
 *
 * A few anti-slop rules flag patterns that an approved frame draws on purpose (Bill students' done
 * mark above its heading, the fade under a phone invoice preview). The app's
 * scripts/design-parity/design-draws.json lists each one: the rule, the app file, the locked
 * capture (a map.json id), the device and the element on the design page. Gate part 2 lets that
 * rule pass in that file only for a listed entry, and fails an entry the file no longer needs.
 *
 * This script proves each entry: the file must be one the capture's route draws (its import
 * closure), the element one exact selector (no `*`, bare tag or selector list), and on the capture's
 * page from the locked design at the pin it must match exactly `count` elements (default 1), each
 * drawing what the rule flags (a gradient fade; an icon alone in a filled rounded tile beside a
 * heading). Gate part 2 then holds the file to `count` hits of the rule. So nobody can list
 * something the design doesn't draw, or let one entry cover a file the frame never reaches.
 * With no design checkout (the fast PR gate) it checks the list's shape and the routes only, and says so.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)))
export const LIST = 'scripts/design-parity/design-draws.json'
const FIELDS = ['rule', 'file', 'capture', 'device', 'element', 'reason']

/** Each rule's check on the design page: true when the element draws what the rule flags. */
export const DESIGN_RULES = {
  'style/decorative-gradient': (el) => {
    const g = (s) => [s.backgroundImage, s.maskImage, s.webkitMaskImage].some((v) => /gradient\(/.test(v || ''))
    return g(getComputedStyle(el)) || g(getComputedStyle(el, '::before')) || g(getComputedStyle(el, '::after'))
  },
  'style/icon-in-tile-head': (el) => {
    const s = getComputedStyle(el)
    const filled = !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(s.backgroundColor) || s.backgroundImage !== 'none'
    const round = parseFloat(s.borderTopLeftRadius) > 0
    const kids = [...el.children]
    const icon = kids.length === 1 && (kids[0].tagName.toLowerCase() === 'svg' || kids[0].tagName.toLowerCase() === 'img' || (kids[0].querySelector('svg') && !kids[0].textContent.trim()))
    const quiet = !el.textContent.trim()
    const heading = (n) => /^H[1-6]$/.test(n.tagName) || n.getAttribute('role') === 'heading'
    const beside = el.parentElement && [...el.parentElement.children].some((c) => c !== el && (heading(c) || c.querySelector('h1,h2,h3,h4,h5,h6,[role=heading]')))
    return filled && round && icon && quiet && beside
  },
  // Only a live dot: small, empty and breathing. A loading block that loops is never listed (M-14, M-16).
  'style/looping-skeleton': (el) => {
    const { width, height } = el.getBoundingClientRect()
    const loops = getComputedStyle(el).animationIterationCount.split(',').some((n) => n.trim() === 'infinite')
    return loops && width <= 12 && height <= 12 && !el.children.length && !el.textContent.trim()
  },
}

/** Shape problems in the list (no design needed). */
export function shapeProblems(list, map) {
  const problems = []
  if (!Array.isArray(list)) return [`${LIST} must be a list`]
  list.forEach((e, i) => {
    const at = `${LIST} entry ${i + 1}`
    for (const f of FIELDS) if (typeof e?.[f] !== 'string' || !e[f].trim()) problems.push(`${at}: ${f} is missing`)
    if (e?.rule && !DESIGN_RULES[e.rule]) problems.push(`${at}: the gate has no design check for ${e.rule}, so it can't be listed`)
    if (e?.file && (e.file.startsWith('/') || e.file.split('/').includes('..'))) problems.push(`${at}: file must be a path inside the app`)
    if (e?.count !== undefined && !(Number.isInteger(e.count) && e.count > 0)) problems.push(`${at}: count must be a whole number of 1 or more`)
    const why = typeof e?.element === 'string' && vagueElement(e.element)
    if (why) problems.push(`${at}: element ${JSON.stringify(e.element)} ${why}; name the one element the frame draws`)
    const s = e?.capture && map.screens?.[e.capture]
    if (e?.capture && !s) problems.push(`${at}: ${e.capture} is not a locked capture in map.json`)
    if (s && e.device && !(s.devices ?? []).includes(e.device)) problems.push(`${at}: ${e.capture} is not drawn for ${e.device}`)
  })
  return problems
}

/** Why a selector is too loose to prove anything, or null. */
export function vagueElement(sel) {
  const t = sel.trim()
  if (/\*/.test(t)) return 'uses *'
  let depth = 0
  for (const c of t) {
    if (c === '(' || c === '[') depth++
    else if (c === ')' || c === ']') depth--
    else if (c === ',' && depth === 0) return 'is a selector list'
  }
  const last = t.split(/\s*[\s>+~]\s*/).filter(Boolean).pop() ?? ''
  if (!/[.#[]/.test(last)) return 'ends in a bare tag'
  return null
}

/** How many hits of its rule each file may keep: the sum of its entries' counts, by `<rule>@<file>`. */
export function allowedCounts(list) {
  const out = new Map()
  for (const e of Array.isArray(list) ? list : []) out.set(`${e.rule}@${e.file}`, (out.get(`${e.rule}@${e.file}`) ?? 0) + (e.count ?? 1))
  return out
}

/** Part 2's hold on each listed file: `trips(rule, file)` counts the rule's hits with its allow comments ignored. */
export function tripProblems(list, trips) {
  const problems = []
  for (const [key, allowed] of allowedCounts(list)) {
    const [rule, file] = [key.slice(0, key.indexOf('@')), key.slice(key.indexOf('@') + 1)]
    const n = trips(rule, file)
    if (n === 0) problems.push(`${LIST}: ${rule} in ${file} is no longer needed (the file no longer trips it); remove the entry`)
    else if (n > allowed) problems.push(`${LIST}: ${file} trips ${rule} ${n} times; the list covers ${allowed}`)
  }
  return problems
}

/**
 * Entries whose file the capture's route never draws (outside the import closure of the route's
 * page and layouts, reach.mjs). Reads the app at `app`.
 */
export async function closureProblems(list, map, app) {
  process.env.DESIGN_GATE_APP = resolve(app)
  const { pageFiles, chain } = await import('./reach.mjs')
  const { shape } = await import('../design-lock/routes.mjs')
  const pages = pageFiles()
  const problems = []
  for (const e of list) {
    const s = map.screens?.[e.capture]
    if (!s?.route) {
      problems.push(`${e.rule} in ${e.file} (${e.capture}): the capture has no route, so no file draws it`)
      continue
    }
    const route = shape(s.route.split('?')[0])
    const page = pages.get(route) ?? [...pages.entries()].find(([r]) => new RegExp(`^${r.split('$').map((part) => part.replace(/[.*+?^{}()|[\]\\]/g, '\\$&')).join('[^/]+')}$`).test(route))?.[1]
    const target = new Set([join(resolve(app), e.file)])
    if (!page || !page.files.some((f) => chain(f, target))) problems.push(`${e.rule} in ${e.file} (${e.capture}): ${s.route} never draws this file, so its frame can't vouch for it`)
  }
  return problems
}

/** The entry keys gate part 2 accepts: `<rule>@<file>`. */
export function allowedKeys(list) {
  return new Set((Array.isArray(list) ? list : []).map((e) => `${e.rule}@${e.file}`))
}

export function readList(app) {
  const p = join(app, LIST)
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : []
}

const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff' }

function serve(root) {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent((req.url || '/').split('?')[0])).replace(/^(\.\.[/\\])+/, '')
    const file = join(root, path)
    if (!file.startsWith(root) || !existsSync(file)) {
      res.writeHead(404)
      return res.end('not found')
    }
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' })
    res.end(readFileSync(file))
  })
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({ server, origin: `http://127.0.0.1:${server.address().port}` })))
}

/** Opens each entry's locked page and runs its rule on the element. Returns the problems. */
export async function proveEntries(list, map, site) {
  const { chromium } = await import('@playwright/test')
  const { server, origin } = await serve(resolve(site))
  const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {})
  const problems = []
  try {
    for (const e of list) {
      const s = map.screens[e.capture]
      const [width, height] = map.devices[e.device]
      const page = await browser.newPage({ viewport: { width, height } })
      const q = new URLSearchParams({ device: e.device, theme: 'light', lang: 'en', persona: s.persona, size: s.size ?? 'few', state: s.state ?? 'default' })
      await page.goto(`${origin}/${s.design}?${q}`, { waitUntil: 'load', timeout: 20_000 })
      await page.evaluate(() => document.fonts.ready.then(() => undefined)).catch(() => undefined)
      await page.waitForTimeout(200)
      const found = await page.evaluate(
        ({ sel, check }) => {
          const els = [...document.querySelectorAll(sel)].filter((el) => {
            const r = el.getBoundingClientRect()
            return r.width > 0 && r.height > 0
          })
          const test = new Function(`return (${check})`)()
          return { count: els.length, hits: els.filter((el) => test(el)).length }
        },
        { sel: e.element, check: DESIGN_RULES[e.rule].toString() },
      )
      await page.close()
      const at = `${e.rule} in ${e.file} (${e.capture}, ${e.device}, ${e.element})`
      const want = e.count ?? 1
      if (!found.count) problems.push(`${at}: the locked page has no such element`)
      else if (found.count !== want) problems.push(`${at}: the selector matches ${found.count} element${found.count === 1 ? '' : 's'} on the locked page, not ${want}`)
      else if (found.hits !== found.count) problems.push(`${at}: the locked page has the element, but ${found.count - found.hits === found.count ? 'it doesn\'t' : `${found.count - found.hits} of them don't`} draw what ${e.rule} flags, so the design gives no reason for it`)
    }
  } finally {
    await browser.close()
    server.close()
  }
  return problems
}

async function main() {
  const argv = process.argv.slice(2)
  const app = resolve(argv[argv.indexOf('--app') + 1] && argv.includes('--app') ? argv[argv.indexOf('--app') + 1] : ROOT)
  const listFile = argv.includes('--list') ? resolve(argv[argv.indexOf('--list') + 1]) : null
  const list = listFile ? JSON.parse(readFileSync(listFile, 'utf8')) : readList(app)
  const map = JSON.parse(readFileSync(join(app, 'scripts/design-parity/map.json'), 'utf8'))
  const shape = shapeProblems(list, map)
  if (!shape.length) shape.push(...(await closureProblems(list, map, app)))
  if (shape.length) {
    console.error(`design draws: ${shape.length} problem(s) in the list:\n  ${shape.join('\n  ')}`)
    return 1
  }
  if (!list.length) {
    console.log('design draws: no entries')
    return 0
  }
  const dir = [process.env.DESIGN_SOURCE_DIR, process.env.DESIGN_LOCKED_DIR].find((d) => d && existsSync(join(d, 'scripts/build-site.mjs')))
  if (!dir) {
    console.log(`design draws: ${list.length} entr${list.length === 1 ? 'y' : 'ies'} not proven here (no design checkout); design-gate opens each on the locked page`)
    return 0
  }
  const site = mkdtempSync(join(tmpdir(), 'design-draws-'))
  try {
    const { buildSite } = await import(pathToFileURL(join(resolve(dir), 'scripts/build-site.mjs')).href)
    buildSite(site)
    const problems = await proveEntries(list, map, site)
    if (problems.length) {
      console.error(`design draws: ${problems.length} entr${problems.length === 1 ? 'y the design does' : 'ies the design does'} not draw:\n  ${problems.join('\n  ')}`)
      return 1
    }
    console.log(`design draws: all ${list.length} entr${list.length === 1 ? 'y is' : 'ies are'} drawn by the locked design`)
    return 0
  } finally {
    rmSync(site, { recursive: true, force: true })
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(await main())
