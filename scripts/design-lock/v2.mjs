#!/usr/bin/env node
/**
 * Pins the gate to one approved design 2 commit (G-1, G-6 start).
 *
 *   node scripts/design-lock/v2.mjs --design <checkout> --lock <LOCK.json>   write design.lock.json and map.json
 *   node scripts/design-lock/v2.mjs --design <checkout> --lock <LOCK.json> --check
 *                                                                          exit 1 when either file would change
 *
 * <checkout> is the private design repository at the commit LOCK.json names (the foundation's lock
 * record: name, repository, commit, approvedKeys). Moving to the next design version is one run with
 * the new checkout and record, then a review of the diff.
 *
 * design.lock.json gets the commit and, per lane of places.json, the sha256 of every file the gate
 * reads: each approved view's screen, its area's manifest, and (module "foundation") places, nav,
 * links, the kit, the tokens, the sample school and the two scripts that build the served site.
 * A view is approved unless it or its place is parked or held; a proposal view only when the lock
 * record's approvedKeys names it (<place>/<view>). A view the record lists under
 * notApprovedInThisVersion.keys (redrawn after its approval, waiting on a new yes) is left out too.
 *
 * map.json gets one capture per approved view and state, plus one per other persona, each with the
 * place's route and status "not built yet". A builder who builds a screen changes its captures to
 * "mapped" and fills in how the app reaches each state; until then the gate skips them, except that
 * a change reaching such a screen's own page fails (scripts/design-gate/gate.mjs). Captures the
 * builders already filled in are kept when their screen's locked hash is unchanged; a redrawn screen
 * goes back to "not built yet".
 * Only ids, paths, routes and hashes are written: none of the design itself.
 */
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { LOCKED_FIELDS, goldenKey } from './map-check.mjs'
import { lockedRoutes } from './routes.mjs'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const LOCK_FILE = join(ROOT, 'design.lock.json')
const MAP_FILE = join(ROOT, 'scripts/design-parity/map.json')

const { statePersona } = JSON.parse(readFileSync(new URL('./state-persona.json', import.meta.url), 'utf8'))

/** Design persona -> the e2e role whose mocked session is seeded. Every persona places.json names must be here. */
export const ROLES = {
  admin: 'TenantAdmin',
  principal: 'Principal',
  'vice-principal': 'VicePrincipal',
  vp: 'VicePrincipal',
  teacher: 'Teacher',
  accountant: 'Accountant',
  staff: 'Staff',
  counselor: 'Counselor',
  nurse: 'Nurse',
  student: 'Student',
  parent: 'Parent',
  caretaker: 'Staff',
  warden: 'Staff',
  driver: 'Staff',
  helper: 'Staff',
  librarian: 'Staff',
  visitor: 'SignedOut',
}

const OUT_OF_LOCK = new Set(['parked', 'held'])
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')
const json = (v) => `${JSON.stringify(v, null, 2)}\n`
/** One capture per line, so a builder's diff shows the captures it maps. */
const mapJson = ({ screens, ...head }) =>
  `${JSON.stringify(head, null, 2).replace(/\n}$/, ',\n  "screens": {\n')}${Object.entries(screens)
    .map(([k, e]) => `    ${JSON.stringify(k)}: ${JSON.stringify(e)}`)
    .join(',\n')}\n  }\n}\n`

