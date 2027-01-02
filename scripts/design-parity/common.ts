/**
 * Shared by parity.spec.ts and sweep.spec.ts: the screen map, the cases a run
 * covers, and how each side is opened. run.mjs sets the env this reads.
 *
 *   DESIGN_PARITY_OUT       output dir (default /tmp/design-parity-out)
 *   DESIGN_PARITY_DESIGN    origin of the static server holding design-review/
 *   DESIGN_PARITY_SCREENS   regex on the screen id (default: every mapped screen)
 *   DESIGN_PARITY_DEVICES   phone,ipad,desktop (default: the screen's own devices)
 *   DESIGN_PARITY_THEMES    light,dark
 *   DESIGN_PARITY_PERSONAS  admin,teacher,...: each selected screen once per persona (id suffixed `@<persona>`),
 *                           instead of the map's own persona; the design is opened with the same persona
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Page } from '@playwright/test'
import { expect } from '../../e2e/fixtures/test'
import { mockSchoolAtScale } from '../../e2e/fixtures/scale'
import { reviewScenario } from '../../e2e/fixtures/review-school'
import { SIGNAL_LOST } from '../../test-utils/mocks/sample-school-scenarios'
import { SWITCHES_ON } from '../../test-utils/mocks/sample-school'
import { ACAD_UI_FLAGS } from '../../packages/config/src/acad-flags'
import { FINANCE_UI_FLAGS } from '../../packages/config/src/finance-flags'
import { mockSampleSchool, sampleRoute } from '../../e2e/fixtures/sample-school'
import { serveHandlers } from '../../e2e/fixtures/msw-route'
import { freezeSchoolDay, SCHOOL_DAY } from '../../e2e/fixtures/core-routes'
import type { E2ERole } from '../../e2e/fixtures/role-data.mjs'

export type Device = 'phone' | 'ipad' | 'desktop'

export interface MapEntry {
  status: 'mapped' | 'partial' | 'not built yet'
  design: string
  /** <place>/<view> in places.json (design 2 captures). */
  place?: string
  devices: Device[]
  route?: string
  persona?: string
  themes?: string[]
  lang?: 'en' | 'ne'
  state?: string
  size?: string
  open?: { role: 'button' | 'link' | 'tab'; name: string }
  /** A sheet that opens on another view's route: the query the capture adds, `$params` filled like the route's (map-check: sheets only). */
  search?: string
  /** After `open`: more clicks, typing into a field found by its label, or choosing a sample file, in order. */
  steps?: Step[]
  /**
   * Other personas this state is also judged as (not locked): the lock gives a screen's states for its
   * default persona only, and a role whose unit is on is judged in every state (scripts/design-gate/reach.mjs).
   * Each persona has its own status and runs as `<id>@<persona>`, the design drawn for that persona.
   */
  as?: Record<string, 'mapped' | 'partial' | 'not built yet'>
  /**
   * Elements the frame draws that the backend cannot supply yet. Each selector must match exactly one
   * element on its side; both captures paint it out in the same grey, the rest is still scored, and the
   * gate prints every mask for the verifier. `reason` names the backend ask (#2200 Qnn or its row).
   */
  gaps?: Gap[]
  /** Text the settled React page shows (a regex source); the capture waits for it. */
  expect?: string
  note?: string
  /**
   * The school the React page reads. `review` (every design 2 capture, as scripts/design-lock/v2.mjs
   * writes it): the design's own school, Alder Ridge (e2e/fixtures/sample-school.ts), seen by the
   * capture's persona on the day the design draws (sampleDay). A state other than `default` also
   * serves `scenario`'s MSW handlers (default `<id>:<state>`) in front of the school. Otherwise the
   * parity school at scale, which has no scenarios (the v1 captures).
   */
  school?: 'review'
  scenario?: string
  /**
   * false: a capture, never scored. The page is captured while it shows its loading
   * placeholders (a loading state) instead of settled; the report shows it beside the design.
   */
  score?: false
  /**
   * A saving or sending state: the scenario holds the write, so the page never settles after the last
   * step. It is captured, and scored, while that request is still in flight; if none is, it fails.
   */
  held?: true
  /** coverage.mjs: "built", or the manifest states this entry's screen has built. */
  coverage?: 'built' | string[]
}

/**
 * A step after `open`. `selector` (CSS) finds the element whatever the language; `name` and
 * `label` are matched as written, so a screen captured in Nepali needs `selector`.
 */
