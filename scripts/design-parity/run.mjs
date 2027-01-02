#!/usr/bin/env node
/**
 * Design parity harness (W0-7): compare the React app with the approved
 * design-review screens, and run the design team's machine checks on React.
 *
 *   pnpm design:parity [outDir] [--screens <regex>] [--devices phone,desktop] [--themes light,dark] [--personas admin,teacher]
 *   pnpm design:sweep  [outDir] [--screens <regex>] [--devices ...] [--themes ...] [--langs en,ne] [--target design]
 *   pnpm design:calibrate [outDir]
 *
 * outDir defaults to /tmp/design-parity-out (sweep: /tmp/design-parity-sweep, calibrate:
 * /tmp/design-parity-calibrate; never inside the repo: output images are not committed). The harness
 *   1. builds the locked design (DESIGN_SOURCE_DIR, see below) into /tmp/design-parity-site/
 *      and serves it on a free port;
 *   2. uses the app at PLAYWRIGHT_BASE_URL when set, otherwise builds the
 *      workspace packages and starts the shell dev server on a free port (the API is mocked in the browser by the e2e
 *      fixtures, so no backend is contacted); `sweep --target design` needs no app;
 *   3. runs the design-parity or design-sweep Playwright project
 *      (scripts/design-parity/*.spec.ts) and writes index.html;
 *   calibrate runs the design-calibrate project and the design sweep on the
 *   approved HTML (calibration.json's `expect`), prints one table and exits 1
 *   when any expectation fails.
 *
 * DESIGN_PARITY_DESIGN_PORT pins the design server's port (default: a free one).
 * Sandboxes: PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium.
 */

import { spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createServer as createNetServer } from 'node:net'
import { extname, join, normalize, resolve } from 'node:path'
import { readFile, stat } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { MOCKED_API, internalIds } from '../capture-flags.mjs'

const REPO = resolve(new URL('../..', import.meta.url).pathname)
const MAP = JSON.parse(readFileSync(new URL('./map.json', import.meta.url), 'utf8'))

// ── Arguments ────────────────────────────────────────────────────────────────
const argv = process.argv.slice(2)
const mode = argv.shift()
if (!['parity', 'parts', 'sweep', 'calibrate', 'off-units'].includes(mode)) {
  console.error('usage: run.mjs parity|parts|sweep|calibrate|off-units [outDir] [--screens re] [--devices a,b] [--themes a,b] [--langs en,ne] [--target design]')
  process.exit(2)
}
const opts = {}
const positional = []
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]
  if (a.startsWith('--')) opts[a.slice(2)] = argv[++i]
  else positional.push(a)
}
const OUT = resolve(positional[0] ?? { parity: '/tmp/design-parity-out', parts: '/tmp/design-parity-parts', sweep: '/tmp/design-parity-sweep', calibrate: '/tmp/design-parity-calibrate' }[mode])
if (OUT === REPO || OUT.startsWith(REPO + '/')) {
  console.error(`[design-parity] ${OUT} is inside the repo; pick a directory outside it (output images are never committed).`)
  process.exit(2)
}
mkdirSync(OUT, { recursive: true })
const OWN = {
  parts: /^parts\.(jsonl|md)$/,
  parity: /(--(design|react|diff|side)\.png|^results\.jsonl|^index\.html)$/,
  sweep: /^((sweep|wide|glass|voice)\.jsonl|index\.html|sweep\.md)$/,
  calibrate: /(--side\.png|^calibration\.(jsonl|md)|^sweep)$/,
  'off-units': /^off-units\.jsonl$/,
}[mode]
for (const f of readdirSync(OUT)) if (OWN.test(f)) rmSync(join(OUT, f), { recursive: true })