function walk(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

export async function build(designDir, record, previousMap = { screens: {} }, previousLock = { modules: {} }) {
  const design = resolve(designDir)
  const { AREAS } = await import(pathToFileURL(join(design, 'scripts/lib.mjs')).href)
  const places = JSON.parse(readFileSync(join(design, 'places/places.json'), 'utf8'))
  const decisions = JSON.parse(readFileSync(join(design, 'places/decisions.json'), 'utf8'))
  const areaDir = Object.fromEntries(AREAS.map((a) => [a.id, a.dir]))
  const hash = (rel) => {
    const p = join(design, rel)
    if (!existsSync(p)) throw new Error(`v2: ${rel} is not in the design checkout`)
    return sha256(readFileSync(p))
  }

  const foundation = [
    'places/places.json',
    'places/nav.json',
    'places/links.json',
    'places/decisions.json',
    'tokens/tokens.json',
    'tokens/out/tokens.css',
    'sample-school/school.json',
    'scripts/build-site.mjs',
    'scripts/lib.mjs',
    ...walk(join(design, 'kit')).map((p) => relative(design, p)).filter((p) => /\.(css|js|json|svg)$/.test(p)),
  ]
  const modules = { foundation: { tag: record.name, files: Object.fromEntries(foundation.map((f) => [f, hash(f)])) } }

  const unknown = new Set()
  const screens = {}
  const views = []
  const approvedKeys = new Set(record.approvedKeys ?? [])
  // Views this version changed after Shoaib approved the earlier drawing: out of the lock until they say yes.
  const notApproved = new Set(record.notApprovedInThisVersion?.keys ?? record.notApproved ?? [])
  const leftOut = []
  const held = []
  const approvedProposals = []
  for (const place of [...places.places, ...places.kits]) {
    if (OUT_OF_LOCK.has(place.status)) continue
    for (const v of place.views) {
      if (OUT_OF_LOCK.has(v.status) || !v.path) continue
      if (notApproved.has(`${place.id}/${v.id}`)) {
        held.push(`${place.id}/${v.id}`)
        continue
      }
      // A proposal is approved only when the lock record names it (approvedKeys); any other stays out.
      if ((v.status === 'proposal' || place.status === 'proposal') && !approvedKeys.has(`${place.id}/${v.id}`)) {
        leftOut.push(`${place.id}/${v.id}`)
        continue
      }
      if (v.status === 'proposal' || place.status === 'proposal') approvedProposals.push(`${place.id}/${v.id}`)
      views.push({ place, v })
    }
  }
  const drawn = (key) => views.some(({ v }) => v.screen && (key === v.screen || (v.states ?? []).some((st) => key === `${v.screen}--${st}`)))
  for (const { place, v } of views) {
    if (!v.screen) {
      const of = v.fromState && `${v.fromState.screen}--${v.fromState.state}`
      if (!of || !drawn(of)) throw new Error(`v2: ${place.id}/${v.id} has no screen id${of ? ` and its state ${of} is not drawn` : ' and names no fromState'}; places.json must key every view to a drawn screen`)
      continue
    }
    const [, area, flow, file] = v.path.split('/')
    if (!areaDir[area]) throw new Error(`v2: ${place.id}/${v.id} is in area ${area}, which scripts/lib.mjs does not list`)
    const src = `${areaDir[area]}/${flow}/${file}`
    const lane = place.lane ?? 'foundation'
    modules[lane] ??= { tag: record.name, files: {} }
    modules[lane].files[src] = hash(src)
    modules[lane].files[`${areaDir[area]}/manifest.json`] = hash(`${areaDir[area]}/manifest.json`)

    const as = (p) => v.personaParam?.[p] ?? p
    const drawnFor = { ...statePersona[v.screen], ...v.statePersona }
    for (const p of [...v.personas, ...Object.values(drawnFor)]) if (!ROLES[as(p)]) unknown.add(as(p))
    const first = as(v.personas[0])
    const base = {
      status: 'not built yet',
      design: v.path,
      place: `${place.id}/${v.id}`,
      kind: v.kind,
      ...((v.route ?? place.route) ? { route: v.route ?? place.route } : {}),
      persona: first,
      devices: v.devices,
      themes: ['light', 'dark'],
      lang: 'en',
      school: 'review',
    }
    const states = v.states?.length ? v.states : ['default']
    for (const state of states) screens[state === 'default' ? v.screen : `${v.screen}--${state}`] = { ...base, ...(drawnFor[state] ? { persona: as(drawnFor[state]) } : {}), state }
    for (const p of v.personas.slice(1)) screens[`${v.screen}--as-${as(p)}`] = { ...base, persona: as(p), state: 'default' }
  }
  if (unknown.size) throw new Error(`v2: no e2e role for persona(s) ${[...unknown].join(', ')}; add them to ROLES`)

  const hashOf = (lockObj, design) => {
    for (const m of Object.values(lockObj.modules ?? {})) for (const [f, h] of Object.entries(m.files ?? {})) if (f.endsWith(design.replace(/^screens\/[^/]+\//, '/'))) return h
    return undefined
  }
  const current = { modules }
  const golden = {}
  for (const [key, entry] of Object.entries(previousMap.screens ?? {})) {
    const g = goldenKey(key)
    const now = screens[g ? g.base : key]
    // A wait for a role (reach.mjs waitProblem) is kept on the unbuilt capture it marks.
    if (entry.waitsForRole && now && entry.design === now.design && entry.place === now.place) now.waitsForRole = entry.waitsForRole
    if (!now || entry.status === 'not built yet' || entry.design !== now.design || entry.place !== now.place) continue
    const before = hashOf(previousLock, entry.design)
    if (!before || before !== hashOf(current, now.design)) continue
    // A golden capture keeps its page's route; every other locked field follows its frame.
    if (g) golden[key] = { ...entry, ...Object.fromEntries(LOCKED_FIELDS.filter((f) => f !== 'route').map((f) => [f, now[f]])) }
    else screens[key] = entry
  }
  Object.assign(screens, golden)

  const lock = {
    $comment:
      'The approved design the checks compare against (G-1), written by scripts/design-lock/v2.mjs from the foundation\'s lock record. design: the private design repository and the commit CI checks out; approvedProposals: the proposal views the record approves (any other proposal is left out); notApproved: views this version changed that are not approved yet, left out like an unapproved proposal. modules: per lane, the sha256 of each file the gate reads. routes: the sha256 of each route the design approves or the team decided (places.json, decisions.json), for the route check where the design is not checked out. Only these hashes live in this public repository; the files never do.',
    version: 2,
    design: { repo: record.repository, commit: record.commit, name: record.name, approvedProposals: approvedProposals.sort(), ...(held.length ? { notApproved: held.sort() } : {}) },
    routes: lockedRoutes(places, decisions),
    modules: Object.fromEntries(Object.entries(modules).map(([k, m]) => [k, { tag: m.tag, files: Object.fromEntries(Object.entries(m.files).sort()) }])),
  }
  const map = {
    $comment:
      'Each approved design 2 view and state (design.lock.json, places.json) -> the React route that should match it, written by scripts/design-lock/v2.mjs. status: mapped (built; compare it), partial (built, a state only partly reachable; see note), not built yet (skipped, but a change that reaches its page fails). place is <place>/<view> in places.json. persona is the design persona; personas maps it to the e2e role whose mocked session is seeded. A builder sets status and adds open/steps/scenario for the states the app reaches. Read by scripts/design-parity/run.mjs and scripts/design-gate/gate.mjs.',
    devices: { phone: [390, 844], ipad: [1180, 820], desktop: [1440, 900] },
    personas: ROLES,
    screens: Object.fromEntries(Object.entries(screens).sort(([a], [b]) => a.localeCompare(b))),
  }
  const missing = [...notApproved].filter((k) => !held.includes(k))
  if (missing.length) throw new Error(`v2: the lock record holds back ${missing.join(', ')}, which places.json does not list as a view`)
  return { lock, map, views: views.length, leftOut, held }
}

async function main() {
  const argv = process.argv.slice(2)
  const opt = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined)
  const design = opt('--design') ?? process.env.DESIGN_SOURCE_DIR
  const recordFile = opt('--lock')
  if (!design || !recordFile) {
    console.error('usage: node scripts/design-lock/v2.mjs --design <checkout at the locked commit> --lock <LOCK.json> [--check]')
    return 2
  }
  const record = JSON.parse(readFileSync(recordFile, 'utf8'))
  const previous = existsSync(MAP_FILE) ? JSON.parse(readFileSync(MAP_FILE, 'utf8')) : { screens: {} }
  const previousLock = existsSync(LOCK_FILE) ? JSON.parse(readFileSync(LOCK_FILE, 'utf8')) : { modules: {} }
  const { lock, map, views, leftOut, held } = await build(design, record, previous, previousLock)
  if (held.length) console.log(`v2: ${held.length} view(s) changed in ${record.name} and not approved yet, left out: ${held.join(', ')}`)
  if (leftOut.length) console.log(`v2: ${leftOut.length} proposal view(s) not approved in ${record.name}, left out: ${leftOut.join(', ')}`)
  const files = [
    [LOCK_FILE, json(lock)],
    [MAP_FILE, mapJson(map)],
  ]
  if (argv.includes('--check')) {
    const stale = files.filter(([f, body]) => !existsSync(f) || readFileSync(f, 'utf8') !== body).map(([f]) => relative(ROOT, f))
    if (stale.length) {
      console.error(`v2: ${stale.join(' and ')} differ from what ${record.name} at ${record.commit.slice(0, 9)} gives`)
      return 1
    }
    console.log(`v2: design.lock.json and map.json match ${record.name}`)
    return 0
  }
  for (const [f, body] of files) writeFileSync(f, body)
  const count = Object.values(lock.modules).reduce((n, m) => n + Object.keys(m.files).length, 0)
  console.log(`v2: pinned ${record.name} (${record.commit.slice(0, 9)}): ${Object.keys(lock.modules).length} modules, ${count} files; ${views} views, ${Object.keys(map.screens).length} captures`)
  return 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(await main())

/**
 * The captures the locked design gives, for map-check.mjs: the same build from a locked checkout
 * (DESIGN_LOCKED_DIR), with the proposals design.lock.json records as approved.
 */
export async function expected(designDir, lockFile = LOCK_FILE) {
  const lock = JSON.parse(readFileSync(lockFile, 'utf8'))
  const record = { repository: lock.design.repo, commit: lock.design.commit, name: lock.design.name, approvedKeys: lock.design.approvedProposals ?? [], notApproved: lock.design.notApproved ?? [] }
  return (await build(designDir, record)).map
}