export type Step = (
  | { click: { role: 'button' | 'link' | 'tab' | 'option' | 'menuitem'; name: string } | { selector: string }; button?: 'right' }
  | { fill: ({ label: string } | { selector: string }) & { text: string } }
  /** Picks an option, by its words, in a native select found by CSS or by its label. */
  | { select: { selector: string; option: string } | { label: string; option: string } }
  /** Gives a file input (hidden ones too) a file kept in scripts/design-parity/samples, named without a path. */
  | { upload: { selector: string; file: string } }
  /** The signal goes, after what came before: the page keeps what it read and hears the browser's offline event. */
  | { offline: true }
  /** Brings one element to the middle of the screen, as a drawing that scrolls to its own part does. */
  | { scroll: { selector: string } }
  /** Back to the top with the pointer away, after presses that scrolled or left a button hovered: the frame is drawn at rest. */
  | { top: true }
) & {
  /** Only on these devices: a step the frame draws on some widths (a quick look beside the list, never on a phone). */
  devices?: Device[]
}

const SAMPLES = fileURLToPath(new URL('./samples', import.meta.url))

/**
 * A sample file for an `upload` step. Only a bare name: map.json comes from the pull request under
 * judgement, and any other path would hand a file of the judging machine to its app.
 */
export function sampleFile(name: string): string {
  if (!/^[A-Za-z0-9][A-Za-z0-9-]*( [A-Za-z0-9-]+)*\.(csv|xlsx|pdf|jpg|png|doc)$/.test(name)) throw new Error(`not a sample file name: ${name}`)
  return join(SAMPLES, name)
}

/** Centres the first match. Rejects when nothing matches, so a capture never passes on a part it did not find. */
export async function scrollToCentre(page: Page, selector: string): Promise<void> {
  await page.locator(selector).first().evaluate((el) => el.scrollIntoView({ block: 'center' }), undefined, { timeout: 5_000 })
}

/** Takes the browser offline the way a lost signal does: requests fail, navigator.onLine is false, `offline` fires. */
export async function goOffline(page: Page): Promise<void> {
  await page.context().setOffline(true)
  await page.evaluate(() => {
    if (navigator.onLine === false) window.dispatchEvent(new Event('offline'))
  })
  await page.waitForTimeout(400)
}

export interface Gap {
  design: string
  react: string
  reason: string
  /** The devices whose drawing has the part, when not all of them do. */
  devices?: Device[]
}

/** The masks a capture takes on one device. A mask for a part the device's drawing lacks would match nothing. */
export const gapsOn = (gaps: Gap[] | undefined, device: Device) => gaps?.filter((g) => !g.devices || g.devices.includes(device))

/**
 * The flags a capture ran with. The mocked build turns the sample school's "internal" flags on
 * (scripts/capture-flags.mjs writes capture-flags.json beside it); any other build leaves them off.
 */
let BUILD_FLAGS: Promise<boolean> | undefined
export async function captureFlags(page: Page, s: Pick<Screen, 'school'>): Promise<{ internal: 'on' | 'off'; flags: string[]; switches: string[] }> {
  BUILD_FLAGS ??= page.request.get(new URL('/capture-flags.json', page.url()).href).then(async (r) => r.ok() && (await r.json().catch(() => ({}))).sampleSchoolInternal === true).catch(() => false)
  const internal = s.school === 'review' && (await BUILD_FLAGS)
  const all = { ...ACAD_UI_FLAGS, ...FINANCE_UI_FLAGS } as Record<string, string>
  const flags = Object.keys(all).filter((k) => all[k] === 'all' || (internal && (all[k] === 'internal' || all[k] === 'sample'))).sort()
  const switches = s.school === 'review' ? Object.keys(SWITCHES_ON).sort() : []
  return { internal: internal ? 'on' : 'off', flags, switches }
}

export const MASK_COLOR = '#808080'

interface ParityMap {
  devices: Record<Device, [number, number]>
  personas: Record<string, E2ERole>
  screens: Record<string, MapEntry>
}

export const MAP: ParityMap = JSON.parse(readFileSync(new URL('./map.json', import.meta.url), 'utf8'))

export interface ScoreOptions {
  threshold: number
  dmax: number
  tile: number
  edge: number
  dilate: number
  shift: number
  blankWeight: number
  worstShare: number
  weights: { pixels: number; regions: number; worst: number }
}
/** The score's parameters, the settle limits and the calibration expectations (calibration.json). */
export const CALIBRATION: {
  score: ScoreOptions
  structure: { pass: number; tolerance: Record<string, number> }
  floor: number
  settle: { timeoutMs: number; stableMs: number; minText: number }
  expect: Record<string, Record<string, unknown>>
} = JSON.parse(readFileSync(new URL('./calibration.json', import.meta.url), 'utf8'))
export const OUT = process.env.DESIGN_PARITY_OUT ?? '/tmp/design-parity-out'
export const DESIGN_ORIGIN = process.env.DESIGN_PARITY_DESIGN ?? 'http://localhost:8790'

const list = (v: string | undefined) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean)

export interface Screen extends MapEntry {
  id: string
  role: E2ERole
  route: string
  persona: string
}

