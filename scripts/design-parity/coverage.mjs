#!/usr/bin/env node
/**
 * Design coverage table (W0-8).
 *
 *   pnpm design:coverage             write coverage.json + coverage.md, then gate
 *   pnpm design:coverage --check     fail when the committed files are stale, then gate
 *   pnpm design:coverage --refresh   recopy the five manifests from DESIGN_REVIEW_DIR
 *                                    (default /mnt/project-files/design-review) first
 *   pnpm design:coverage --captures <dir>
 *                                    also hold built states to the images a parity run
 *                                    wrote to <dir> (`<capture>--<device>--<theme>--react.png`);
 *                                    gates only, the committed files are not touched
 *
 * One row per approved screen, one line per state its manifest lists:
 *   screen id -> plan task -> state -> expected MSW scenario -> capture -> status.
 *
 * map.json fields read per screen (all optional):
 *   task       plan task id (e.g. "FS-7"); "unassigned" when absent
 *   coverage   "built" marks every state of the screen as shipped; a list of the
 *              manifest's states marks only those. map.json `status` ("mapped",
 *              "partial") only says a route exists to compare, not that a state is built.
 *   scenarios  { state: MSW scenario name }  registered scenarios
 *   captures   { state: capture name }       registered captures
 * A map entry keyed `<id>--as-<persona>` (one of the screen's manifest personas)
 * is that persona's capture of the screen (pnpm gate:design requires one per persona).
 * Expected names are derived: scenario `<id>:<state>`, capture `<id>--<state>`.
 * A capture name counts only when map.json has an entry of that name (or, with
 * --captures, an image of it exists). A map entry keyed `<id>--<state>` (one of
 * the screen's own states) is that state's capture. An entry whose route is a
 * dev page registered in apps/shell/src/router.tsx, keyed `<owner>-<page>-...`
 * (owner kit, dev or fs<N>; page the dev route's name), is a kit's dev fixture,
 * not a screen. Any other key a manifest does not list is reported.
 *
 * A built state needs a capture entry that the parity harness captures (a route
 * outside /dev/, a persona, not `not built yet`, its `state` that state) and,
 * unless the persona alone reaches it (no-access), an MSW scenario that the
 * capture entry applies. Exit 1 when one does not.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = fileURLToPath(new URL('.', import.meta.url))
const AREAS = ['shell', 'onboarding', 'academics', 'people', 'finance']
const MANIFESTS = join(DIR, 'manifests')
const ROUTER = process.env.DESIGN_COVERAGE_ROUTER || join(DIR, '../../apps/shell/src/router.tsx')
/** States the capture's persona reaches with the parity school as it is: no scenario needed. */
const PERSONA_STATES = new Set(['no-access'])
const argv = process.argv.slice(2)
const refresh = argv.includes('--refresh')
const check = argv.includes('--check')
const capturesDir = argv.includes('--captures') ? argv[argv.indexOf('--captures') + 1] : null
if (argv.includes('--captures') && (!capturesDir || !existsSync(capturesDir))) {
  console.error(`coverage: --captures needs a directory a parity run wrote (${capturesDir ?? 'none given'})`)
  process.exit(2)
}

if (refresh) {
  const src = process.env.DESIGN_REVIEW_DIR || '/mnt/project-files/design-review'
  mkdirSync(MANIFESTS, { recursive: true })
  for (const a of AREAS) {
    const from = join(src, `manifest.${a}.json`)
    if (!existsSync(from)) {
      console.error(`coverage: missing ${from}`)
      process.exit(2)
    }
    // Normalised so refreshes diff cleanly whatever indent the design team used.
    writeFileSync(join(MANIFESTS, `manifest.${a}.json`), JSON.stringify(JSON.parse(readFileSync(from, 'utf8')), null, 2) + '\n')
  }
  console.log(`coverage: manifests refreshed from ${src}`)
}

