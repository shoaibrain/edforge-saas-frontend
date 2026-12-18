/**
 * Shared by parity.spec.ts and sweep.spec.ts: the screen map, the cases a run
 * covers, and how each side is opened. run.mjs sets the env this reads.
 *
 *   DESIGN_PARITY_OUT       output dir (default /tmp/design-parity-out)
 *   DESIGN_PARITY_DESIGN    origin of the static server holding design-review/
 *   DESIGN_PARITY_SCREENS   regex on the screen id (default: every mapped screen)
 *   DESIGN_PARITY_DEVICES   phone,ipad,desktop (default: the screen's own devices)
 *   DESIGN_PARITY_THEMES    light,dark
 */

import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { expect } from '../../e2e/fixtures/test'
import { mockSchoolAtScale } from '../../e2e/fixtures/scale'
import { freezeSchoolDay, SCHOOL_DAY } from '../../e2e/fixtures/core-routes'
import type { E2ERole } from '../../e2e/fixtures/role-data.mjs'
import { applyScenario } from './scenarios'

export type Device = 'phone' | 'ipad' | 'desktop'

export interface MapEntry {
  status: 'mapped' | 'partial' | 'not built yet'
  design: string
  devices: Device[]
  route?: string
  persona?: string
  themes?: string[]
  lang?: 'en' | 'ne'
  state?: string
  size?: string
  open?: { role: 'button' | 'link' | 'tab'; name: string }
  /** Text the settled React page shows (a regex source); the capture waits for it. */
  expect?: string
  note?: string
  /** A scenario in scenarios.ts (`<screen id>:<state>`) applied over the parity school before navigating. */
  scenario?: string
}

interface ParityMap {
  devices: Record<Device, [number, number]>
  personas: Record<string, E2ERole>
  screens: Record<string, MapEntry>
}

export const MAP: ParityMap = JSON.parse(readFileSync(new URL('./map.json', import.meta.url), 'utf8'))
export const OUT = process.env.DESIGN_PARITY_OUT ?? '/tmp/design-parity-out'
export const DESIGN_ORIGIN = process.env.DESIGN_PARITY_DESIGN ?? 'http://localhost:8790'

const list = (v: string | undefined) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean)

export interface Screen extends MapEntry {
  id: string
  role: E2ERole
  route: string
  persona: string
}

/** The mapped (and partial) screens this run covers, devices narrowed by the env. */
export function screens(): Screen[] {
  const rx = process.env.DESIGN_PARITY_SCREENS ? new RegExp(process.env.DESIGN_PARITY_SCREENS) : null
  const devs = list(process.env.DESIGN_PARITY_DEVICES)
  const out: Screen[] = []
  for (const [id, e] of Object.entries(MAP.screens)) {
    if (e.status === 'not built yet' || !e.route || !e.persona) continue
    if (rx && !rx.test(id)) continue
    const devices = devs.length ? e.devices.filter((d) => devs.includes(d)) : e.devices
    if (!devices.length) continue
    out.push({ ...e, id, devices, route: e.route, persona: e.persona, role: MAP.personas[e.persona] ?? 'TenantAdmin' })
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

/** sweep.js's settle: load, two frames, SETTLE ms (default 200), plus webfonts. */
export async function openDesign(page: Page, url: string): Promise<void> {
  await page.goto(url, { waitUntil: 'load', timeout: 20_000 })
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0))))).catch(() => undefined)
  await page.evaluate(() => document.fonts.ready.then(() => undefined)).catch(() => undefined)
  await page.waitForTimeout(Number(process.env.SETTLE || 200))
}

/**
 * The React page on the mocked API (the e2e fixture already seeded the role
 * session and mockShellApi): the parity school at scale on the school day the
 * e2e suite freezes, then the map's `open` step if it has one. Returns a note
 * when the open step could not run.
 */
export async function openReact(page: Page, s: Screen, d: Device): Promise<string | undefined> {
  // The design's `many` size is the large school; one and few are the parity school.
  await mockSchoolAtScale(page, s.role, { today: SCHOOL_DAY, size: s.size === 'many' ? 'large' : 'parity' })
  await freezeSchoolDay(page)
  if (s.scenario) await applyScenario(page, s.scenario, { today: SCHOOL_DAY })
  await page.setViewportSize(viewport(d))
  await page.goto(s.route)
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => undefined)
  await expect(page, `${s.route} bounced to sign-in: the mocked session did not hold`).not.toHaveURL(/\/login/)
  // 60 s: a fresh dev server compiles a route on its first request.
  await expect(page.locator('main').first()).toBeVisible({ timeout: 60_000 })
  if (s.expect) await expect(page.getByText(new RegExp(s.expect)).first(), `${s.route} never showed /${s.expect}/`).toBeVisible({ timeout: 60_000 })
  await page.evaluate(() => document.fonts.ready.then(() => undefined)).catch(() => undefined)
  // Let entrance motion finish so the picture is the settled page (as e2e/screens does).
  await page.waitForTimeout(600)
  if (!s.open) return undefined
  try {
    await page.getByRole(s.open.role, { name: new RegExp(s.open.name) }).first().click({ timeout: 5_000 })
    await page.waitForTimeout(400)
    return undefined
  } catch {
    return `could not open: ${s.open.role} /${s.open.name}/`
  }
}

export function slug(...parts: string[]): string {
  return parts.join('--').replace(/[^a-z0-9-]+/gi, '-')
}
