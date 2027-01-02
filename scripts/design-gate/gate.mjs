#!/usr/bin/env node
/**
 * The design gate: run it before opening any PR that changes a screen.
 *
 *   pnpm gate:design <screen id> [<screen id> …] [--base origin/uat] [--out /tmp/design-gate]
 *   pnpm gate:design --changed                    every screen this branch reaches through its imports
 *                                                 (scripts/design-gate/reach.mjs); static only when none
 *   pnpm gate:design --static                     token lint + anti-slop only (no screen changed)
 *   --sample       one capture per screen (its default state when mapped), phone and desktop, light
 *                  only; --sample-over <n>
 *                  samples only when more than n screens are reached (a kit change in CI)
 *   --public-log   name the failing checks without the approved design's words or values, in the
 *                  log and in <out>/gate.md (CI logs on a public repository are public)
 *   --part source  checks 1 and 2 only (no design needed); --part design checks 0, 3 and 4 only
 *   --part release for a release into main: checks 0 and 2c only (no design or build needed). Every
 *                  page switched on is mapped and every new route has a settled place; no uat exception counts
 *   --app <dir>    this tooling judges the tree in <dir> read as data (its diff, routers, imports,
 *                  sources and design.lock.json, linted with this tooling's ESLint config), against
 *                  the app served at PLAYWRIGHT_BASE_URL, with this tooling's map.json, manifests and
 *                  calibration. CI runs it from uat, so no code from a PR runs beside the design.
 *
 * Five checks, all must pass:
 *   0. approved design the design lock holds (scripts/design-lock/lock.mjs check), map.json holds
 *                      every locked capture unchanged (scripts/design-lock/map-check.mjs) and every
 *                      new or changed route is an approved place (scripts/design-lock/routes.mjs, G-3);
 *                      the app's KIND_RIGHTS match the locked dock contract (contracts.mjs, read as data);
 *                      with no design checkout (the fast PR gate) only the lock's shape is checked
 *   1. token lint      ESLint edforge-design-system/* on every touched .ts/.tsx (any message fails);
 *                      an eslint-disable the branch adds for one of those rules (or for every rule)
 *                      fails like a new guardrail-allow, unless the verdict names it in --allow
 *   2. anti-slop       the guardrail rules (scripts/guardrails/scan.mjs) on every file this branch
 *                      touches, the whole file (G-8: legacy allowances stay only on untouched
 *                      files), locale keys it adds or changes, and CSS it touches: zero allowance
 *                      (uppercase labels, stat tiles, equal tiles, row icon tiles, boxed cards, a
 *                      second filled button, gradients, colour literals, icon-in-tile heads, welcome
 *                      banners, voice). A `guardrail-allow` comment the branch adds fails unless the
 *                      verifier's verdict names it: --allow <rule-id>@<file>[,…] (or DESIGN_GATE_ALLOWS)
 *   3. parity          every manifest state and persona of each screen is mapped in
 *                      scripts/design-parity/map.json; each capture runs against the approved HTML
 *                      on the review school (Scoggins) for every device and theme it lists, and
 *                      fails when its structure (scripts/design-parity/structure.mjs) scores under
 *                      calibration.json `structure.pass` or fails a hard check (fonts, ground, any
 *                      counted landmark, the fixed words), when its pixel score is under `floor` (a
 *                      broken page), or when it never settles
 *   4. sweep           the design sweep on the same captures, in English: any finding fails
 *                      (languages are not a design dimension; the PABSON sweep, G-11, is its own run)
 *
 * "Touched" = changed since the merge-base with --base, committed or not, plus untracked files.
 * Writes <out>/gate.md (the verdict) and leaves the parity images in <out>/parity for the
 * capture pairs a PR must carry (frontend-build/captures/<PR>/).
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { scanLocale, scanSource } from '../guardrails/scan.mjs'
import { LIST as REVIEWED, SWITCHED_ON, intoUat, readReviewed, readSwitchedOn, readUndrawn, reviewedPages, switchedOn, undrawn, UNDRAWN } from './reviewed.mjs'
import { allowedKeys as drawsAllowed, readList as readDrawsList, tripProblems as drawsTrips } from './design-draws.mjs'
import { countCssDisplayInRows, countCssMicroLabels } from '../guardrails/matchers.mjs'
import { goldenKey } from '../design-lock/map-check.mjs'
import { capturesWithAs, offUnits, onUnits, roleProblems, waitingCaptures, waitProblem } from './reach.mjs'
import { sharedAndPage } from './shared-parts.mjs'
import { FIGURE_GAPS } from '../design-parity/structure.mjs'
import { BUILD_ENV, mappedBefore, mayWaive, notCaptured, sameCapture, sameResult, splitLines, stripIds } from './inherited.mjs'

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const argv = process.argv.slice(2)
const opt = (name, fallback) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : fallback)
const PART = opt('--part', 'all')
const APP = resolve(opt('--app', ROOT))
if (!['all', 'source', 'design', 'release'].includes(PART)) {
  console.error('gate: --part is all, source, design or release')
  process.exit(2)
}
const RUN_SOURCE = PART === 'all' || PART === 'source'
const RUN_DESIGN = PART !== 'source'
process.env.DESIGN_GATE_APP = APP
const BASE = opt('--base', 'origin/uat')
const OUT = resolve(opt('--out', '/tmp/design-gate'))
const CHANGED = argv.includes('--changed')
const excused = []
/** CI on a public repository: name checks, never the approved design's words or values. */
const PUBLIC = argv.includes('--public-log')
const named = argv.filter((a, i) => !a.startsWith('--') && !['--base', '--base-app', '--out', '--allow', '--sample-over', '--part', '--app'].includes(argv[i - 1]))
const ids = named.filter((a) => !goldenKey(a))
/** Golden captures (`<locked id>@golden-<name>`): a kit's golden page scored against its frame, one capture each. */
const GOLDEN = named.filter((a) => goldenKey(a))
/** Screens not built to their design 2 frame yet whose own page files this branch changes. */
const UNBUILT = []
/** Those of them the branch adds a component to: screen id -> that file. A page built and left unmapped. */
const BUILT = new Map()
if (CHANGED && RUN_DESIGN) {
  const res = spawnSync('node', [join(ROOT, 'scripts/design-gate/reach.mjs'), '--base', BASE], { cwd: ROOT, encoding: 'utf8' })
  if (res.status !== 0) {
    console.error(`gate: reach.mjs failed\n${res.stderr}`)
    process.exit(2)
  }
  const out = res.stdout.split('\n').filter(Boolean)
  for (const c of out.filter((c) => !c.startsWith('!') && goldenKey(c))) if (!GOLDEN.includes(c)) GOLDEN.push(c)
  for (const id of new Set(out.filter((c) => !c.startsWith('!') && !goldenKey(c)).map((c) => c.split('--')[0]))) if (!ids.includes(id)) ids.push(id)
  for (const [capture, file] of out.filter((c) => c.startsWith('!')).map((c) => c.slice(1).split('\t'))) {
    const id = capture.replace('+', '').split('--')[0]
    if (!UNBUILT.includes(id)) UNBUILT.push(id)
    if (capture.startsWith('+')) BUILT.set(id, file)
  }
  console.log(`gate: ${res.stderr.trim()}; ${ids.length} screen(s) to check${GOLDEN.length ? `, ${GOLDEN.length} golden capture(s)` : ''}`)
}
const STATIC = argv.includes('--static') || PART === 'release' || !RUN_DESIGN || (CHANGED && !ids.length && !GOLDEN.length)
/** Each screen's default capture on phone and desktop in light only: a kit change that reaches many screens. */
const SAMPLE = argv.includes('--sample') || ids.length > Number(opt('--sample-over', Infinity))
if (SAMPLE && !STATIC) console.log(`gate: sampling one capture per screen (phone and desktop, light)`)