if (!existsSync(ROUTER)) {
  console.error(`coverage: ${ROUTER} missing; the dev fixtures are checked against its dev routes`)
  process.exit(2)
}
const DEV_PATHS = new Set([...readFileSync(ROUTER, 'utf8').matchAll(/path:\s*'(\/dev\/[^'?]+)'/g)].map((m) => m[1]))

const map = JSON.parse(readFileSync(join(DIR, 'map.json'), 'utf8')).screens ?? {}
const images = capturesDir ? readdirSync(capturesDir).filter((f) => f.endsWith('--react.png')) : []
const rows = []
const problems = []
const seen = new Set()

/** The capture's images in --captures, one per device it was taken on. */
const imageDevices = (name) => new Set(images.filter((f) => f.startsWith(`${name}--`)).map((f) => f.slice(name.length + 2).split('--')[0]))
/** A capture name counts when a map entry has that name, or a parity run left its image. */
const counts = (name) => !!name && (!!map[name] || imageDevices(name).size > 0)

/** Why a built state's capture would not show that state, or null. */
function captureGap(screenId, state, name, scenario) {
  const e = map[name]
  if (!e) return `capture ${name} has no map.json entry`
  if (e.status === 'not built yet' || !e.route || !e.persona) return `capture ${name} is not captured (needs a route, a persona and a status other than not built yet)`
  if (e.route.startsWith('/dev/')) return `capture ${name} is a dev fixture, not the screen's route`
  if (e.state !== state) return `capture ${name} draws state ${e.state ?? 'default'}, not ${state}`
  const applied = e.scenario ?? (e.school === 'review' ? `${name.replace(/--.*$/, '')}:${e.state ?? 'default'}` : undefined)
  if (!PERSONA_STATES.has(state) && applied !== scenario) return `capture ${name} does not apply the scenario ${scenario}`
  if (capturesDir) {
    const missing = (e.devices ?? []).filter((d) => !imageDevices(name).has(d))
    if (missing.length) return `capture ${name} has no image in ${capturesDir} for ${missing.join(', ')}`
  }
  return null
}

for (const area of AREAS) {
  const file = join(MANIFESTS, `manifest.${area}.json`)
  if (!existsSync(file)) {
    console.error(`coverage: ${file} missing; run with --refresh`)
    process.exit(2)
  }
  for (const s of JSON.parse(readFileSync(file, 'utf8'))) {
    seen.add(s.id)
    for (const persona of s.personas ?? []) seen.add(`${s.id}--as-${persona}`)
    const m = map[s.id] ?? {}
    const builtStates = m.coverage === 'built' ? new Set(s.states ?? []) : new Set(Array.isArray(m.coverage) ? m.coverage : [])
    for (const state of builtStates) if (!(s.states ?? []).includes(state)) problems.push(`${s.id} marks ${state} built, which its manifest does not list`)
    const states = (s.states ?? []).map((state) => {
      seen.add(`${s.id}--${state}`)
      const scenario = m.scenarios?.[state] ?? null
      const named = m.captures?.[state] ?? `${s.id}--${state}`
      const capture = counts(named) ? named : null
      const built = builtStates.has(state)
      if (built) {
        const gaps = [
          ...(!scenario && !PERSONA_STATES.has(state) ? ['no MSW scenario'] : []),
          ...(!capture ? [`no capture (${named} is neither a map.json entry nor a captured image)`] : []),
        ]
        const gap = capture && captureGap(s.id, state, capture, scenario)
        if (gap) gaps.push(gap)
        if (gaps.length) problems.push(`${s.id} [${state}]: ${gaps.join(', ')}`)
      }
      return {
        state,
        built,
        expectedScenario: `${s.id}:${state}`,
        scenario,
        expectedCapture: `${s.id}--${state}`,
        capture,
      }
    })
    const builtN = states.filter((x) => x.built).length
    rows.push({
      id: s.id,
      area,
      title: s.title,
      task: m.task ?? 'unassigned',
      route: m.route ?? null,
      mapStatus: m.status ?? 'unmapped',
      status: builtN && builtN === states.length ? 'built' : builtN ? 'partly built' : 'not built',
      states,
    })
  }
}
for (const [id, m] of Object.entries(map)) {
  // A golden capture (map-check holds its fields to its frame's) counts as its frame, not a new screen.
  if (seen.has(id) || seen.has(/^(.+)@golden-[a-z0-9-]+$/.exec(id)?.[1])) continue
  const path = m.route?.split('?')[0]
  if (!path?.startsWith('/dev/')) {
    problems.push(`map.json lists ${id}, which no manifest has`)
    continue
  }
  if (!DEV_PATHS.has(path)) problems.push(`map.json lists ${id} at ${path}, which is not a dev route in apps/shell/src/router.tsx`)
  else if (!new RegExp(`^(kit|dev|fs\\d+)-${path.slice('/dev/'.length)}(-|$)`).test(id)) {
    problems.push(`map.json lists ${id} at ${path}; a dev fixture is keyed <kit|dev|fs<N>>-${path.slice('/dev/'.length)}-...`)
  }
}

const total = rows.length
const builtN = rows.filter((r) => r.status === 'built').length
const partlyN = rows.filter((r) => r.status === 'partly built').length
const stateN = rows.reduce((n, r) => n + r.states.length, 0)
const builtStateN = rows.reduce((n, r) => n + r.states.filter((x) => x.built).length, 0)
const json = {
  generatedFrom: AREAS.map((a) => `manifest.${a}.json`),
  screens: total,
  built: builtN,
  partlyBuilt: partlyN,
  states: stateN,
  builtStates: builtStateN,
  rows,
}

const md = [
  '# Design coverage',
  '',
  'Generated by `pnpm design:coverage`; do not edit. Source: scripts/design-parity/manifests/ and map.json.',
  '',
  `${builtN} of ${total} screens built, ${partlyN} partly; ${builtStateN} of ${stateN} states built.`,
  '',
  '| Screen | Task | Route | Status | States (scenario / capture) |',
  '| --- | --- | --- | --- | --- |',
  ...rows.map((r) => {
    const st = r.states.map((x) => `${x.built ? `**${x.state}**` : x.state}${x.scenario ? '+S' : ''}${x.capture ? '+C' : ''}`).join(', ')
    return `| ${r.id} | ${r.task} | ${r.route ?? ''} | ${r.status} | ${st} |`
  }),
  '',
  'Per state: **bold** is built, `+S` has an MSW scenario, `+C` has a capture. Expected names are `<screen id>:<state>` and `<screen id>--<state>` (full list in coverage.json).',
  '',
].join('\n')

const jsonText = JSON.stringify(json, null, 2) + '\n'
const files = [
  [join(DIR, 'coverage.json'), jsonText],
  [join(DIR, 'coverage.md'), md],
]
if (capturesDir) {
  // Images differ by machine: this run only gates.
} else if (check) {
  for (const [f, text] of files) {
    if (!existsSync(f) || readFileSync(f, 'utf8') !== text) problems.push(`${f.split('/').pop()} is stale; run pnpm design:coverage and commit`)
  }
} else {
  for (const [f, text] of files) writeFileSync(f, text)
}

console.log(`coverage: ${builtN}/${total} screens built, ${partlyN} partly; ${builtStateN}/${stateN} states built${capturesDir ? `, held to the images in ${capturesDir}` : ''}`)
if (problems.length) {
  console.error('coverage: FAIL\n  ' + problems.join('\n  '))
  process.exit(1)
}
