#!/usr/bin/env node
/**
 * map.json against the locked design: node scripts/design-lock/map-check.mjs
 *
 * Rebuilds the captures the locked places.json gives (v2.mjs expected) from DESIGN_LOCKED_DIR, or
 * DESIGN_SOURCE_DIR, and fails on any capture missing from map.json, any capture the design does not
 * give, and any change to a locked field. A builder may change status, scenario(s) and gaps, and add
 * how React reaches the state (open, steps, interactions, expect, note, score, held, coverage, size), and `as`
 * (the other personas a state is also judged as).
 * A golden capture, keyed `<locked id>@golden-<name>`, scores a kit's golden page against the frame
 * it was built from: the same locked fields as that capture except the route, which is
 * /dev/golden/<name> (in the app frame) or /dev/door/<name> (a public door, outside it), status
 * mapped, and apps/shell/src/pages/_golden/<name>/index.tsx in the app.
 * With no design checkout (the fast PR gate) it says so and passes; design-gate.yml has one.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expected } from './v2.mjs'

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const APP = resolve(process.env.DESIGN_GATE_APP ?? ROOT)
export const LOCKED_FIELDS = ['design', 'place', 'kind', 'route', 'persona', 'state', 'devices', 'themes', 'lang', 'school']

/** `<screen>` or `<screen>--<state or persona>`: lower-case words and hyphens, never "null" or "undefined". */
const SCREEN_ID = /^(?!(null|undefined)(--|$))[a-z0-9]+(-[a-z0-9]+)*(--[a-z0-9]+(-[a-z0-9]+)*)?$/

const GOLDEN = /^(.+)@golden-([a-z0-9]+(?:-[a-z0-9]+)*)$/

/** `<locked id>@golden-<name>` -> { base, name }, or null for any other key. */
export function goldenKey(id) {
  const m = GOLDEN.exec(id)
  return m ? { base: m[1], name: m[2] } : null
}

/** The golden page file a golden capture names, relative to the app. */
export const goldenFile = (name) => `apps/shell/src/pages/_golden/${name}/index.tsx`

function goldenProblems(id, { base, name }, h, want, exists) {
  const w = want.screens[base]
  if (!SCREEN_ID.test(base) || !w) return [`${id}: ${base} is not a capture of the locked design, so no golden page can stand for it`]
  const problems = []
  const show = (v) => (v === undefined ? 'none' : JSON.stringify(v))
  for (const f of LOCKED_FIELDS) if (f !== 'route' && JSON.stringify(w[f]) !== JSON.stringify(h[f])) problems.push(`${id}: ${f} is ${show(h[f])}, ${base} gives ${show(w[f])}`)
  if (h.route !== `/dev/golden/${name}` && h.route !== `/dev/door/${name}`) problems.push(`${id}: route is ${show(h.route)}; a golden capture is drawn at /dev/golden/${name} or /dev/door/${name}`)
  if (h.status !== 'mapped') problems.push(`${id}: status is ${show(h.status)}; a golden capture is only listed to be scored (mapped)`)
  if (!exists(goldenFile(name))) problems.push(`${id}: ${goldenFile(name)} does not exist`)
  return problems
}

/**
 * `search` opens a sheet that lives on another view's route (Cover a class on /academics/timetable):
 * the query the capture adds, its `$params` filled like the route's. Only a sheet takes one, and it
 * may not name a key the route already fills, so the route the reach and route checks match stays bare.
 */
export function searchProblems(id, h) {
  if (h.search === undefined) return []
  const problems = []
  if (typeof h.search !== 'string' || !h.search || h.search.startsWith('?')) problems.push(`${id}: search must be a query without its "?", e.g. "view=cover&section=$coverSectionId"`)
  if (h.kind !== 'sheet') problems.push(`${id}: search is for a sheet opened on another view's route; this capture's kind is ${JSON.stringify(h.kind)}`)
  const routeKeys = new Set([...String(h.route ?? '').matchAll(/\$(\w+)/g)].map((m) => m[1]))
  for (const m of String(h.search).matchAll(/\$(\w+)/g)) if (routeKeys.has(m[1])) problems.push(`${id}: search names $${m[1]}, which the route already takes`)
  return problems
}