/**
 * The mapped (and partial) screens this run covers, devices narrowed by the env. `design: true`
 * (the sweep on the approved frames) takes every locked capture, built or not: it never opens React.
 */
export function screens(opts: { design?: boolean } = {}): Screen[] {
  const rx = process.env.DESIGN_PARITY_SCREENS ? new RegExp(process.env.DESIGN_PARITY_SCREENS) : null
  const devs = list(process.env.DESIGN_PARITY_DEVICES)
  const out: Screen[] = []
  for (const [id, e] of Object.entries(MAP.screens)) {
    if (!e.route || !e.persona) continue
    if (rx && !rx.test(id)) continue
    const devices = devs.length ? e.devices.filter((d) => devs.includes(d)) : e.devices
    if (!devices.length) continue
    const personas = list(process.env.DESIGN_PARITY_PERSONAS)
    const built = (status: string) => opts.design || status !== 'not built yet'
    const judged = personas.length ? (built(e.status) ? personas : []) : [...(built(e.status) ? [e.persona] : []), ...Object.entries(e.as ?? {}).filter(([, st]) => built(st)).map(([p]) => p)]
    for (const persona of judged) {
      const own = !personas.length && persona === e.persona
      out.push({ ...e, id: own ? id : `${id}@${persona}`, devices, route: e.route ?? '/', persona: persona ?? 'admin', role: browserRole(persona ?? 'admin') })
    }
  }
  return out
}

export function themesFor(s: Screen, fallback: string[]): string[] {
  const t = list(process.env.DESIGN_PARITY_THEMES)
  return t.length ? t : s.themes ?? fallback
}

export function viewport(d: Device) {
  const [width, height] = MAP.devices[d]
  return { width, height }
}

/** The approved screen's URL: the design reads every dimension from the query. */
export function designUrl(s: Screen, d: Device, theme: string, lang: string): string {
  const q = new URLSearchParams({ device: d, theme, lang, persona: s.persona, size: s.size ?? 'few', state: s.state ?? 'default' })
  return `${DESIGN_ORIGIN}/${s.design}?${q}`
}

/**
 * The prototype's own navigation, the way its walk-through shows a screen (app/host.js): the screen opens
 * with chrome=off, so its kit leaves the sidebar and dock as empty slots, and the host fills them from
 * places/nav.json with a second copy of the kit, as the walk page's own kit does. A screen opened alone
 * would draw the kit's older list of places instead (E-24). Kits, and people with no places of their own,
 * keep the screen's own chrome, as the walk page does. Self-contained (it is serialized).
 */
export const hostNavigation = async ({ key, persona, device, theme, size }: { key: string; persona: string; device: string; theme: string; size: string }): Promise<string> => {
  const libUrl = '/lib.js'
  const hostUrl = '/host.js'
  const fetchFn = window.fetch
  window.fetch = (u, o) => fetchFn(u === 'app.json' ? '/app.json' : u, o)
  try {
    localStorage.setItem('ef-design-2', JSON.stringify({ theme }))
    const lib = await import(libUrl)
    await lib.loadData()
    const v = lib.D.byKey[key]
    if (!v) return 'own'
    const asked = Object.entries((v.personaParam ?? {}) as Record<string, string>).find(([, p]) => p === persona)?.[0] ?? persona
    // fitCase clamps a view that lists no sizes to one school; the sidebar keeps the size the screen was asked at.
    const c = { ...lib.fitCase(v, { persona: asked, size, state: 'default', device }), view: v, device, size }
    if (v.place.kit || !lib.D.nav.personas[c.persona]?.dock.length) return 'own'
    const at = location.href
    history.replaceState(null, '', location.pathname + location.search.replace(/([?&])chrome=off(&|$)/, '$1').replace(/[?&]$/, ''))
    await new Promise((ok, no) => {
      const el = document.createElement('script')
      el.src = '/ds/shell.js?host'
      el.onload = ok
      el.onerror = no
      document.head.append(el)
    })
    history.replaceState(null, '', at)
    const { Frame } = await import(hostUrl)
    new Frame(document.createElement('div')).wire({ contentDocument: document, contentWindow: window }, c)
    return 'hosted'
  } finally {
    window.fetch = fetchFn
  }
}

/**
 * The reference corrected where the prototype leaks a page style into the kit: the dock's place names take
 * their tab's size and colour (14px on iPad, 12px on a phone; the current place in tint ink, DK-3), but a
 * page's own `.nm` (a row name, 15px primary ink in Academics) reaches the kit's `.nm` label inside a tab.
 */
const REFERENCE_FIXES = '.dock .cap .tab > .nm { font-size: inherit !important; line-height: inherit !important; color: inherit !important; }'

/** sweep.js's settle: load, two frames, SETTLE ms (default 200), plus webfonts. With the capture, the screen
 * is shown as the prototype's walk-through shows it (hostNavigation). */