// ── The approved designs, served ────────────────────────────────────────────
// The locked design 2 checkout (DESIGN_SOURCE_DIR: CI checks it out at design.lock.json's commit),
// built into a static site by its own scripts/build-site.mjs, so each map.json `design` path
// (screens/<area>/<flow>/<screen>.html) is served the way the prototype serves it. The build is
// fresh on every run, so a cached copy of another version can't be compared against.
// DESIGN_REVIEW_DIR serves a folder that already holds screens/ and ds/ (the v1 copy) instead.
const DESIGN_DIR = process.env.DESIGN_SOURCE_DIR ?? (existsSync('/mnt/project-files/design-v2/places') ? '/mnt/project-files/design-v2' : '')
const ROOT = process.env.DESIGN_PARITY_REVIEW_COPY ?? '/tmp/design-parity-site/'
if (process.env.DESIGN_REVIEW_DIR) {
  const SOURCE = process.env.DESIGN_REVIEW_DIR
  if (!existsSync(join(SOURCE, 'screens'))) {
    console.error(`[design-parity] no screens/ in ${SOURCE}`)
    process.exit(2)
  }
  rmSync(ROOT, { recursive: true, force: true })
  mkdirSync(ROOT, { recursive: true })
  for (const d of ['screens', 'ds']) cpSync(join(SOURCE, d), join(ROOT, d), { recursive: true })
} else {
  if (!DESIGN_DIR || !existsSync(join(DESIGN_DIR, 'scripts/build-site.mjs'))) {
    console.error('[design-parity] set DESIGN_SOURCE_DIR to the design repository at the commit design.lock.json pins')
    process.exit(2)
  }
  if (!process.env.DESIGN_SOURCE_DIR) console.log(`[design-parity] DESIGN_SOURCE_DIR is not set; using ${DESIGN_DIR}, which may not be the locked commit (gate part 0 says)`)
  const { buildSite } = await import(pathToFileURL(join(resolve(DESIGN_DIR), 'scripts/build-site.mjs')).href)
  const { count } = buildSite(resolve(ROOT))
  console.log(`[design-parity] built ${count} design screens from ${DESIGN_DIR} into ${ROOT}`)
}

const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.webp': 'image/webp' }

async function freePort() {
  return new Promise((res) => { const s = createNetServer(); s.listen(0, () => { const { port } = s.address(); s.close(() => res(port)) }) })
}

const designServer = createServer(async (req, res) => {
  try {
    const path = normalize(decodeURIComponent((req.url || '/').split('?')[0])).replace(/^(\.\.[/\\])+/, '')
    const file = join(ROOT, path)
    if (!file.startsWith(resolve(ROOT)) || !(await stat(file)).isFile()) throw new Error('not a file')
    // The app page under test runs pull request code: same-origin keeps it from loading design files.
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cross-origin-resource-policy': 'same-origin' })
    res.end(await readFile(file))
  } catch {
    res.writeHead(404, { 'cross-origin-resource-policy': 'same-origin' }); res.end('not found')
  }
})
const designPort = Number(process.env.DESIGN_PARITY_DESIGN_PORT) || await freePort()
await new Promise((r) => designServer.listen(designPort, r))
const DESIGN = `http://localhost:${designPort}`

