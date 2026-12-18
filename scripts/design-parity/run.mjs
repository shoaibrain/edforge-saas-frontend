#!/usr/bin/env node
/**
 * Design parity harness (W0-7): compare the React app with the approved
 * design-review screens, and run the design team's machine checks on React.
 *
 *   pnpm design:parity [outDir] [--screens <regex>] [--devices phone,desktop] [--themes light,dark]
 *   pnpm design:sweep  [outDir] [--screens <regex>] [--devices ...] [--themes ...] [--langs en,ne] [--target design]
 *
 * outDir defaults to /tmp/design-parity-out (sweep: /tmp/design-parity-sweep; never inside the repo: output
 * images are not committed). The harness
 *   1. copies screens/ and ds/ from DESIGN_REVIEW_DIR (default the project's
 *      /mnt/project-files/design-review/) to /tmp/design-parity-review/ once
 *      (DESIGN_PARITY_REFRESH=1 copies again) and serves it on a free port;
 *   2. uses the app at PLAYWRIGHT_BASE_URL when set, otherwise builds the
 *      workspace packages and starts the shell dev server on a free port (the API is mocked in the browser by the e2e
 *      fixtures, so no backend is contacted);
 *   3. runs the design-parity or design-sweep Playwright project
 *      (scripts/design-parity/*.spec.ts) and writes index.html.
 *
 * Sandboxes: PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium.
 */

import { spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createServer as createNetServer } from 'node:net'
import { extname, join, normalize, resolve } from 'node:path'
import { readFile, stat } from 'node:fs/promises'

const REPO = resolve(new URL('../..', import.meta.url).pathname)
const MAP = JSON.parse(readFileSync(new URL('./map.json', import.meta.url), 'utf8'))

// ── Arguments ────────────────────────────────────────────────────────────────
const argv = process.argv.slice(2)
const mode = argv.shift()
if (mode !== 'parity' && mode !== 'sweep') {
  console.error('usage: run.mjs parity|sweep [outDir] [--screens re] [--devices a,b] [--themes a,b] [--langs en,ne] [--target design]')
  process.exit(2)
}
const opts = {}
const positional = []
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]
  if (a.startsWith('--')) opts[a.slice(2)] = argv[++i]
  else positional.push(a)
}
const OUT = resolve(positional[0] ?? (mode === 'parity' ? '/tmp/design-parity-out' : '/tmp/design-parity-sweep'))
if (OUT === REPO || OUT.startsWith(REPO + '/')) {
  console.error(`[design-parity] ${OUT} is inside the repo; pick a directory outside it (output images are never committed).`)
  process.exit(2)
}
mkdirSync(OUT, { recursive: true })
const OWN = mode === 'parity'
  ? /(--(design|react|diff|side)\.png|^results\.jsonl|^index\.html)$/
  : /^((sweep|wide|glass|voice)\.jsonl|index\.html|sweep\.md)$/
for (const f of readdirSync(OUT)) if (OWN.test(f)) rmSync(join(OUT, f))

// ── The approved designs, served ────────────────────────────────────────────
const SOURCE = process.env.DESIGN_REVIEW_DIR ?? '/mnt/project-files/design-review/'
const ROOT = process.env.DESIGN_PARITY_REVIEW_COPY ?? '/tmp/design-parity-review/'
if (process.env.DESIGN_PARITY_REFRESH === '1' || !existsSync(join(ROOT, 'ds')) || !existsSync(join(ROOT, 'screens'))) {
  if (!existsSync(join(SOURCE, 'screens'))) {
    console.error(`[design-parity] no screens/ in ${SOURCE}; set DESIGN_REVIEW_DIR`)
    process.exit(2)
  }
  console.log(`[design-parity] copying screens/ and ds/ from ${SOURCE} to ${ROOT}`)
  mkdirSync(ROOT, { recursive: true })
  for (const d of ['screens', 'ds']) cpSync(join(SOURCE, d), join(ROOT, d), { recursive: true })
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
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' })
    res.end(await readFile(file))
  } catch {
    res.writeHead(404); res.end('not found')
  }
})
const designPort = await freePort()
await new Promise((r) => designServer.listen(designPort, r))
const DESIGN = `http://localhost:${designPort}`

// ── The app ─────────────────────────────────────────────────────────────────
let app = null
let BASE = process.env.PLAYWRIGHT_BASE_URL
async function up(url) {
  try { return (await fetch(url)).ok } catch { return false }
}
if (!BASE) {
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
    // The proxy target is never reached: every /api call is answered in the browser.
    env: { ...process.env, NODE_ENV: 'development', VITE_API_URL: process.env.VITE_API_URL ?? 'http://localhost:9999' },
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
  DESIGN_PARITY_DESIGN: DESIGN,
  ...(opts.screens ? { DESIGN_PARITY_SCREENS: opts.screens } : {}),
  ...(opts.devices ? { DESIGN_PARITY_DEVICES: opts.devices } : {}),
  ...(opts.themes ? { DESIGN_PARITY_THEMES: opts.themes } : {}),
  ...(opts.langs ? { DESIGN_SWEEP_LANGS: opts.langs } : {}),
  ...(opts.target ? { DESIGN_SWEEP_TARGET: opts.target } : {}),
}
const project = mode === 'parity' ? 'design-parity' : 'design-sweep'
const code = await new Promise((res) => {
  const p = spawn('pnpm', ['exec', 'playwright', 'test', `--project=${project}`, '--reporter=list'], { cwd: REPO, stdio: 'inherit', env })
  p.on('exit', (c) => res(c ?? 1))
})
stop()