export async function openDesign(page: Page, url: string, s?: Pick<Screen, 'place' | 'persona'>): Promise<void> {
  const q = new URL(url).searchParams
  if (s?.place) {
    const host = async () => {
      await page.goto(url + '&chrome=off', { waitUntil: 'load', timeout: 20_000 })
      return page.evaluate(hostNavigation, { key: s.place!, persona: s.persona, device: q.get('device') ?? 'desktop', theme: q.get('theme') ?? 'light', size: q.get('size') ?? 'few' })
    }
    // One more try when the host's modules fail to load (a busy machine); a second failure stands.
    const how = await host().catch(() => host())
    if (how !== 'hosted') await page.goto(url, { waitUntil: 'load', timeout: 20_000 })
  } else {
    await page.goto(url, { waitUntil: 'load', timeout: 20_000 })
  }
  await page.addStyleTag({ content: REFERENCE_FIXES })
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0))))).catch(() => undefined)
  await page.evaluate(() => document.fonts.ready.then(() => undefined)).catch(() => undefined)
  await page.waitForTimeout(Number(process.env.SETTLE || 200))
}

/**
 * What still marks the page as loading: the app start loader, aria-busy,
 * skeleton blocks (a pulsing or skeleton-classed box with no words), the quiet
 * route loader and title placeholders, each only when it is on screen; plus
 * how much text the first <main> holds. Self-contained (it is serialized).
 */
export const loadingState = (): { pending: string[]; text: number; main: boolean } => {
  const shown = (e: Element) => {
    const r = e.getBoundingClientRect()
    if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return false
    for (let x: Element | null = e; x; x = x.parentElement) {
      const c = getComputedStyle(x)
      if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0) return false
    }
    return true
  }
  const pending: string[] = []
  const html = document.documentElement
  const boot = document.getElementById('ef-boot')
  if (html.classList.contains('ef-booting') || html.classList.contains('ef-boot-ending') || (boot && shown(boot))) pending.push('app start loader')
  const name = (e: Element) => e.getAttribute('aria-label') || String(e.className).split(' ').slice(0, 3).join('.') || e.tagName.toLowerCase()
  const add = (what: string, list: Element[]) => { if (list.length) pending.push(`${list.length} ${what} (${name(list[0]).slice(0, 60)})`) }
  add('aria-busy', [...document.querySelectorAll('[aria-busy="true"]')].filter(shown))
  add('skeleton', [...document.querySelectorAll('.animate-pulse, [class*="skeleton" i], [data-skeleton]')].filter((e) => {
    if (!shown(e) || (e as HTMLElement).innerText?.trim()) return false
    const r = e.getBoundingClientRect()
    return r.width >= 12 && r.height >= 6
  }))
  add('route loader', [...document.querySelectorAll('.ef-quiet-load, [data-title-placeholder]')].filter(shown))
  const main = document.querySelector('main')
  return { pending, text: main ? (main as HTMLElement).innerText.trim().length : 0, main: !!main }
}

const inflight = new WeakMap<Page, Set<unknown>>()

/** Count the page's requests in flight from now on (settle waits for none). */
export function trackRequests(page: Page): void {
  if (inflight.has(page)) return
  const open = new Set<unknown>()
  inflight.set(page, open)
  page.on('request', (r) => { if (!['websocket', 'eventsource'].includes(r.resourceType())) open.add(r) })
  page.on('requestfinished', (r) => open.delete(r))
  page.on('requestfailed', (r) => open.delete(r))
}

/**
 * Wait for the settled page: no loading placeholder on screen, no request in
 * flight (when trackRequests is on), <main> holding at least settle.minText
 * characters (and `expect` when the map gives one), all true for
 * settle.stableMs. Throws `FAILED (load): ...` when that never happens within
 * settle.timeoutMs; such a capture is reported and never scored.
 */
export async function settle(page: Page, expectText?: string): Promise<void> {
  const { timeoutMs, stableMs, minText } = CALIBRATION.settle
  const rx = expectText ? new RegExp(expectText) : null
  const t0 = Date.now()
  let since = 0
  let last = { pending: [] as string[], text: 0, main: false, expected: !rx }
  while (Date.now() - t0 < timeoutMs) {
    const s = await page.evaluate(loadingState).catch(() => ({ pending: ['page navigating'], text: 0, main: false }))
    const busy = inflight.get(page)?.size ?? 0
    if (busy) s.pending.push(`${busy} request${busy === 1 ? '' : 's'} in flight`)
    const expected = rx ? rx.test(await page.locator('body').innerText().catch(() => '')) : true
    last = { ...s, expected }
    if (!s.pending.length && s.main && s.text >= minText && expected) {
      if (!since) since = Date.now()
      if (Date.now() - since >= stableMs) return
    } else since = 0
    await page.waitForTimeout(150)
  }
  const why = [
    ...last.pending,
    ...(!last.main ? ['no <main>'] : last.text < minText ? [`<main> holds ${last.text} characters (under ${minText})`] : []),
    ...(!last.expected ? [`no text matching /${expectText}/`] : []),
  ]
  throw new Error(`FAILED (load): not settled after ${Math.round(timeoutMs / 1000)} s: ${why.join('; ')}`)
}

