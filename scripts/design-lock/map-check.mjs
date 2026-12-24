#!/usr/bin/env node
/**
 * map.json against the locked design: node scripts/design-lock/map-check.mjs
 *
 * Rebuilds the captures the locked places.json gives (v2.mjs expected) from DESIGN_LOCKED_DIR, or
 * DESIGN_SOURCE_DIR, and fails on any capture missing from map.json, any capture the design does not
 * give, and any change to a locked field. A builder may change status, scenario(s) and gaps, and add
 * how React reaches the state (open, steps, interactions, expect, note, score, coverage, size).
 * With no design checkout (the fast PR gate) it says so and passes; design-gate.yml has one.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expected } from './v2.mjs'

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)))
export const LOCKED_FIELDS = ['design', 'place', 'kind', 'route', 'persona', 'state', 'devices', 'themes', 'lang', 'school']

/** `<screen>` or `<screen>--<state or persona>`: lower-case words and hyphens, never "null" or "undefined". */
const SCREEN_ID = /^(?!(null|undefined)(--|$))[a-z0-9]+(-[a-z0-9]+)*(--[a-z0-9]+(-[a-z0-9]+)*)?$/

export function compareMap(want, have) {
  const problems = []
  const show = (v) => (v === undefined ? 'none' : JSON.stringify(v))
  for (const k of ['devices', 'personas']) if (JSON.stringify(want[k]) !== JSON.stringify(have[k])) problems.push(`${k}: ${show(have[k])}, the lock gives ${show(want[k])}`)
  for (const [id, w] of Object.entries(want.screens)) {
    const h = have.screens?.[id]
    if (!h) {
      problems.push(`${id}: missing (the locked design has it)`)
      continue
    }
    for (const f of LOCKED_FIELDS) if (JSON.stringify(w[f]) !== JSON.stringify(h[f])) problems.push(`${id}: ${f} is ${show(h[f])}, the lock gives ${show(w[f])}`)
  }
  for (const id of Object.keys(have.screens ?? {})) {
    if (!SCREEN_ID.test(id)) problems.push(`${JSON.stringify(id)}: not a screen id (a capture is keyed by its design screen id, e.g. academics-students-list--empty)`)
    else if (!want.screens[id]) problems.push(`${id}: not a capture of the locked design`)
  }
  return problems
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