// ── Report ──────────────────────────────────────────────────────────────────
const rows = (file) => existsSync(join(OUT, file)) ? readFileSync(join(OUT, file), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const page = (title, body) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body{font:14px/1.45 system-ui,sans-serif;margin:24px;color:#111}table{border-collapse:collapse;margin:12px 0 28px}td,th{border:1px solid #ddd;padding:6px 8px;vertical-align:top;text-align:left}
th{background:#f6f6f6}.s{font-weight:600}.lo{color:#b42318}.mid{color:#b54708}.hi{color:#067647}img{max-width:360px;border:1px solid #ddd}code{font-size:12px}</style></head><body>${body}</body></html>`
const notBuilt = Object.entries(MAP.screens).filter(([, e]) => e.status === 'not built yet')
const notBuiltHtml = `<h2>Not built yet (${notBuilt.length})</h2><table><tr><th>Screen</th><th>Design</th><th>Note</th></tr>${notBuilt.map(([id, e]) => `<tr><td>${esc(id)}</td><td><code>${esc(e.design)}</code></td><td>${esc(e.note)}</td></tr>`).join('')}</table>`

if (mode === 'parity') {
  // A retried capture appends again: keep the last attempt of each.
  const last = new Map(rows('results.jsonl').map((x) => [`${x.id}|${x.device}|${x.theme}`, x]))
  const r = [...last.values()].sort((a, b) => a.id.localeCompare(b.id) || a.device.localeCompare(b.device) || a.theme.localeCompare(b.theme))
  const cls = (s) => (s >= 90 ? 'hi' : s >= 75 ? 'mid' : 'lo')
  const failed = r.filter((x) => x.error)
  const strip = (t) => String(t ?? '').replace(/\u001b\[[0-9;]*m/g, '')
  const failedHtml = failed.length ? `<h2>Could not capture (${failed.length})</h2><table><tr><th>Screen</th><th>Device</th><th>Theme</th><th>Route</th><th>Error</th></tr>${failed.map((x) => `<tr><td>${esc(x.id)}</td><td>${esc(x.device)}</td><td>${esc(x.theme)}</td><td><code>${esc(x.route)}</code></td><td>${esc(strip(x.error))}</td></tr>`).join('')}</table>` : ''
  const table = `<table><tr><th>Screen</th><th>Device</th><th>Theme</th><th>Match</th><th>React route</th><th>Side by side (design | React | diff)</th><th>Note</th></tr>${r.filter((x) => !x.error).map((x) =>
    `<tr><td>${esc(x.id)}<br><small>${esc(x.status)} · ${esc(x.persona)} → ${esc(x.role)} · ${esc(x.state)} · ${esc(x.size)} · ${esc(x.lang)}</small></td><td>${esc(x.device)}<br><small>${x.width}×${x.height}</small></td><td>${esc(x.theme)}</td>
    <td class="s ${cls(x.score)}">${x.score}%</td><td><code>${esc(x.route)}</code></td>
    <td><a href="${esc(x.files.side)}"><img loading="lazy" src="${esc(x.files.side)}" alt="${esc(x.id)} ${esc(x.device)} ${esc(x.theme)}"></a><br>
    <a href="${esc(x.files.design)}">design</a> · <a href="${esc(x.files.react)}">React</a> · <a href="${esc(x.files.diff)}">diff</a> · <a href="${esc(x.design)}">design URL</a></td><td>${esc(x.note)}</td></tr>`).join('')}</table>`
  writeFileSync(join(OUT, 'index.html'), page('Design parity', `<h1>Design parity</h1><p>${r.length - failed.length} captures. Match = share of pixels within pixelmatch's YIQ threshold ${r.find((x) => !x.error)?.threshold ?? ''}, first screen (viewport) only. The harness reports; a low match is expected until a screen is rebuilt.</p>${table}${failedHtml}${notBuiltHtml}`))
  console.log(`\n[design-parity] ${r.length - failed.length} captures, ${failed.length} failed → ${join(OUT, 'index.html')}`)
  for (const x of r) console.log(`  ${x.id.padEnd(28)} ${x.device.padEnd(8)} ${x.theme.padEnd(6)} ${x.error ? 'FAILED ' + strip(x.error) : String(x.score).padStart(6) + '%'}`)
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