/**
 * The React page on the mocked API (the e2e fixture already seeded the role
 * session and mockShellApi): the parity school at scale on the school day the
 * e2e suite freezes, settled (see settle), then the map's `open` step if it
 * has one. Returns a note when the open step could not run; throws
 * `FAILED (load): ...` when the page never settles.
 */
/**
 * The page under test may reach only the app it is served from; its API is answered by mocks routed
 * after this one, and every other request (another site, or the approved design served on this
 * machine) is refused.
 */
/** A signed-out visitor has no role to seed: the capture starts signed in and mockSampleSchool takes the session away. */
const browserRole = (persona: string): E2ERole => (persona === 'visitor' ? 'TenantAdmin' : (MAP.personas[persona] ?? 'TenantAdmin'))

/** The design's persona ids that the sample school spells differently. */
const SAMPLE_PERSONA: Record<string, string> = { vp: 'vice-principal' }

/** Screens the app shows to another persona than the locked map's; the design is still drawn for the locked one. */
const SEEN_AS: Readonly<Record<string, string>> = {
  'pending-transport-boarding': 'helper',
  // One state only: the design draws the refusal as the counselor whoever the capture is.
  'academics-classes-grading-policies:no-access': 'counselor',
  // The same for Settings, Grading: refused as a teacher, and read-only as the principal.
  'shell-settings-grading:denied': 'teacher',
  'shell-settings-grading:read-only': 'principal',
}

/**
 * The moment each capture is taken, as the design draws it: Wednesday, February 10, 2027, 10:48 AM
 * Mountain time (the sample school's `now`), except the states the design prints another day or time
 * for, read from the design's own screens (modules/shell/_source/screens/today__new-school.js: the new
 * school's countdown, reading, questions, first morning and first week). Keyed `<screen>:<state>`.
 */