if (!STATIC && !ids.length && !GOLDEN.length) {
  console.error('usage: pnpm gate:design <screen id> [...] | --changed [--base origin/uat]   (or --static when no screen changed)')
  process.exit(2)
}
if ([ROOT, APP].some((r) => OUT === r || OUT.startsWith(r + '/'))) {
  console.error(`gate: ${OUT} is inside the repo; pick a directory outside it`)
  process.exit(2)
}
mkdirSync(OUT, { recursive: true })

/** A backend ask in #2200 ("#2200 Q14") or another issue by its number ("#2215"). */
const GAP_REASON = /#2200 Q\d+|#(?!2200\b)\d{3,}\b/
/** A mask may cover at most this share of the viewport: it hides one element group, never a section. */
const GAP_MAX_SHARE = 0.15
/** At most this many gaps per state, so a screen can't be painted out row by row. */
const GAP_MAX_COUNT = 3
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g')
const git = (...args) => execFileSync('git', args, { cwd: APP, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
const failures = []
const report = []
const section = (title, lines) => {
  report.push(`## ${title}`, '', ...(lines.length ? lines : ['pass']), '')
  console.log(`\n── ${title}\n${lines.length ? lines.join('\n') : 'pass'}`)
}

// ── Touched files and lines ─────────────────────────────────────────────────
let mergeBase
try {
  mergeBase = git('merge-base', 'HEAD', BASE).trim()
} catch {
  console.error(`gate: no merge-base with ${BASE}; run \`git fetch origin uat\` or pass --base`)
  process.exit(2)
}
const changed = git('diff', '--name-only', '--diff-filter=ACMR', mergeBase).split('\n').filter(Boolean)
const untracked = git('ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean)
const touched = [...new Set([...changed, ...untracked])].filter((f) => existsSync(join(APP, f)))
const isTest = (f) => /\.(test|spec|stories)\.[cm]?[jt]sx?$/.test(f) || /\/(__tests__|__mocks__)\//.test(f)
const inSrc = (f) => /^(apps|packages)\/[^/]+\/src\//.test(f) && !isTest(f)
const sources = touched.filter((f) => inSrc(f) && /\.tsx?$/.test(f) && !f.endsWith('.d.ts'))
const styles = touched.filter((f) => inSrc(f) && f.endsWith('.css'))
const locales = touched.filter((f) => /^packages\/i18n\/src\/locales\/[^/]+\/[^/]+\.json$/.test(f))

// ── The app without the change, to tell what was already failing ────────────
/** Never for a run whose HEAD the base already holds (uat into main): there is no change to set apart. */
const COMPARE = RUN_DESIGN && (argv.includes('--base-app') || (PUBLIC && APP !== ROOT)) && spawnSync('git', ['merge-base', '--is-ancestor', 'HEAD', BASE], { cwd: APP }).status !== 0
/** Already failing the same way without the change; listed in the report, not counted. */
const inherited = []
let baseUrl
/**
 * The app at the commit the change started from, in a folder of its own. uat as it is now also holds what merged
 * since then, and a page that work moved would count against this change. That commit is in uat already.
 */
function startingPoint() {
  const dir = `${OUT}-base-app`
  rmSync(dir, { recursive: true, force: true })
  execFileSync('git', ['worktree', 'prune'], { cwd: ROOT })
  execFileSync('git', ['worktree', 'add', '--detach', dir, mergeBase], { cwd: ROOT, stdio: 'ignore' })
  return dir
}
/** `--base-app <url>` locally; in CI the app the change started from is built and served beside the change. */
async function baseApp() {
  if (baseUrl !== undefined) return baseUrl
  baseUrl = opt('--base-app', null)
  if (baseUrl) return baseUrl
  console.log(`gate: building the app without the change (${mergeBase.slice(0, 9)}), to see what already fails there`)
  const env = { ...process.env, ...BUILD_ENV }
  const from = startingPoint()
  const built = spawnSync('bash', ['-c', 'pnpm install --frozen-lockfile && pnpm build:packages && bash scripts/build-deploy.sh'], { cwd: from, env, stdio: 'ignore' }).status === 0
  if (built) {
    const server = spawn('node', [join(ROOT, 'scripts/e2e/serve-output.mjs'), join(from, 'output'), '3001'], { cwd: ROOT, stdio: 'ignore' })
    process.on('exit', () => server.kill())
    server.unref()
    for (let i = 0; i < 60 && !baseUrl; i++) {
      if (await fetch('http://localhost:3001/').then((r) => r.ok, () => false)) baseUrl = 'http://localhost:3001'
      else await new Promise((done) => setTimeout(done, 1000))
    }
  }
  if (!baseUrl) console.log('gate: the app without the change did not build or start, so every failure counts')
  return baseUrl
}

/** Line numbers this branch added or changed in a file (all of them when the file is new). */
function changedLines(file) {
  if (untracked.includes(file)) return null
  const diff = git('diff', '-U0', mergeBase, '--', file)
  const lines = new Set()
  for (const m of diff.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
    const start = Number(m[1])
    const n = m[2] === undefined ? 1 : Number(m[2])
    for (let i = 0; i < n; i++) lines.add(start + i)
  }
  return lines
}

console.log(`gate: ${touched.length} touched files since ${BASE} (${mergeBase.slice(0, 9)}); ${sources.length} source, ${styles.length} CSS, ${locales.length} locale`)

// ── 0. The approved design: the lock holds, and no route is built without a place ──
if (RUN_DESIGN) {
  const lines = []
  for (const [script, args] of [['scripts/design-lock/lock.mjs', ['check']], ['scripts/design-lock/map-check.mjs', []], ['scripts/design-gate/contracts.mjs', ['--app', APP]], ['scripts/design-gate/design-draws.mjs', ['--app', APP]], ['scripts/design-lock/routes.mjs', ['--base', BASE]]]) {
    const res = spawnSync('node', [join(ROOT, script), ...args], { cwd: ROOT, encoding: 'utf8' })
    const said = `${res.stdout}${res.stderr}`.trim()
    if (res.status !== 0) lines.push(...said.split('\n'))
    else console.log(said)
  }
  if (lines.length) failures.push(`approved design: ${lines.filter((l) => /^\s/.test(l)).length || 1}`)
  section('0. Approved design (design.lock.json) and no route without an approved place', lines)
}

// ── 1. Token lint ───────────────────────────────────────────────────────────
if (RUN_SOURCE) {
  const lines = []
  if (sources.length) {
    // This tooling's ESLint and config over the tree under test, which is read, never run.
    const res = spawnSync(join(ROOT, 'node_modules/.bin/eslint'), ['-c', join(ROOT, 'eslint.config.js'), '--format', 'json', '--no-warn-ignored', ...sources], { cwd: APP, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    let results
    try {
      results = JSON.parse(res.stdout)
    } catch {
      console.error(`gate: eslint did not run\n${res.stderr}`)
      process.exit(2)
    }
    for (const r of results) {
      for (const m of r.messages) {
        if (m.ruleId?.startsWith('edforge-design-system/')) lines.push(`${r.filePath.slice(APP.length + 1)}:${m.line}  ${m.ruleId}  ${m.message}`)
      }
    }
    const approved = new Set((opt('--allow', process.env.DESIGN_GATE_ALLOWS ?? '') || '').split(',').map((a) => a.trim()).filter(Boolean))
    for (const file of sources) {
      const only = changedLines(file)
      readFileSync(join(APP, file), 'utf8').split('\n').forEach((text, i) => {
        const m = text.match(/eslint-disable(?:-next-line|-line)?(?:\s+([^*\n]*?))?\s*(?:\*\/|$)/)
        if (!m || (only && !only.has(i + 1))) return
        const rules = (m[1] ?? '').replace(/(^|\s)--(\s.*)?$/, '').split(/[\s,]+/).filter(Boolean)
        for (const id of rules.length ? rules.filter((r) => r.startsWith('edforge-design-system/')) : ['edforge-design-system/*']) {
          if (!approved.has(`${id}@${file}`)) lines.push(`${file}:${i + 1}  eslint-disable ${id}  a new exception; it passes only when the verifier's verdict names it (--allow ${id}@${file})`)
        }
      })
    }
  }
  if (lines.length) failures.push(`token lint: ${lines.length}`)
  section('1. Token lint (edforge-design-system/*)', lines)
}

// ── 2. Anti-slop on new and touched code ────────────────────────────────────
if (RUN_SOURCE) {
  const lines = []
  const approved = new Set((opt('--allow', process.env.DESIGN_GATE_ALLOWS ?? '') || '').split(',').map((a) => a.trim()).filter(Boolean))
  const draws = readDrawsList(APP)
  for (const key of drawsAllowed(draws)) approved.add(key)
  lines.push(
    ...drawsTrips(Array.isArray(draws) ? draws : [], (rule, file) => {
      const path = join(APP, file ?? '')
      const src = file && existsSync(path) ? readFileSync(path, 'utf8') : null
      const bare = src?.replace(/guardrail-allow(?=\s+[\w/,-]*)/g, (m, at) => (src.slice(at, src.indexOf('\n', at) >>> 0).includes(rule) ? 'guardrail-note' : m))
      return src ? scanSource(file, bare).filter((f) => f.id === rule).length : 0
    }),
  )
  for (const file of sources) {
    const src = readFileSync(join(APP, file), 'utf8')
    for (const f of scanSource(file, src)) lines.push(`${file}:${f.line}  ${f.id}  ${f.detail}`)
    const only = changedLines(file)
    src.split('\n').forEach((text, i) => {
      const m = text.match(/guardrail-allow\s+([\w/,-]+)/)
      if (!m || (only && !only.has(i + 1))) return
      for (const id of m[1].split(',')) {
        if (!approved.has(`${id}@${file}`)) lines.push(`${file}:${i + 1}  guardrail-allow ${id}  a new exception; it passes only when the verifier's verdict names it (--allow ${id}@${file})`)
      }
    })
  }
  for (const file of locales) {
    const lang = file.split('/')[4]
    const now = JSON.parse(readFileSync(join(APP, file), 'utf8'))
    let before = {}
    try {
      before = JSON.parse(git('show', `${mergeBase}:${file}`))
    } catch {
      before = {}
    }
    const old = new Set(scanLocale(lang, before).map((f) => `${f.id}|${f.key}|${f.detail}`))
    for (const f of scanLocale(lang, now)) if (!old.has(`${f.id}|${f.key}|${f.detail}`)) lines.push(`${file} ${f.key}  ${f.id}  ${f.detail}`)
  }
  for (const file of styles) {
    const now = readFileSync(join(APP, file), 'utf8')
    if (countCssMicroLabels(now)) lines.push(`${file}  style/uppercase-microlabel  ${countCssMicroLabels(now)} text-transform: uppercase + letter-spacing`)
    if (countCssDisplayInRows(now)) lines.push(`${file}  type/display-in-rows  ${countCssDisplayInRows(now)} display face on a row, cell, field or button`)
  }
  if (lines.length) {
    failures.push(`anti-slop: ${lines.length}`)
    lines.push('', 'Fix each one. A reviewed exception takes `// guardrail-allow <rule-id>: <reason>` on or above the line, and the verifier reads every one.')
  }
  section('2. Anti-slop (zero allowance on every touched file)', lines)
}

// ── 2b. A page edited before it is built to its frame ───────────────────────
{
  const allowed = new Set((opt('--allow', process.env.DESIGN_GATE_ALLOWS ?? '') || '').split(',').map((a) => a.trim()).filter(Boolean))
  // The exact blob at a revision; a revision the clone does not hold reads as nothing.
  const blobAt = (rev, file) => spawnSync('git', ['rev-parse', '--verify', '-q', file ? `${rev}:${file}` : `${rev}^{commit}`], { cwd: APP, encoding: 'utf8' }).stdout.trim()
  const event = process.env.GITHUB_EVENT_PATH
  const appFiles = (...range) => git('diff', '--name-only', '--no-renames', ...range, '--', 'apps', 'packages').split('\n').filter((f) => f && !isTest(f))
  const reviewed = reviewedPages(readReviewed(join(ROOT, REVIEWED)), {
    files: appFiles(mergeBase),
    filesAt: (rev) => appFiles(`${BASE}...${rev}`),
    blobAt,
    pr: event && existsSync(event) ? JSON.parse(readFileSync(event, 'utf8')).pull_request?.number : undefined,
  })
  const held = UNBUILT.filter((id) => !allowed.has(`unbuilt@${id}`) && !reviewed.has(id))
  const unmapped = held.filter((id) => BUILT.has(id)).map(
    (id) => `${id}: built but not mapped. This branch adds ${BUILT.get(id)} to the page, and map.json still says "not built yet", so nothing scores it. Mark its states and personas "mapped" in this pull request (a reviewed exception: --allow unbuilt@${id})`,
  )
  if (unmapped.length) failures.push(`built pages not mapped: ${unmapped.length}`)
  const lines = held.filter((id) => !BUILT.has(id)).map(
    (id) => `${id}: this branch changes the page that draws it, and map.json still says "not built yet". Build it to its locked frame and map every state and persona here, or leave the page alone (a reviewed exception: --allow unbuilt@${id})`,
  )
  if (lines.length) failures.push(`unbuilt pages: ${lines.length}`)
  // An exception never arrives with the code it might excuse.
  if (PART !== 'release' && touched.includes(REVIEWED) && touched.some((f) => /^(apps|packages)\//.test(f))) {
    lines.push(`${REVIEWED}: change it in a pull request that touches no app or package file`)
    failures.push('reviewed exceptions changed beside app code')
  }
  for (const id of UNBUILT.filter((id) => reviewed.has(id))) {
    const e = reviewed.get(id)
    report.push(`reviewed exception: ${id} (PR ${e.pr} at ${e.head.slice(0, 9)}, ${e.verdict})`)
    console.log(`reviewed exception: ${id} (PR ${e.pr} at ${e.head.slice(0, 9)}, ${e.verdict})`)
  }
  section('2b. No page edited until it is built to its design 2 frame', lines)
  section('2f. Every built page is mapped', unmapped)
  section('2h. Shared parts change on their own (warning only)', sharedAndPage(appFiles(mergeBase), process.env.GITHUB_HEAD_REF || git('branch', '--show-current').trim()))
}

// Pages a checker switched on for uat before every capture of them is mapped (switched-on.json).
let waived = new Map()

// ── 2c. A place page is shown to exactly the roles it is built for ──────────
if (RUN_DESIGN) {
  const entries = readSwitchedOn(join(ROOT, SWITCHED_ON))
  waived = intoUat(process.env, BASE) ? switchedOn(entries, new Date().toISOString().slice(0, 10)) : new Map()
  const noted = []
  // A release may name drawn states nobody has built (undrawn.json). Nothing else reads that list.
  const named = PART === 'release' ? readUndrawn(join(ROOT, UNDRAWN)) : []
  const map = JSON.parse(readFileSync(join(APP, 'scripts/design-parity/map.json'), 'utf8'))
  const gaps = undrawn(named, new Map(capturesWithAs(map)), new Date().toISOString().slice(0, 10))
  const lines = [...roleProblems(map, undefined, undefined, new Set(waived.keys()), noted, gaps.ids), ...gaps.problems]
  if (PART !== 'release' && touched.includes(UNDRAWN) && touched.some((f) => /^(apps|packages)\//.test(f))) lines.push(`${UNDRAWN}: change it in a pull request that touches no app or package file`)
  if (named.length) section('2g. Released without these drawn states (named by hand, each ends on its date)', named.map((e) => `- ${e.id}: ${e.reason}. ${e.checker}, ${e.verdict}, until ${e.until}`))
  // An exception never arrives with the code it might excuse.
  if (PART !== 'release' && touched.includes(SWITCHED_ON) && touched.some((f) => /^(apps|packages)\//.test(f))) lines.push(`${SWITCHED_ON}: change it in a pull request that touches no app or package file`)
  // A unit switched off for a role the v2 page is shown to: open it as its capture says and prove the page doesn't draw it.
  const opensLines = []
  const off = lines.length ? [] : offUnits(JSON.parse(readFileSync(join(APP, 'scripts/design-parity/map.json'), 'utf8')))
  // The proof opens each capture in the built app beside the locked design. A run asked for --static (CI's fast
  // gates) has neither, so it leaves it to the design-gate job, which never passes the flag.
  const left = argv.includes('--static') || PART === 'release'
  if (off.length && !left) {
    const dir = join(OUT, 'off-units')
    const captures = JSON.parse(readFileSync(join(APP, 'scripts/design-parity/map.json'), 'utf8'))
    const on = JSON.stringify(Object.fromEntries(off.map((id) => [id, onUnits(captures, id)])))
    spawnSync('node', [join(ROOT, 'scripts/design-parity/run.mjs'), 'off-units', dir], { cwd: ROOT, stdio: PUBLIC ? ['ignore', 'ignore', 'inherit'] : 'inherit', env: { ...process.env, DESIGN_OFF_UNITS: off.join(','), DESIGN_ON_UNITS: on } })
    const file = join(dir, 'off-units.jsonl')
    const rows = new Map((existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []).map((r) => [`${r.id}|${r.device}`, r]))
    for (const id of off) {
      for (const d of captures.screens[id]?.devices ?? []) {
        const r = rows.get(`${id}|${d}`)
        if (!r) lines.push(`${id} ${d}: switched off, and its proof didn't run (see the run above)`)
        else if (r.problem) lines.push(`${id} ${d}: switched off for ${r.persona}, but ${r.problem}`)
        else if (r.opens) opensLines.push(`${id} ${d}: switched off for ${r.persona}; its button opens ${r.opens}`)
      }
    }
  }
  if (lines.length) failures.push(`place roles: ${lines.length}`)
  if (noted.length) section('2e. Switched on for uat by a reviewed exception (still differs from its frame; a release into main fails on these)', [...[...waived.values()].map((e) => `- ${e.page}: ${e.checker}, ${e.verdict}, until ${e.until}`), ...noted])
  const proof = left ? `${off.length} switched-off captures not opened by this static run: the design-gate job proves them` : `${off.length} switched-off captures proven not drawn`
  section(`2c. A v2 place page draws only units that are on and mapped${off.length ? ` (${proof})` : ''}`, lines)
  if (opensLines.length) section('2d. Panels switched off: the page each button opens instead (the verifier checks it does the same job)', opensLines)
}

/** Each approved screen of the locked places.json: its states, personas (as the screen names them) and devices. */
function lockedScreens() {
  const file = [process.env.DESIGN_LOCKED_DIR, process.env.DESIGN_SOURCE_DIR].filter(Boolean).map((d) => join(d, 'places/places.json')).find((f) => existsSync(f))
  if (!file) {
    console.error('gate: no locked places.json; run scripts/design-lock/lock.mjs fetch (DESIGN_LOCKED_DIR) or set DESIGN_SOURCE_DIR')
    process.exit(2)
  }
  const places = JSON.parse(readFileSync(file, 'utf8'))
  const out = {}
  for (const place of [...places.places, ...(places.kits ?? [])]) {
    if (['parked', 'held'].includes(place.status)) continue
    for (const v of place.views) {
      if (['parked', 'held'].includes(v.status) || !v.path) continue
      out[v.screen] = { states: v.states?.length ? v.states : ['default'], personas: v.personas.map((p) => v.personaParam?.[p] ?? p), devices: v.devices }
    }
  }
  return out
}

// ── 3 + 4. Parity and sweep ─────────────────────────────────────────────────
if (!STATIC) {
  const map = JSON.parse(readFileSync(join(ROOT, 'scripts/design-parity/map.json'), 'utf8'))
  const calibration = JSON.parse(readFileSync(join(ROOT, 'scripts/design-parity/calibration.json'), 'utf8'))
  const manifests = lockedScreens()
  const lines = []
  const maskLines = []
  const noteLines = []
  const pixelLines = []
  // The map as the change found it; unreadable, nothing is excused.
  let baseMap
  try {
    baseMap = JSON.parse(git('show', `${mergeBase}:scripts/design-parity/map.json`))
  } catch {
    baseMap = { screens: {} }
  }
  const waivedLines = []
  const captures = []
  for (const id of ids) {
    const screen = manifests[id]
    if (!screen) {
      lines.push(`${id}: no approved view of the locked places.json draws this screen`)
      continue
    }
    const keys = Object.keys(map.screens).filter((k) => (k === id || k.startsWith(`${id}--`)) && !goldenKey(k))
    const built = keys.filter((k) => map.screens[k].status !== 'not built yet')
    const first = [`${id}--default`, id].find((k) => built.includes(k)) ?? built.find((k) => (map.screens[k].state ?? 'default') === 'default') ?? built[0]
    const own = SAMPLE ? [first].filter(Boolean) : built
    if (!own.length) lines.push(`${id}: no capture of this screen is mapped (scripts/design-parity/map.json)`)
    captures.push(...own)
    if (SAMPLE) continue
    const entries = keys.map((k) => ({ key: k, ...map.screens[k] }))
    for (const state of screen.states ?? ['default']) {
      if (!entries.some((e) => (e.state ?? 'default') === state)) lines.push(`${id}: state ${state} is not mapped (add ${id}--${state} to map.json)`)
    }
    for (const persona of screen.personas ?? []) {
      if (!entries.some((e) => e.persona === persona)) lines.push(`${id}: persona ${persona} is not mapped (add ${id}--as-${persona} to map.json)`)
    }
    for (const e of entries) {
      // A capture that waits for a role is listed in its own section of every report; its devices are still checked below.
      const waits = (x) => x.waitsForRole !== undefined && !waitProblem(x, map.personas)
      if (!waits(e) && e.status !== 'not built yet' && e.persona && e.route?.startsWith('/dev/')) lines.push(`${e.key}: route ${e.route} is a dev fixture, not the screen`)
      const before = COMPARE ? baseMap.screens[e.key] : undefined
      const gap = splitLines(notCaptured(e, waits(e)), before ? notCaptured({ key: e.key, ...before }, waits(before)) : [])
      inherited.push(...gap.inherited)
      ;(mayWaive(e.key, waived.has(id), baseMap) ? waivedLines : lines).push(...gap.own)
      if (e.score === false && e.state !== 'loading') lines.push(`${e.key}: "score": false is only for a loading state; this capture draws ${e.state ?? 'default'} and must be scored`)
      if (e.held && (!['saving', 'sending'].includes(e.state) || !e.steps?.length)) lines.push(`${e.key}: "held": true is only for a saving or sending state reached by steps`)
      if (e.school !== 'review') lines.push(`${e.key}: set "school": "review" so the capture runs on the review school`)
      if ((e.gaps ?? []).length > GAP_MAX_COUNT) lines.push(`${e.key}: ${e.gaps.length} gap masks; at most ${GAP_MAX_COUNT} per state`)
      for (const g of e.gaps ?? []) {
        const what = `${e.key}: gap mask ${JSON.stringify(g.react ?? g.design ?? '')}`
        if (!g.design || !g.react) lines.push(`${what} needs a "design" and a "react" selector`)
        for (const side of ['design', 'react']) if (/,|>>/.test(g[side] ?? '')) lines.push(`${e.key}: gap mask ${JSON.stringify(g[side])} (${side}) lists or chains selectors (\`,\` or \`>>\`); one mask covers one element group`)
        if (g.devices && (!g.devices.length || g.devices.some((d) => !(e.devices ?? []).includes(d)))) lines.push(`${what} names devices this capture doesn't run on; name only those whose drawing has the part`)
        if (!GAP_REASON.test(g.reason ?? '')) lines.push(`${what} has no reason naming the backend ask ("#2200 Q14" or an issue number such as "#2215")`)
      }
      const devices = e.devices ?? []
      for (const d of ['phone', 'ipad', 'desktop']) if (!devices.includes(d) && (screen.devices ?? []).includes(d)) lines.push(`${e.key}: device ${d} is in the manifest but not mapped`)
    }
  }

  for (const k of GOLDEN) {
    const e = map.screens[k]
    // map-check holds its locked fields to its frame's; here it only has to be there to score.
    if (!e || e.status !== 'mapped') lines.push(`${k}: not a mapped golden capture in map.json`)
    else captures.push(k)
  }

  const THEMES = SAMPLE ? ['light'] : ['light', 'dark']
  const exactly = (keys) => `^(?:${keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`
  const rx = exactly(captures)
  const run = (mode, out, only = captures, url) =>
    only.length
      ? spawnSync('node', [join(ROOT, 'scripts/design-parity/run.mjs'), mode, out, '--screens', only === captures ? rx : exactly(only), '--themes', THEMES.join(','), ...(SAMPLE ? ['--devices', 'phone,desktop'] : []), ...(mode === 'sweep' ? ['--langs', 'en'] : [])], { cwd: ROOT, stdio: PUBLIC ? ['ignore', 'ignore', 'inherit'] : 'inherit', env: { ...process.env, ...(url ? { PLAYWRIGHT_BASE_URL: url } : {}) } }).status
      : 0
  const parityRows = (dir) => {
    const results = join(dir, 'results.jsonl')
    const rows = existsSync(results) ? readFileSync(results, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
    return new Map(rows.map((r) => [`${r.id}|${r.device}|${r.theme}`, r]))
  }
  /** Score and structure failures, which the app without the change may share. */
  const scored = []
  if (captures.length) {
    run('parity', join(OUT, 'parity'))
    const last = parityRows(join(OUT, 'parity'))
    // A capture is judged as its own persona and as each persona its `as` names (run as `<id>@<persona>`).
    for (const k of captures.flatMap((c) => [...(map.screens[c]?.status !== 'not built yet' ? [c] : []), ...Object.entries(map.screens[c]?.as ?? {}).filter(([, st]) => st !== 'not built yet').map(([p]) => `${c}@${p}`)])) {
      const e = map.screens[k.replace(/@(?!golden-).*$/, '')]
      for (const d of (e.devices ?? []).filter((x) => !SAMPLE || x === 'phone' || x === 'desktop')) {
        for (const t of THEMES) {
          const r = last.get(`${k}|${d}|${t}`)
          if (r?.known) excused.push(`- ${k} ${d} ${t}: ${r.known.join(', ')}`)
          const hidden = r?.masks ?? []
          for (const side of ['design', 'react']) {
            const total = hidden.filter((m) => m.side === side).reduce((a, m) => a + (m.share ?? 0), 0)
            if (total > GAP_MAX_SHARE) lines.push(`${k} ${d} ${t}: gap masks and removed gaps together cover ${Math.round(total * 100)}% of the ${side} viewport; at most ${GAP_MAX_SHARE * 100}% in total`)
          }
          for (const m of r?.masks ?? []) {
            maskLines.push(PUBLIC ? `${k} ${d} ${t} ${m.side}: ${m.count} matched, ${Math.round((m.share ?? 0) * 100)}% of the view` : `${k} ${d} ${t} ${m.side} \`${m.selector}\` (${m.count} matched, ${Math.round((m.share ?? 0) * 100)}% of the view): ${m.reason}`)
            if (m.count !== 1) lines.push(`${k} ${d} ${t}: gap mask \`${m.selector}\` matched ${m.count} elements on the ${m.side} side; it must match exactly one`)
            else if (m.share > GAP_MAX_SHARE) lines.push(`${k} ${d} ${t}: gap mask \`${m.selector}\` covers ${Math.round(m.share * 100)}% of the ${m.side} viewport; a mask hides one element group, at most ${GAP_MAX_SHARE * 100}%`)
          }
          if (!r) lines.push(`${k} ${d} ${t}: no capture (see the run above)`)
          else if (r.error) lines.push(`${k} ${d} ${t}: ${String(r.error).replace(ANSI, '').slice(0, 160)}`)
          else if (r.scored === false) {
            if (e.state !== 'loading') lines.push(`${k} ${d} ${t}: not scored, and only a loading state may skip the score`)
          } else {
            const st = r.structure
            const from = lines.length
            const why = (st?.failed ?? []).map((c) => `${c.critical ? 'hard: ' : ''}${c.name}${PUBLIC ? '' : ` (design ${c.design}, React ${c.react})`}`).join('; ')
            if (!st) lines.push(`${k} ${d} ${t}: no structure recorded`)
            else if (st.score < calibration.structure.pass || st.critical > 0) lines.push(`${k} ${d} ${t}: structure ${st.score} (${st.total - st.failed.length} of ${st.total} checks): ${why}${r.dock ? `; our dock: ${r.dock}` : ''}${r.designDock ? `; design dock: ${r.designDock}` : ''}`)
            else if (st.failed.length) noteLines.push(`${k} ${d} ${t}: structure ${st.score}, passes; still differs: ${why}`)
            if (r.score < calibration.floor) lines.push(`${k} ${d} ${t}: pixel score ${r.score.toFixed(2)} < ${calibration.floor}: a broken capture (blank, a skeleton or the wrong page)`)
            if (lines.length > from) scored.push({ capture: k.replace(/@(?!golden-).*$/, ''), row: `${k}|${d}|${t}`, head: r, lines: lines.slice(from) })
            pixelLines.push(`${k} ${d} ${t}: ${r.score.toFixed(2)} (pixels ${r.pixels}, regions ${r.regions}, worst ${r.worst})`)
          }
        }
      }
    }
  }
  const old = scored.filter((s) => mappedBefore(map, baseMap, s.row.split('|')[0]))
  const url = COMPARE && old.length ? await baseApp() : null
  if (url) {
    run('parity', join(OUT, 'base-parity'), [...new Set(old.map((s) => s.capture))], url)
    const before = parityRows(join(OUT, 'base-parity'))
    const same = old
      .filter((s) => sameResult(s.head, before.get(s.row)) && sameCapture(join(OUT, 'parity'), s.head, join(OUT, 'base-parity'), before.get(s.row)))
      .flatMap((s) => s.lines)
    inherited.push(...same)
    lines.splice(0, lines.length, ...splitLines(lines, same).own)
  }
  if (lines.length) failures.push(`parity: ${lines.length}`)
  if (waivedLines.length) section('3d. Not captured, on a page switched on for uat by a reviewed exception (a release into main fails on these)', [...new Set(waivedLines.map((l) => l.split(/[-@:]{2}|[@:]/)[0]))].map((p) => `- ${p}: ${waived.get(p)?.checker}, ${waived.get(p)?.verdict}, until ${waived.get(p)?.until}`).concat(waivedLines))
  section(`3. Parity against the approved HTML (structure pass mark ${calibration.structure.pass}, no hard check failing; pixel floor ${calibration.floor})`, lines)
  if (noteLines.length) section('3a. Structure differences under the pass mark (the verifier looks at each)', noteLines)
  if (pixelLines.length) section('3c. Pixel scores (registration, for the eye pass; gates only through the floor)', pixelLines)
  if (maskLines.length) section('3b. Gap masks (painted out on both sides; the verifier checks each reason)', maskLines)

  // Each finding twice: as printed (no detail in a public log) and in full, which is what "the same" compares.
  const sweep = (dir, only, url) => {
    run('sweep', dir, only, url)
    const rows = (f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
    const swept = rows('sweep.jsonl')
    const found = [
      ...swept.flatMap((x) => x.f.map(([k, d]) => ({ id: x.id, line: `${x.id} ${x.d}/${x.th}/${x.lg}: ${k}`, detail: ` ${d}` }))),
      ...rows('wide.jsonl').filter((x) => x.runs && x.runs.length).map((x) => ({ id: x.id, line: `${x.id} ${x.d}: wide`, detail: ` ${JSON.stringify(x.runs)}`, count: ` (${x.runs.length})` })),
      ...rows('glass.jsonl').flatMap((x) => x.shots.flatMap((s) => s.below.map((b) => ({ id: x.id, line: `${x.id} ${x.d}/${x.th}: glass ${b.p10} < ${b.need}`, detail: ` "${b.t}"` })))),
      ...rows('voice.jsonl').filter((x) => x.hits.length).map((x) => ({ id: x.id, line: `${x.id} ${x.d}/${x.th}/${x.lg}: voice`, detail: ` ${x.hits.join(', ')}` })),
    ]
    return { ran: swept.length > 0, found: found.map((f) => ({ id: f.id, full: f.line + f.detail, shown: f.line + (PUBLIC ? (f.count ?? '') : f.detail) })) }
  }
  const NO_SWEEP = 'the sweep recorded nothing (see the run above)'
  const sweepLines = []
  if (captures.length) {
    const head = sweep(join(OUT, 'sweep'), captures)
    if (!head.ran) sweepLines.push({ full: NO_SWEEP, shown: NO_SWEEP })
    let found = head.found
    const older = found.filter((f) => mappedBefore(map, baseMap, f.id))
    const url = COMPARE && older.length ? await baseApp() : null
    if (url) {
      const before = sweep(join(OUT, 'base-sweep'), [...new Set(older.map((f) => f.id.replace(/@(?!golden-).*$/, '')))], url)
      const left = before.found.map((f) => stripIds(f.full))
      found = found.filter((f) => {
        const i = older.includes(f) ? left.indexOf(stripIds(f.full)) : -1
        if (i < 0) return true
        left.splice(i, 1)
        inherited.push(f.shown)
        return false
      })
    }
    sweepLines.push(...found)
  }
  // A finding the approved frame itself has (calibration.json sweep.inTheFrame) is shown, not failed:
  // a page built exactly to its frame must not fail for the frame's own gap. An entry is read against the
  // finding in full, so one that names the element excuses that element only.
  const inTheFrame = JSON.parse(readFileSync(join(ROOT, 'scripts/design-parity/calibration.json'), 'utf8')).expect.sweep.inTheFrame ?? []
  const inFrame = sweepLines.filter((l) => inTheFrame.some((k) => l.full.startsWith(k.finding)))
  const sweepFails = sweepLines.filter((l) => !inFrame.includes(l))
  if (sweepFails.length) failures.push(`sweep: ${sweepFails.length}`)
  section('4. Sweep (machine checks on the built screens)', [...sweepFails.map((l) => l.shown), ...inFrame.map((l) => `${l.shown} (in the approved frame too, not failed)`)])
}

if (COMPARE) section('5. Already failing the same way without this change (not counted)', inherited.length ? inherited : ['none'])

// What the judge excuses, named on every run so it is not forgotten.
{
  const waiting = waitingCaptures(JSON.parse(readFileSync(join(ROOT, 'scripts/design-parity/map.json'), 'utf8')))
  for (const line of waiting) console.log(line)
  section('Waiting for a role (unbuilt: not scored, not passed)', waiting.length ? waiting : ['none'])
}
section(`Known gap: ${FIGURE_GAPS}, excused only when the app draws none`, excused.length ? excused : ['not needed by any capture in this run'])

// Drawn and scored, but on only in the mocked build: what a score of 90 includes that isn't live yet.
const sample = ['acad-flags', 'finance-flags'].flatMap((f) => [...readFileSync(join(APP, `packages/config/src/${f}.ts`), 'utf8').matchAll(/^\s+(\w+): 'sample',/gm)].map((m) => m[1]))
section('Not live yet (\'sample\' parts, on only in the capture build)', sample.length ? sample.map((f) => `- ${f}`) : ['none'])

const verdict = failures.length ? `FAIL (${failures.join('; ')})` : PART !== 'all' ? `PASS (${PART} checks)` : STATIC ? 'PASS (static checks only)' : 'PASS'
report.unshift(`# Design gate: ${verdict}`, '', `Screens: ${[...ids, ...GOLDEN].join(', ') || 'none (--static)'}. Base: ${BASE} at ${mergeBase.slice(0, 9)}. HEAD: ${git('rev-parse', '--short=9', 'HEAD').trim()}.`, '')
writeFileSync(join(OUT, 'gate.md'), report.join('\n') + '\n')
console.log(`\nDesign gate: ${verdict}\nReport: ${join(OUT, 'gate.md')}${STATIC ? '' : `\nCapture pairs: ${join(OUT, 'parity')}`}`)
process.exit(failures.length ? 1 : 0)
