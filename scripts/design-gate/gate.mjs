#!/usr/bin/env node
/**
 * The design gate: run it before opening any PR that changes a screen.
 *
 *   pnpm gate:design <screen id> [<screen id> …] [--base origin/uat] [--out /tmp/design-gate]
 *   pnpm gate:design --static                     token lint + anti-slop only (no screen changed)
 *
 * Four checks, all must pass:
 *   1. token lint      ESLint edforge-design-system/* on every touched .ts/.tsx (any message fails)
 *   2. anti-slop       the guardrail rules (scripts/guardrails/scan.mjs) on the lines this branch
 *                      adds or changes, locale keys it adds or changes, and CSS it touches:
 *                      zero allowance (uppercase labels, stat tiles, boxed cards, a second filled
 *                      button, gradients, colour literals, icon-in-tile heads, welcome banners, voice)
 *   3. parity          every manifest state and persona of each screen is mapped in
 *                      scripts/design-parity/map.json; each capture runs against the approved HTML
 *                      on the review school (Scoggins) for every device and theme it lists, and
 *                      fails when its structure (scripts/design-parity/structure.mjs) passes under
 *                      calibration.json `structure.pass` or fails a critical check, when its pixel
 *                      score is under `floor` (a broken page), or when it never settles
 *   4. sweep           the design sweep on the same captures: any finding fails
 *
 * "Touched" = changed since the merge-base with --base, committed or not, plus untracked files.
 * Writes <out>/gate.md (the verdict) and leaves the parity images in <out>/parity for the
 * capture pairs a PR must carry (frontend-build/captures/<PR>/).
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { scanLocale, scanSource } from '../guardrails/scan.mjs'
import { countCssDisplayInRows, countCssMicroLabels } from '../guardrails/matchers.mjs'

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const argv = process.argv.slice(2)
const opt = (name, fallback) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : fallback)
const BASE = opt('--base', 'origin/uat')
const OUT = resolve(opt('--out', '/tmp/design-gate'))
const STATIC = argv.includes('--static')
const ids = argv.filter((a, i) => !a.startsWith('--') && !['--base', '--out'].includes(argv[i - 1]))

if (!STATIC && !ids.length) {
  console.error('usage: pnpm gate:design <screen id> [...] [--base origin/uat]   (or --static when no screen changed)')
  process.exit(2)
}
if (OUT === ROOT || OUT.startsWith(ROOT + '/')) {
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
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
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
const touched = [...new Set([...changed, ...untracked])].filter((f) => existsSync(join(ROOT, f)))
const isTest = (f) => /\.(test|spec|stories)\.[cm]?[jt]sx?$/.test(f) || /\/(__tests__|__mocks__)\//.test(f)
const inSrc = (f) => /^(apps|packages)\/[^/]+\/src\//.test(f) && !isTest(f)
const sources = touched.filter((f) => inSrc(f) && /\.tsx?$/.test(f) && !f.endsWith('.d.ts'))
const styles = touched.filter((f) => inSrc(f) && f.endsWith('.css'))
const locales = touched.filter((f) => /^packages\/i18n\/src\/locales\/[^/]+\/[^/]+\.json$/.test(f))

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

// ── 1. Token lint ───────────────────────────────────────────────────────────
{
  const lines = []
  if (sources.length) {
    const res = spawnSync('pnpm', ['exec', 'eslint', '--format', 'json', '--no-warn-ignored', ...sources], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    let results
    try {
      results = JSON.parse(res.stdout)
    } catch {
      console.error(`gate: eslint did not run\n${res.stderr}`)
      process.exit(2)
    }
    for (const r of results) {
      for (const m of r.messages) {
        if (m.ruleId?.startsWith('edforge-design-system/')) lines.push(`${r.filePath.slice(ROOT.length + 1)}:${m.line}  ${m.ruleId}  ${m.message}`)
      }
    }
  }
  if (lines.length) failures.push(`token lint: ${lines.length}`)
  section('1. Token lint (edforge-design-system/*)', lines)
}

// ── 2. Anti-slop on new and touched code ────────────────────────────────────
{
  const lines = []
  for (const file of sources) {
    const only = changedLines(file)
    for (const f of scanSource(file, readFileSync(join(ROOT, file), 'utf8'))) {
      if (!only || only.has(f.line)) lines.push(`${file}:${f.line}  ${f.id}  ${f.detail}`)
    }
  }
  for (const file of locales) {
    const lang = file.split('/')[4]
    const now = JSON.parse(readFileSync(join(ROOT, file), 'utf8'))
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
    const now = readFileSync(join(ROOT, file), 'utf8')
    let before = ''
    try {
      before = git('show', `${mergeBase}:${file}`)
    } catch {
      before = ''
    }
    if (countCssMicroLabels(now) > countCssMicroLabels(before)) lines.push(`${file}  style/uppercase-microlabel  new text-transform: uppercase + letter-spacing`)
    if (countCssDisplayInRows(now) > countCssDisplayInRows(before)) lines.push(`${file}  type/display-in-rows  new display face on a row, cell, field or button`)
  }
  if (lines.length) {
    failures.push(`anti-slop: ${lines.length}`)
    lines.push('', 'Fix each one. A reviewed exception takes `// guardrail-allow <rule-id>: <reason>` on or above the line, and the verifier reads every one.')
  }
  section('2. Anti-slop (zero allowance on new and touched code)', lines)
}

// ── 3 + 4. Parity and sweep ─────────────────────────────────────────────────
if (!STATIC) {
  const map = JSON.parse(readFileSync(join(ROOT, 'scripts/design-parity/map.json'), 'utf8'))
  const calibration = JSON.parse(readFileSync(join(ROOT, 'scripts/design-parity/calibration.json'), 'utf8'))
  const manifests = Object.fromEntries(
    ['academics', 'finance', 'onboarding', 'people', 'shell'].flatMap((a) =>
      JSON.parse(readFileSync(join(ROOT, `scripts/design-parity/manifests/manifest.${a}.json`), 'utf8')).map((s) => [s.id, s]),
    ),
  )

  const lines = []
  const maskLines = []
  const noteLines = []
  const pixelLines = []
  const captures = []
  for (const id of ids) {
    const screen = manifests[id]
    if (!screen) {
      lines.push(`${id}: no approved screen has this id (scripts/design-parity/manifests/)`)
      continue
    }
    const keys = Object.keys(map.screens).filter((k) => k === id || k.startsWith(`${id}--`))
    for (const k of keys) captures.push(k)
    const entries = keys.map((k) => ({ key: k, ...map.screens[k] }))
    for (const state of screen.states ?? ['default']) {
      if (!entries.some((e) => (e.state ?? 'default') === state)) lines.push(`${id}: state ${state} is not mapped (add ${id}--${state} to map.json)`)
    }
    for (const persona of screen.personas ?? []) {
      if (!entries.some((e) => e.persona === persona)) lines.push(`${id}: persona ${persona} is not mapped (add ${id}--as-${persona} to map.json)`)
    }
    for (const e of entries) {
      if (e.status === 'not built yet' || !e.route || !e.persona) lines.push(`${e.key}: not captured (needs a route, a persona and a status other than "not built yet")`)
      else if (e.route.startsWith('/dev/')) lines.push(`${e.key}: route ${e.route} is a dev fixture, not the screen`)
      if (e.score === false && e.state !== 'loading') lines.push(`${e.key}: "score": false is only for a loading state; this capture draws ${e.state ?? 'default'} and must be scored`)
      if (e.school !== 'review') lines.push(`${e.key}: set "school": "review" so the capture runs on the review school`)
      if ((e.gaps ?? []).length > GAP_MAX_COUNT) lines.push(`${e.key}: ${e.gaps.length} gap masks; at most ${GAP_MAX_COUNT} per state`)
      for (const g of e.gaps ?? []) {
        const what = `${e.key}: gap mask ${JSON.stringify(g.react ?? g.design ?? '')}`
        if (!g.design || !g.react) lines.push(`${what} needs a "design" and a "react" selector`)
        for (const side of ['design', 'react']) if (/,|>>/.test(g[side] ?? '')) lines.push(`${e.key}: gap mask ${JSON.stringify(g[side])} (${side}) lists or chains selectors (\`,\` or \`>>\`); one mask covers one element group`)
        if (!GAP_REASON.test(g.reason ?? '')) lines.push(`${what} has no reason naming the backend ask ("#2200 Q14" or an issue number such as "#2215")`)
      }
      const devices = e.devices ?? []
      for (const d of ['phone', 'ipad', 'desktop']) if (!devices.includes(d) && (screen.devices ?? []).includes(d)) lines.push(`${e.key}: device ${d} is in the manifest but not mapped`)
    }
  }

  const rx = `^(?:${captures.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`
  const run = (mode, out) =>
    captures.length
      ? spawnSync('node', [join(ROOT, 'scripts/design-parity/run.mjs'), mode, out, '--screens', rx, '--themes', 'light,dark'], { cwd: ROOT, stdio: 'inherit', env: process.env }).status
      : 0

  if (captures.length) {
    run('parity', join(OUT, 'parity'))
    const results = join(OUT, 'parity', 'results.jsonl')
    const rows = existsSync(results) ? readFileSync(results, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
    const last = new Map(rows.map((r) => [`${r.id}|${r.device}|${r.theme}`, r]))
    for (const k of captures) {
      const e = map.screens[k]
      for (const d of e.devices ?? []) {
        for (const t of ['light', 'dark']) {
          const r = last.get(`${k}|${d}|${t}`)
          const hidden = r?.masks ?? []
          for (const side of ['design', 'react']) {
            const total = hidden.filter((m) => m.side === side).reduce((a, m) => a + (m.share ?? 0), 0)
            if (total > GAP_MAX_SHARE) lines.push(`${k} ${d} ${t}: gap masks and removed gaps together cover ${Math.round(total * 100)}% of the ${side} viewport; at most ${GAP_MAX_SHARE * 100}% in total`)
          }
          for (const m of r?.masks ?? []) {
            maskLines.push(`${k} ${d} ${t} ${m.side} \`${m.selector}\` (${m.count} matched, ${Math.round((m.share ?? 0) * 100)}% of the view): ${m.reason}`)
            if (m.count !== 1) lines.push(`${k} ${d} ${t}: gap mask \`${m.selector}\` matched ${m.count} elements on the ${m.side} side; it must match exactly one`)
            else if (m.share > GAP_MAX_SHARE) lines.push(`${k} ${d} ${t}: gap mask \`${m.selector}\` covers ${Math.round(m.share * 100)}% of the ${m.side} viewport; a mask hides one element group, at most ${GAP_MAX_SHARE * 100}%`)
          }
          if (!r) lines.push(`${k} ${d} ${t}: no capture (see the run above)`)
          else if (r.error) lines.push(`${k} ${d} ${t}: ${String(r.error).replace(ANSI, '').slice(0, 160)}`)
          else if (r.scored === false) {
            if (e.state !== 'loading') lines.push(`${k} ${d} ${t}: not scored, and only a loading state may skip the score`)
          } else {
            const st = r.structure
            const why = (st?.failed ?? []).map((c) => `${c.critical ? 'critical: ' : ''}${c.name} (design ${c.design}, React ${c.react})`).join('; ')
            if (!st) lines.push(`${k} ${d} ${t}: no structure recorded`)
            else if (st.score < calibration.structure.pass || st.critical > 0) lines.push(`${k} ${d} ${t}: structure ${st.score} (${st.total - st.failed.length} of ${st.total} checks): ${why}`)
            else if (st.failed.length) noteLines.push(`${k} ${d} ${t}: structure ${st.score}, passes; still differs: ${why}`)
            if (r.score < calibration.floor) lines.push(`${k} ${d} ${t}: pixel score ${r.score.toFixed(2)} < ${calibration.floor}: a broken capture (blank, a skeleton or the wrong page)`)
            pixelLines.push(`${k} ${d} ${t}: ${r.score.toFixed(2)} (pixels ${r.pixels}, regions ${r.regions}, worst ${r.worst})`)
          }
        }
      }
    }
  }
  if (lines.length) failures.push(`parity: ${lines.length}`)
  section(`3. Parity against the approved HTML (structure pass mark ${calibration.structure.pass}, no critical check failing; pixel floor ${calibration.floor})`, lines)
  if (noteLines.length) section('3a. Structure differences under the pass mark (the verifier looks at each)', noteLines)
  if (pixelLines.length) section('3c. Pixel scores (registration, for the eye pass; gates only through the floor)', pixelLines)
  if (maskLines.length) section('3b. Gap masks (painted out on both sides; the verifier checks each reason)', maskLines)

  const sweepLines = []
  if (captures.length) {
    run('sweep', join(OUT, 'sweep'))
    const rows = (f) => (existsSync(join(OUT, 'sweep', f)) ? readFileSync(join(OUT, 'sweep', f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
    const swept = rows('sweep.jsonl')
    if (!swept.length) sweepLines.push('the sweep recorded nothing (see the run above)')
    sweepLines.push(
      ...swept.flatMap((x) => x.f.map(([k, d]) => `${x.id} ${x.d}/${x.th}/${x.lg}: ${k} ${d}`)),
      ...rows('wide.jsonl').filter((x) => x.runs && x.runs.length).map((x) => `${x.id} ${x.d}: wide ${JSON.stringify(x.runs)}`),
      ...rows('glass.jsonl').flatMap((x) => x.shots.flatMap((s) => s.below.map((b) => `${x.id} ${x.d}/${x.th}: glass ${b.p10} < ${b.need} "${b.t}"`))),
      ...rows('voice.jsonl').filter((x) => x.hits.length).map((x) => `${x.id} ${x.d}/${x.th}/${x.lg}: voice ${x.hits.join(', ')}`),
    )
  }
  if (sweepLines.length) failures.push(`sweep: ${sweepLines.length}`)
  section('4. Sweep (machine checks on the built screens)', sweepLines)
}

const verdict = failures.length ? `FAIL (${failures.join('; ')})` : STATIC ? 'PASS (static checks only)' : 'PASS'
report.unshift(`# Design gate: ${verdict}`, '', `Screens: ${ids.join(', ') || 'none (--static)'}. Base: ${BASE} at ${mergeBase.slice(0, 9)}. HEAD: ${git('rev-parse', '--short=9', 'HEAD').trim()}.`, '')
writeFileSync(join(OUT, 'gate.md'), report.join('\n') + '\n')
console.log(`\nDesign gate: ${verdict}\nReport: ${join(OUT, 'gate.md')}${STATIC ? '' : `\nCapture pairs: ${join(OUT, 'parity')}`}`)
process.exit(failures.length ? 1 : 0)