/** The lock holds a place's path; a screen drawn at a view of it also carries that view's query. */
const sameAddress = (locked, mapped) => mapped === locked || Boolean(locked && mapped?.startsWith(`${locked}?`))

export function compareMap(want, have, exists = (f) => existsSync(join(APP, f))) {
  const problems = []
  const show = (v) => (v === undefined ? 'none' : JSON.stringify(v))
  for (const k of ['devices', 'personas']) if (JSON.stringify(want[k]) !== JSON.stringify(have[k])) problems.push(`${k}: ${show(have[k])}, the lock gives ${show(want[k])}`)
  for (const [id, w] of Object.entries(want.screens)) {
    const h = have.screens?.[id]
    if (!h) {
      problems.push(`${id}: missing (the locked design has it)`)
      continue
    }
    for (const f of LOCKED_FIELDS) if (!(f === 'route' ? sameAddress(w[f], h[f]) : JSON.stringify(w[f]) === JSON.stringify(h[f]))) problems.push(`${id}: ${f} is ${show(h[f])}, the lock gives ${show(w[f])}`)
    problems.push(...searchProblems(id, h))
  }
  for (const id of Object.keys(have.screens ?? {})) {
    const g = goldenKey(id)
    if (g) problems.push(...goldenProblems(id, g, have.screens[id], want, exists))
    else if (!SCREEN_ID.test(id)) problems.push(`${JSON.stringify(id)}: not a screen id (a capture is keyed by its design screen id, e.g. academics-students-list--empty)`)
    else if (!want.screens[id]) problems.push(`${id}: not a capture of the locked design`)
    problems.push(...asProblems(id, have.screens[id], have.personas ?? {}))
  }
  return problems
}

/** `as` judges a state as other personas too: map persona -> its own status, other than its own persona, on a state that isn't default. */
export function asProblems(id, h, personas) {
  if (h.as === undefined) return []
  if (!h.as || typeof h.as !== 'object' || Array.isArray(h.as) || !Object.keys(h.as).length) return [`${id}: as must map each persona to its status`]
  const out = []
  if ((h.state ?? 'default') === 'default') out.push(`${id}: as is for a state; a default capture is judged as another persona by that persona's own capture`)
  if (goldenKey(id)) out.push(`${id}: a golden capture takes no as`)
  for (const [p, st] of Object.entries(h.as)) {
    if (!(p in personas)) out.push(`${id}: as names ${p}, which is not a persona in map.json`)
    if (p === h.persona) out.push(`${id}: as names ${p}, the capture's own persona`)
    if (!['mapped', 'partial', 'not built yet'].includes(st)) out.push(`${id}: as gives ${p} the status ${JSON.stringify(st)}`)
  }
  return out
}

async function main() {
  const dir = [process.env.DESIGN_LOCKED_DIR, process.env.DESIGN_SOURCE_DIR].find((d) => d && existsSync(join(d, 'places/places.json')))
  if (!dir) {
    console.log('map check: map.json not checked here (no design checkout); design-gate checks it')
    return 0
  }
  const want = await expected(dir)
  const have = JSON.parse(readFileSync(join(ROOT, 'scripts/design-parity/map.json'), 'utf8'))
  const problems = compareMap(want, have)
  if (problems.length) {
    console.error(`map check: map.json differs from the locked design in ${problems.length} place(s); only status, scenario(s), gaps and how React reaches a state may change:\n  ${problems.join('\n  ')}`)
    return 1
  }
  console.log(`map check: map.json holds all ${Object.keys(want.screens).length} locked captures`)
  return 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(await main())