export const SAMPLE_DAYS: Readonly<Record<string, string>> = {
  // The notice board is drawn as of 10:20 AM.
  'final-notices-board:default': '2027-02-10T17:20:00.000Z',
  'final-notices-board:empty': '2027-02-10T17:20:00.000Z',
  'final-notices-board:error': '2027-02-10T17:20:00.000Z',
  // The absence notes are drawn from attendance read at 9:10 AM.
  'final-whatsapp-absence-notes:default': '2027-02-10T16:10:00.000Z',
  'final-whatsapp-absence-notes:empty': '2027-02-10T16:10:00.000Z',
  // absence-notes.html draws its offline line at 9:16, its queued line at 9:12, and the other states from the 9:10 read.
  'final-whatsapp-absence-notes:offline': '2027-02-10T16:16:00.000Z',
  'final-whatsapp-absence-notes:queued': '2027-02-10T16:12:00.000Z',
  'final-whatsapp-absence-notes:changed': '2027-02-10T16:10:00.000Z',
  'final-whatsapp-absence-notes:not-final': '2027-02-10T16:10:00.000Z',
  'final-whatsapp-absence-notes:no-template': '2027-02-10T16:10:00.000Z',
  // queue.html is drawn at 9:16, and its arriving state at 9:13.
  'final-whatsapp-queue:default': '2027-02-10T16:16:00.000Z',
  'final-whatsapp-queue:big': '2027-02-10T16:16:00.000Z',
  'final-whatsapp-queue:offline': '2027-02-10T16:16:00.000Z',
  'final-whatsapp-queue:arriving': '2027-02-10T16:13:00.000Z',
  'pending-forms-compose:default': '2027-02-10T17:48:00.000Z',
  // Classes is drawn as of 10:20 AM, and at 10:48 AM only once the late classes are asked for (not-marked, reminded). A teacher's cards count to 11:00 AM from 10:48.
  ...Object.fromEntries(['default', 'big', 'empty', 'error', 'loading', 'offline', 'no-access', 'to-fix', 'fix-confirm', 'fix-move', 'searched', 'no-match', 'grade-menu', 'grade-picked', 'no-classwork'].map((state) => [`academics-classes-list:${state}`, '2027-02-10T17:20:00.000Z'])),
  'academics-classes-list:default:teacher': '2027-02-10T17:48:00.000Z',
  // Grade 8 B's roll before its 9:41 AM save, as Owen Wright comes in late; then Simon Myers coming in at 10:46 AM.
  'academics-classes-rollcall:cancel-ask': '2027-02-10T16:36:00.000Z',
  'academics-classes-rollcall:saving': '2027-02-10T16:36:00.000Z',
  'academics-classes-rollcall:save-error': '2027-02-10T16:36:00.000Z',
  'academics-classes-rollcall:changing': '2027-02-10T17:46:00.000Z',
  // "This month" from the day: the drawn January on its last school day, and February's first morning before anything is marked.
  ...Object.fromEntries(['default', 'big', 'offline'].map((state) => [`people-attendance-attendance-month:${state}`, '2027-01-29T17:48:00.000Z'])),
  ...Object.fromEntries(['empty', 'error', 'loading'].map((state) => [`people-attendance-attendance-month:${state}`, '2027-02-01T17:48:00.000Z'])),
  'pending-transport-boarding:default': '2027-02-10T15:17:00.000Z',
  // Settings, Grading offline shows figures from 10:40 AM.
  'shell-settings-grading:offline': '2027-02-10T17:40:00.000Z',
  // Grading policies offline shows what was saved at 10:12 AM.
  'academics-classes-grading-policies:offline': '2027-02-10T17:12:00.000Z',
  // Payments offline shows figures from 9:40 AM.
  'finance-payments-payments:offline': '2027-02-10T16:40:00.000Z',
  'shell-today-new-school:default': '2026-08-21T17:20:00.000Z',
  'shell-today-new-school:loading': '2026-08-21T17:20:00.000Z',
  'shell-today-new-school:error': '2026-08-21T17:20:00.000Z',
  'shell-today-new-school:offline': '2026-08-21T17:20:00.000Z',
  'shell-today-new-school:reading': '2026-08-12T16:52:00.000Z',
  'shell-today-new-school:questions': '2026-08-12T17:10:00.000Z',
  'shell-today-new-school:first-morning': '2026-08-24T16:18:00.000Z',
  'shell-today-new-school:first-week': '2026-08-27T16:48:00.000Z',
  // Bus 2's morning (modules/people/_source/screens/transport__driver-trip.js): on the way to Mill Creek plaza, at it, before leaving, at school.
  'people-transport-driver-trip:default': '2027-02-10T15:20:00.000Z',
  'people-transport-driver-trip:delay': '2027-02-10T15:20:00.000Z',
  'people-transport-driver-trip:stand-in': '2027-02-10T15:20:00.000Z',
  'people-transport-driver-trip:offline': '2027-02-10T15:20:00.000Z',
  'people-transport-driver-trip:error': SIGNAL_LOST.driver.now,
  'people-transport-driver-trip:loading': '2027-02-10T15:20:00.000Z',
  'people-transport-driver-trip:stopped': '2027-02-10T15:24:00.000Z',
  'people-transport-driver-trip:before': '2027-02-10T14:42:00.000Z',
  'people-transport-driver-trip:done': '2027-02-10T15:56:00.000Z',
  // The morning trips as the office watches them (8:42 AM), and boarding at the east gate (4:07 PM).
  'people-transport-transport-overview:default': '2027-02-10T15:42:00.000Z',
  'people-transport-gate-boarding:default': '2027-02-10T23:07:00.000Z',
  // The same morning as Ethan's mother reads it (transport__parent-bus.js), and 4:42 PM.
  'people-transport-parent-bus:default': '2027-02-10T15:04:00.000Z',
  'people-transport-parent-bus:late': '2027-02-10T15:04:00.000Z',
  'people-transport-parent-bus:not-riding': '2027-02-10T15:04:00.000Z',
  // The night count is drawn at 8 PM at school: a pass due at 5 PM reads late.
  'people-residence-warden-roll-call:default': '2027-02-11T03:00:00.000Z',
  'people-transport-parent-bus:two-children': '2027-02-10T15:04:00.000Z',
  'people-transport-parent-bus:offline': '2027-02-10T15:04:00.000Z',
  'people-transport-parent-bus:loading': '2027-02-10T15:04:00.000Z',
  'people-transport-parent-bus:error': SIGNAL_LOST.parent.now,
  'people-transport-parent-bus:on-board': '2027-02-10T15:13:00.000Z',
  'people-transport-parent-bus:afternoon': '2027-02-10T23:42:00.000Z',
}

/** The pinned moment for a capture (ISO, UTC), for one persona where the design draws theirs at another time; undefined is the sample school's own `now`. */
export function sampleDay(screen: string, state?: string, persona?: string): string | undefined {
  const drawn = `${screen}:${state ?? 'default'}`
  return SAMPLE_DAYS[`${drawn}:${persona}`] ?? SAMPLE_DAYS[drawn] ?? (screen === 'shell-today-new-school' ? SAMPLE_DAYS['shell-today-new-school:default'] : undefined)
}