// ── The app ─────────────────────────────────────────────────────────────────
let app = null
let BASE = process.env.PLAYWRIGHT_BASE_URL
async function up(url) {
  try { return (await fetch(url)).ok } catch { return false }
}
const needsApp = !(mode === 'sweep' && opts.target === 'design')
if (BASE && needsApp && !(await up(new URL('/capture-flags.json', BASE).href))) {
  console.warn(`[design-parity] WARNING: ${BASE} is not the mocked capture build, so the sample school's places are hidden and pages score lower than in CI. Unset PLAYWRIGHT_BASE_URL, or build with VITE_API_URL=${MOCKED_API} bash scripts/build-deploy.sh.`)
}
if (!BASE && !needsApp) BASE = DESIGN
else if (!BASE) {
  // The shell resolves the workspace packages from their dist/ (dev:mvp builds them in watch mode).
  console.log('[design-parity] building the workspace packages (turbo-cached)')
  const built = await new Promise((res) => spawn('pnpm', ['build:packages'], { cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'] }).on('exit', res))
  if (built !== 0) { designServer.close(); console.error('[design-parity] pnpm build:packages failed'); process.exit(1) }
  const port = await freePort()
  BASE = `http://localhost:${port}`
  console.log(`[design-parity] starting the shell dev server on ${BASE}`)
  app = spawn('pnpm', ['--filter', '@edforge/shell', 'exec', 'rsbuild', 'dev', '--port', String(port)], {
    cwd: REPO,
    detached: true,
    stdio: ['ignore', 'ignore', 'inherit'],
    // The mocked build, as CI captures it: the API answered in the browser, the sample school internal (its places shown).
    env: { ...process.env, NODE_ENV: 'development', VITE_API_URL: MOCKED_API, VITE_INTERNAL_TENANT_IDS: internalIds({ ...process.env, VITE_API_URL: MOCKED_API }).join(',') },
  })
  const t0 = Date.now()
  while (!(await up(`${BASE}/home`))) {
    if (Date.now() - t0 > 180_000 || app.exitCode !== null) { stop(); console.error('[design-parity] the dev server did not start'); process.exit(1) }
    await new Promise((r) => setTimeout(r, 1000))
  }
}
function stop() {
  designServer.close()
  if (app && app.exitCode === null) { try { process.kill(-app.pid, 'SIGTERM') } catch { /* already gone */ } }
}
process.on('SIGINT', () => { stop(); process.exit(130) })

// ── Run ─────────────────────────────────────────────────────────────────────
const env = {
  ...process.env,
  PLAYWRIGHT_BASE_URL: BASE,
  DESIGN_PARITY_OUT: OUT,
  ...(DESIGN_DIR ? { DESIGN_SOURCE_DIR: resolve(DESIGN_DIR) } : {}),
  DESIGN_PARITY_DESIGN: DESIGN,
  ...(opts.screens ? { DESIGN_PARITY_SCREENS: opts.screens } : {}),
  ...(opts.devices ? { DESIGN_PARITY_DEVICES: opts.devices } : {}),
  ...(opts.themes ? { DESIGN_PARITY_THEMES: opts.themes } : {}),
  ...(opts.personas ? { DESIGN_PARITY_PERSONAS: opts.personas } : {}),
  ...(opts.langs ? { DESIGN_SWEEP_LANGS: opts.langs } : {}),
  ...(opts.target ? { DESIGN_SWEEP_TARGET: opts.target } : {}),
}
/** CI's runner has four cores; at the browser suite's two workers a change that reaches the students pages runs past the job's 90 minutes. */
const WORKERS = process.env.CI ? ['--workers=3'] : []
const playwright = (project, extra = {}, args = []) => new Promise((res) => {
  const p = spawn('pnpm', ['exec', 'playwright', 'test', `--project=${project}`, '--reporter=list', ...WORKERS, ...args], { cwd: REPO, stdio: 'inherit', env: { ...env, ...extra } })
  p.on('exit', (c) => res(c ?? 1))
})
let code
if (mode === 'calibrate') {
  const sw = JSON.parse(readFileSync(new URL('./calibration.json', import.meta.url), 'utf8')).expect.sweep
  const a = await playwright('design-calibrate')
  mkdirSync(join(OUT, 'sweep'), { recursive: true })
  const b = await playwright('design-sweep', {
    DESIGN_PARITY_OUT: join(OUT, 'sweep'), DESIGN_SWEEP_TARGET: 'design', DESIGN_PARITY_SCREENS: sw.screens,
    DESIGN_PARITY_THEMES: sw.themes.join(','), DESIGN_SWEEP_LANGS: sw.langs.join(','),
  })
  code = a || b
} else if (mode === 'parts') {
  // One try each: a page that fails to load is said so, not waited on.
  code = await playwright('design-parity', { DESIGN_PARTS: '1', DESIGN_PARITY_THEMES: opts.themes ?? 'light', DESIGN_PARITY_DEVICES: opts.devices ?? 'desktop,phone' }, ['--retries=0'])
} else code = await playwright({ parity: 'design-parity', sweep: 'design-sweep', 'off-units': 'design-off-units' }[mode])
stop()

// ── Report ──────────────────────────────────────────────────────────────────
const rows = (file) => existsSync(join(OUT, file)) ? readFileSync(join(OUT, file), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const page = (title, body) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body{font:14px/1.45 system-ui,sans-serif;margin:24px;color:#111}table{border-collapse:collapse;margin:12px 0 28px}td,th{border:1px solid #ddd;padding:6px 8px;vertical-align:top;text-align:left}
th{background:#f6f6f6}.s{font-weight:600}.lo{color:#b42318}.mid{color:#b54708}.hi{color:#067647}img{max-width:360px;border:1px solid #ddd}code{font-size:12px}</style></head><body>${body}</body></html>`
const notBuilt = Object.entries(MAP.screens).filter(([, e]) => e.status === 'not built yet')
const notBuiltHtml = `<h2>Not built yet (${notBuilt.length})</h2><table><tr><th>Screen</th><th>Design</th><th>Note</th></tr>${notBuilt.map(([id, e]) => `<tr><td>${esc(id)}</td><td><code>${esc(e.design)}</code></td><td>${esc(e.note)}</td></tr>`).join('')}</table>`

const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g')
const strip = (t) => String(t ?? '').replace(ANSI, '')
if (mode === 'parts') {
  const { partsReport } = await import('./parts.mjs')
  const known = JSON.parse(readFileSync(new URL('./parts-known.json', import.meta.url), 'utf8'))
  const text = partsReport(rows('parts.jsonl').sort((a, b) => a.id.localeCompare(b.id) || a.device.localeCompare(b.device)), known)
  writeFileSync(join(OUT, 'parts.md'), text + '\n')
  console.log(`\n${text || 'No capture matched --screens.'}\n\n[design-parity] → ${join(OUT, 'parts.md')}`)
} else if (mode === 'parity') {
  // A retried capture appends again: keep the last attempt of each.
  const last = new Map(rows('results.jsonl').map((x) => [`${x.id}|${x.device}|${x.theme}`, x]))
  const r = [...last.values()].sort((a, b) => a.id.localeCompare(b.id) || a.device.localeCompare(b.device) || a.theme.localeCompare(b.theme))
  const cal = JSON.parse(readFileSync(new URL('./calibration.json', import.meta.url), 'utf8'))
  const isFaithful = (x) => !!x.structure && x.structure.score >= cal.structure.pass && x.structure.critical === 0 && x.score >= cal.floor
  const cls = (x) => (isFaithful(x) ? 'hi' : (x.structure?.score ?? 0) >= 75 ? 'mid' : 'lo')
  const sdiff = (x) => (x.structure?.failed ?? []).map((c) => c.name).join(', ') || 'none'
  const failed = r.filter((x) => x.error)
  const unscored = r.filter((x) => !x.error && x.scored === false)
  const areas = (x) => (x.areas ?? []).slice(0, 3).map((a) => `${a.name} ${a.score}%`).join(', ')
  const failedHtml = failed.length ? `<h2>FAILED, not scored (${failed.length})</h2><p>FAILED (load): the React page still showed loading placeholders (or no content) when the settle limit ran out; the picture would be a skeleton, so it has no match.</p><table><tr><th>Screen</th><th>Device</th><th>Theme</th><th>Route</th><th>Error</th></tr>${failed.map((x) => `<tr><td>${esc(x.id)}</td><td>${esc(x.device)}</td><td>${esc(x.theme)}</td><td><code>${esc(x.route)}</code></td><td>${esc(strip(x.error))}</td></tr>`).join('')}</table>` : ''
  const table = `<table><tr><th>Screen</th><th>Device</th><th>Theme</th><th>Match</th><th>Parts</th><th>Worst regions</th><th>React route</th><th>Side by side (design | React | diff)</th><th>Note</th></tr>${r.filter((x) => !x.error && x.scored !== false).map((x) =>
    `<tr><td>${esc(x.id)}<br><small>${esc(x.status)} · ${esc(x.persona)} → ${esc(x.role)} · ${esc(x.state)} · ${esc(x.size)} · ${esc(x.lang)}</small></td><td>${esc(x.device)}<br><small>${x.width}×${x.height}</small></td><td>${esc(x.theme)}</td>
    <td class="s ${cls(x)}">${x.structure?.score ?? '—'}%<br><small>${isFaithful(x) ? 'faithful' : 'not faithful'}; differs: ${esc(sdiff(x))}</small></td><td><small>pixel score ${x.score}%<br>pixels ${x.pixels}%<br>regions ${x.regions}%<br>worst tiles ${x.worst}%<br>detail ${x.detail}×</small></td><td><small>${esc(areas(x))}</small></td><td><code>${esc(x.route)}</code></td>
    <td><a href="${esc(x.files.side)}"><img loading="lazy" src="${esc(x.files.side)}" alt="${esc(x.id)} ${esc(x.device)} ${esc(x.theme)}"></a><br>
    <a href="${esc(x.files.design)}">design</a> · <a href="${esc(x.files.react)}">React</a> · <a href="${esc(x.files.diff)}">diff</a> · <a href="${esc(x.design)}">design URL</a></td><td>${esc(x.note)}</td></tr>`).join('')}</table>`
  const unscoredHtml = unscored.length ? `<h2>Captured, not scored (${unscored.length})</h2><p>Loading states (map.json <code>score: false</code>): the React page is captured while its read is held, beside the design.</p><table><tr><th>Screen</th><th>Device</th><th>Theme</th><th>React route</th><th>Side by side (design | React)</th><th>Note</th></tr>${unscored.map((x) => `<tr><td>${esc(x.id)}<br><small>${esc(x.persona)} → ${esc(x.role)} · ${esc(x.state)}</small></td><td>${esc(x.device)}</td><td>${esc(x.theme)}</td><td><code>${esc(x.route)}</code></td><td><a href="${esc(x.files.side)}"><img loading="lazy" src="${esc(x.files.side)}" alt="${esc(x.id)} ${esc(x.device)} ${esc(x.theme)}"></a><br><a href="${esc(x.files.design)}">design</a> · <a href="${esc(x.files.react)}">React</a></td><td>${esc(x.note)}</td></tr>`).join('')}</table>` : ''
  const how = `Match = 0.3 × pixels (share within YIQ ${r.find((x) => !x.error)?.threshold ?? ''}) + 0.5 × regions (48 px tiles, each scoring its graded colour and its edge layout) + 0.2 × the worst tenth of the tiles; parameters and the checks that calibrate them are in scripts/design-parity/calibration.json (<code>pnpm design:calibrate</code>). Structure (scripts/design-parity/structure.mjs) decides: a capture is labelled faithful when at least ${cal.structure.pass}% of its landmark checks pass, no critical check fails and the pixel score is at least ${cal.floor}. The pixel score measures registration and is shown for the eye pass. First screen (viewport) only. Detail = the React side's edges over the design's (near 0: an empty page). The harness reports; a low match is expected until a screen is rebuilt.`
  const scoredN = r.length - failed.length - unscored.length
  writeFileSync(join(OUT, 'index.html'), page('Design parity', `<h1>Design parity</h1><p>${scoredN} scored, ${unscored.length} captured (not scored), ${failed.length} FAILED. ${how}</p>${table}${unscoredHtml}${failedHtml}${notBuiltHtml}`))
  console.log(`\n[design-parity] ${scoredN} scored, ${unscored.length} captured (not scored), ${failed.length} FAILED → ${join(OUT, 'index.html')}`)
  for (const x of r) console.log(`  ${x.id.padEnd(28)} ${x.device.padEnd(8)} ${x.theme.padEnd(6)} ${x.error ? strip(x.error) : x.scored === false ? `captured, not scored → ${x.files.react}` : `structure ${String(x.structure?.score ?? '—').padStart(6)}% ${isFaithful(x) ? 'faithful' : 'not faithful'} (differs: ${sdiff(x)}; pixel score ${x.score}, pixels ${x.pixels}, regions ${x.regions}, worst ${x.worst}; worst regions: ${areas(x)})`}`)
} else if (mode === 'calibrate') {
  const cal = rows('calibration.jsonl')
  const sweepDir = join(OUT, 'sweep')
  const srows = (f) => existsSync(join(sweepDir, f)) ? readFileSync(join(sweepDir, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
  const findings = [
    ...srows('sweep.jsonl').flatMap((x) => x.f.map(([k, d]) => `${x.id} ${x.d}/${x.th}/${x.lg}: ${k} ${d}`)),
    ...srows('wide.jsonl').filter((x) => x.runs && x.runs.length).map((x) => `${x.id} ${x.d}: wide ${JSON.stringify(x.runs)}`),
    ...srows('glass.jsonl').flatMap((x) => x.shots.flatMap((s) => s.below.map((b) => `${x.id} ${x.d}/${x.th}: glass ${b.p10} < ${b.need} "${b.t}"`))),
    ...srows('voice.jsonl').filter((x) => x.hits.length).map((x) => `${x.id} ${x.d}/${x.th}/${x.lg}: voice ${x.hits.join(', ')}`),
  ]
  const sw = JSON.parse(readFileSync(new URL('./calibration.json', import.meta.url), 'utf8')).expect
  const swCombos = srows('sweep.jsonl').length
  const known = (f) => (sw.sweep.inTheFrame ?? []).find((k) => f.startsWith(k.finding))
  const inFrame = findings.filter(known)
  findings.splice(0, findings.length, ...findings.filter((f) => !known(f)))
  const sweepOk = swCombos > 0 && findings.length <= sw.sweep.maxFindings
  const want = sw.self.screens.length && cal.some((x) => x.check === 'self') && cal.some((x) => x.check === 'cross') && cal.some((x) => x.check === 'broken') && cal.some((x) => x.check === 'nearMiss') && cal.some((x) => x.check === 'structure')
  const bad = cal.filter((x) => !x.ok)
  const dd = sw.designDraws ?? { hold: [], planted: [] }
  const { closureProblems, proveEntries, shapeProblems } = await import('../design-gate/design-draws.mjs')
  const ddMap = JSON.parse(readFileSync(join(REPO, 'scripts/design-parity/map.json'), 'utf8'))
  // Every check the gate runs: the list's shape, the route's files (a "(calibration)" entry names no app file), the locked page.
  const ddCheck = async (list) => {
    const shape = shapeProblems(list, ddMap)
    if (shape.length) return shape
    const real = list.filter((e) => e.file !== '(calibration)')
    const routes = real.length ? await closureProblems(real, ddMap, REPO) : []
    return routes.length ? routes : proveEntries(list, ddMap, ROOT)
  }
  const ddHold = await ddCheck(dd.hold)
  const ddPlanted = []
  for (const e of dd.planted) ddPlanted.push({ e, caught: (await ddCheck([e])).length > 0 })
  const ddOk = dd.hold.length > 0 && dd.planted.length > 0 && !ddHold.length && ddPlanted.every((x) => x.caught)
  const lines = [
    '| Check | A | B | Device | Theme | Score | Parts (pixels / regions / worst) | Expect | Result |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...cal.sort((a, b) => a.check.localeCompare(b.check) || a.b.localeCompare(b.b) || a.device.localeCompare(b.device) || a.theme.localeCompare(b.theme)).map((x) =>
      `| ${x.check} | ${x.a} | ${x.b} | ${x.device} | ${x.theme} | ${x.score}% | ${x.pixels} / ${x.regions} / ${x.worst} | ${x.expect}${x.gate ? ` (gate: ${x.gate.slice(0, 90)})` : ''} | ${x.ok ? 'pass' : 'FAIL'} |`),
    `| design draws | locked design | ${dd.hold.length} listed entries | (their devices) | light | ${ddHold.length} not drawn | | 0 | ${!ddHold.length && dd.hold.length ? 'pass' : 'FAIL'} |`,
    ...ddPlanted.map(({ e, caught }) => `| design draws (planted) | locked design | ${e.rule} on ${e.element} | ${e.device} | light | ${caught ? 'refused' : 'accepted'} | | refused | ${caught ? 'pass' : 'FAIL'} |`),
    `| sweep | approved HTML | ${sw.sweep.screens} | (their devices) | ${sw.sweep.themes.join(', ')} | ${findings.length} findings in ${swCombos} combinations | | <= ${sw.sweep.maxFindings} | ${sweepOk ? 'pass' : 'FAIL'} |`,
  ]
  const ok = want && !bad.length && sweepOk && ddOk && code === 0
  const md = [`# Design parity calibration: ${ok ? 'passed' : 'FAILED'}`, '', ...lines, '', ...(findings.length ? ['Sweep findings:', ...findings.slice(0, 40).map((f) => `- ${f}`)] : []), ...(inFrame.length ? ['', 'In the approved frame itself (calibration.json sweep.inTheFrame, each with its design ask):', ...inFrame.map((f) => `- ${f}: ${known(f).reason}`)] : []), ...(ddHold.length ? ['', 'Listed design draws the locked design does not draw:', ...ddHold.map((f) => `- ${f}`)] : []), ...(!want ? ['A check recorded no rows (see the Playwright output above).'] : [])]
  writeFileSync(join(OUT, 'calibration.md'), md.join('\n') + '\n')
  console.log('\n' + md.join('\n'))
  console.log(`\n[design-parity] → ${join(OUT, 'calibration.md')}`)
  process.exit(ok ? 0 : 1)
} else {
  // summarize.py's grouping, plus the wide, glass and voice results.
  const sw = rows('sweep.jsonl')
  const by = new Map()
  for (const row of sw) for (const [k, x] of row.f) {
    const key = `${row.id}|${k}`
    const b = by.get(key) ?? { id: row.id, k, n: 0, ex: new Map(), where: new Set() }
    b.n++; b.ex.set(x, (b.ex.get(x) ?? 0) + 1); b.where.add(`${row.d}/${row.th}/${row.lg}`); by.set(key, b)
  }
  const md = [`# Design sweep (${sw[0]?.target ?? 'react'})`, '', `${sw.filter((r) => r.f.length).length} of ${sw.length} combinations with findings.`]
  for (const id of [...new Set([...by.values()].map((b) => b.id))].sort()) {
    md.push('', `## ${id}`)
    for (const b of [...by.values()].filter((b) => b.id === id).sort((a, c) => c.n - a.n)) {
      md.push(`- **${b.k}**: ${b.n} findings in ${b.where.size} combinations (${[...b.where].slice(0, 6).join(', ')}${b.where.size > 6 ? ', …' : ''})`)
      for (const [x, c] of [...b.ex.entries()].sort((a, c) => c[1] - a[1]).slice(0, 4)) md.push(`  - ${c}× ${x}`)
    }
  }
  const wide = rows('wide.jsonl')
  md.push('', '## Wide-screen space (R-57)')
  for (const w of wide) md.push(`- ${w.id} ${w.d}: ${w.runs && w.runs.length ? w.runs.map((r) => r.err ?? `${r.h}px tall at y=${r.y} uses ${r.used}%`).join('; ') : w.runs === null ? 'main column under 600px or empty, not measured' : 'clean'}`)
  const gl = rows('glass.jsonl')
  md.push('', '## Glass legibility (DK-7)')
  for (const g of gl) {
    const measured = g.shots.reduce((a, s) => a + s.measured, 0)
    const below = g.shots.flatMap((s) => s.below.map((b) => ({ ...b, y: s.y })))
    md.push(`- ${g.id} ${g.d} ${g.th}: ${g.shots.length} shots, ${measured} names and glyphs measured, ${below.length} below the bar${below.length ? ': ' + below.slice(0, 4).map((b) => `${b.p10} < ${b.need} "${b.t}" (${b.k}, y=${b.y})`).join('; ') : ''}`)
  }
  const vo = rows('voice.jsonl')
  const hits = vo.filter((v) => v.hits.length)
  md.push('', '## Voice (W-12)', hits.length ? hits.map((v) => `- ${v.id} ${v.d} ${v.th} ${v.lg}: ${v.hits.join(', ')}`).join('\n') : `- ${vo.length} combinations, no honorifics or custom greetings`)
  writeFileSync(join(OUT, 'sweep.md'), md.join('\n') + '\n')
  writeFileSync(join(OUT, 'index.html'), page('Design sweep', `<h1>Design sweep</h1><pre style="white-space:pre-wrap">${esc(md.join('\n'))}</pre>${notBuiltHtml}`))
  console.log('\n' + md.join('\n'))
  console.log(`\n[design-parity] → ${join(OUT, 'sweep.md')}, ${join(OUT, 'index.html')}`)
}
process.exit(code)