const APP_ORIGIN = new URL(process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000').origin

export async function openReact(page: Page, s: Screen, d: Device, opts: { mock?: boolean } = {}): Promise<string | undefined> {
  // The sweep opens one page many times: an offline state before this one must not leave it offline.
  await page.context().setOffline(false)
  // On the context, so a popup the page opens is held to it too; service workers are blocked in playwright.config.ts.
  await page.context().route((url) => url.origin !== APP_ORIGIN, (route) => route.abort('blockedbyclient'))
  if (opts.mock !== false && s.school === 'review') {
    const screen = s.id.replace(/@.*$/, '').replace(/--.*$/, '')
    await mockSampleSchool(page, { persona: s.route === '/login' ? 'visitor' : SEEN_AS[`${screen}:${s.state}`] ?? SEEN_AS[screen] ?? SAMPLE_PERSONA[s.persona] ?? s.persona, now: sampleDay(screen, s.state, s.persona), studentLeave: screen !== 'shell-today-today' })
    // A state's own handlers (an error, a hold, an empty list) answer first; the school answers the rest.
    const own = (s.state ?? 'default') === 'default' && !s.scenario ? [] : (reviewScenario(s.scenario ?? `${screen}:${s.state}`) ?? [])
    if (own.length) await serveHandlers(page, own, { skip: (url) => /^\/api\/(users\/me(\/|$)|tenants\/[^/]+$|schools$)/.test(url.pathname) })
  } else if (opts.mock !== false) {
    // The design's `many` size is the large school; one and few are the parity school.
    await mockSchoolAtScale(page, s.role, { today: SCHOOL_DAY, size: s.size === 'many' ? 'large' : 'parity' })
    await freezeSchoolDay(page)
  }
  await page.setViewportSize(viewport(d))
  // The kit's iPad is the tablet in the hand: touch, no hover, so the shell draws the dock, not the rail.
  if (d === 'ipad') await (await page.context().newCDPSession(page)).send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  // The design prints a Mac's shortcuts (⌘K); the runner is Linux, where the app would print Ctrl. A phone has no keys.
  if (d !== 'phone') await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'MacIntel', configurable: true }))
  trackRequests(page)
  if (s.persona === 'driver' && !SEEN_AS[s.id.replace(/@.*$/, '').replace(/--.*$/, '')]) {
    // Drive reads the bus's position; the sample school's bus stands at BUS_PLACE (test-utils/fixtures/sample-school/transport.ts).
    await page.context().grantPermissions(['geolocation'])
    await page.context().setGeolocation({ latitude: 39.74, longitude: -104.99 })
  }
  await page.goto(s.school === 'review' ? sampleRoute(s.id, s.route, s.search) : s.route)
  if (s.score === false) {
    await expect(page, `${s.route} bounced to sign-in: the mocked session did not hold`).not.toHaveURL(/\/login/)
    await expect(page.locator('main').first()).toBeVisible({ timeout: 60_000 }).catch(() => undefined)
    await settleModule(page)
    await holdLoading(page)
    return undefined
  }
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => undefined)
  if (s.route !== '/login') await expect(page, `${s.route} bounced to sign-in: the mocked session did not hold`).not.toHaveURL(/\/login/)
  // 60 s: a fresh dev server compiles a route on its first request.
  await expect(page.locator('main').first()).toBeVisible({ timeout: 60_000 }).catch(() => undefined)
  await settleModule(page)
  await settle(page, s.expect)
  await page.evaluate(() => document.fonts.ready.then(() => undefined)).catch(() => undefined)
  // Let entrance motion finish so the picture is the settled page (as e2e/screens does),
  // then check again: a later stage (a lazy chunk, a dependent query) may have started loading.
  await page.waitForTimeout(600)
  await settle(page, s.expect)
  // The offline states are drawn on what the page had read before the signal went.
  if (s.state === 'offline' && s.school === 'review' && !s.steps?.some((step) => 'offline' in step)) await goOffline(page)
  const steps: Step[] = [...(s.open ? [{ click: s.open }] : []), ...(s.steps ?? [])]
  for (const [i, step] of steps.entries()) {
    if (step.devices && !step.devices.includes(d)) continue
    try {
      if ('offline' in step) await goOffline(page)
      else if ('scroll' in step) await scrollToCentre(page, step.scroll.selector)
      else if ('top' in step) {
        await page.mouse.move(0, 0)
        await page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('main, main *').forEach((el) => { el.scrollTop = 0 }) })
      }
      else if ('upload' in step) await page.locator(step.upload.selector).first().setInputFiles(sampleFile(step.upload.file), { timeout: 5_000 })
      else if ('click' in step) await ('selector' in step.click ? page.locator(step.click.selector) : page.getByRole(step.click.role, { name: new RegExp(step.click.name) })).first().click({ timeout: 5_000, button: step.button })
      else if ('select' in step) await ('selector' in step.select ? page.locator(step.select.selector) : page.getByLabel(new RegExp(step.select.label))).first().selectOption({ label: step.select.option }, { timeout: 5_000 })
      else await ('selector' in step.fill ? page.locator(step.fill.selector) : page.getByLabel(new RegExp(step.fill.label))).first().fill(step.fill.text, { timeout: 5_000 })
      await page.waitForTimeout(400)
    } catch {
      if ('offline' in step) return 'could not take the page offline'
      if ('scroll' in step) return `could not scroll to ${step.scroll.selector}`
      if ('upload' in step) return `could not choose ${step.upload.file} in ${step.upload.selector}`
      if ('select' in step) return `could not choose ${step.select.option} in ${'selector' in step.select ? step.select.selector : `/${step.select.label}/`}`
      return 'click' in step
        ? `could not open: ${'selector' in step.click ? step.click.selector : `${step.click.role} /${step.click.name}/`}`
        : `could not type into ${'selector' in step.fill ? step.fill.selector : `/${step.fill.label}/`}`
    }
    if (s.held && i === steps.length - 1) await stillHeld(page)
    else {
      await settle(page)
      await page.waitForTimeout(300)
    }
  }
  return undefined
}

/** Passes while the page is still waiting for a request it sent (see Screen.held). */
export async function stillHeld(page: Page): Promise<void> {
  await page.waitForTimeout(CALIBRATION.settle.stableMs)
  if (!inflight.get(page)?.size) throw new Error('FAILED (load): "held" is set but no request is in flight after the last step')
}

/** The gap masks for one side: each selector's locator and how many elements it matched (it must be 1). */
export async function gapMasks(page: Page, gaps: Gap[] | undefined, side: 'design' | 'react') {
  const out: { locator: ReturnType<Page['locator']>; selector: string; count: number; share: number; reason: string }[] = []
  const vp = page.viewportSize() ?? { width: 1, height: 1 }
  for (const g of gaps ?? []) {
    const selector = g[side]
    if (!selector) continue
    const locator = page.locator(selector)
    const count = await locator.count()
    const box = count === 1 ? await locator.boundingBox().catch(() => null) : null
    const seen = box ? Math.max(0, Math.min(box.x + box.width, vp.width) - Math.max(box.x, 0)) * Math.max(0, Math.min(box.y + box.height, vp.height) - Math.max(box.y, 0)) : 0
    out.push({ locator, selector, count, share: seen / (vp.width * vp.height), reason: g.reason })
  }
  return out
}

/**
 * A loading capture's wait: the page's own loading placeholder (aria-busy or a
 * skeleton block, not the app start loader or the route loader) on screen and
 * steady for settle.stableMs, then entrance motion, then still there. Throws
 * `FAILED (capture): ...` when the page never shows one (the read was not held,
 * or the screen draws no loading state).
 */
async function holdLoading(page: Page): Promise<void> {
  const { timeoutMs, stableMs } = CALIBRATION.settle
  const own = (p: string[]) => p.some((x) => /^\d+ (aria-busy|skeleton) /.test(x)) && !p.some((x) => /app start loader|route loader/.test(x))
  const t0 = Date.now()
  let since = 0
  let last: string[] = []
  while (Date.now() - t0 < timeoutMs) {
    last = (await page.evaluate(loadingState).catch(() => ({ pending: ['page navigating'] }))).pending
    if (own(last)) {
      if (!since) since = Date.now()
      if (Date.now() - since >= stableMs) break
    } else since = 0
    await page.waitForTimeout(150)
  }
  await page.evaluate(() => document.fonts.ready.then(() => undefined)).catch(() => undefined)
  await page.waitForTimeout(600)
  last = (await page.evaluate(loadingState).catch(() => ({ pending: [] as string[] }))).pending
  if (!own(last)) throw new Error(`FAILED (capture): no loading placeholder held on screen (${last.join('; ') || 'nothing pending'})`)
}

/**
 * Wait out the module loader (`role=status` quiet line) until the page is drawn.
 * The dev server compiles Academics, People and Finance lazily on first use,
 * and the chunk that compile hands the page can arrive with a disposed module
 * ("factory is undefined"), so the page shows the module error. A reload loads
 * the compiled module; a production bundle never takes this path.
 */
async function settleModule(page: Page): Promise<void> {
  const loader = page.locator('.ef-quiet-load')
  const failed = page.getByRole('button', { name: 'Reload Page' })
  for (let attempt = 0; attempt < 2; attempt++) {
    await expect(loader).toHaveCount(0, { timeout: 90_000 })
    if (!(await failed.isVisible())) return
    await page.reload()
    await expect(page.locator('main').first()).toBeVisible({ timeout: 60_000 })
  }
  await expect(failed, 'the module failed to load twice').toHaveCount(0)
}

export function slug(...parts: string[]): string {
  return parts.join('--').replace(/[^a-z0-9-]+/gi, '-')
}
