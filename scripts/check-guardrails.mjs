#!/usr/bin/env node
/**
 * Guardrails pack (W0-5/W0-6): keeps the code from drifting off the locked
 * EdForge design. One entry point, `pnpm check:guardrails`.
 *
 *   copy/slop-tags              "Coming soon", "Beta", or a bare "Planned"/"Soon" tag in UI copy
 *   copy/no-ai                  the word "AI" in UI copy
 *   voice/honorifics            Namaste, नमस्कार, sir, madam, ji, dai, didi, Respected, आदरणीय, ज्यू, हजुर …
 *                               (port of design-review tools/matrix-sweep/voice.py)
 *   voice/roll                  "Roll" for attendance (roll numbers are exempt)
 *   voice/first-person          "we" / "our" in UI copy
 *   copy/welcome-banner         "Good morning", "Welcome back", "Welcome, {{name}}" (and Nepali forms)
 *   style/uppercase-microlabel  `uppercase` with `tracking-*` or tiny text (CSS: uppercase + letter-spacing)
 *   style/decorative-gradient   `bg-gradient-*` (and v4 `bg-linear-*` / radial / conic)
 *   style/looping-skeleton      `animate-pulse` / `animate-shimmer` / `v2-skeleton-pulse`: skeletons hold still (M-14, M-16)
 *   style/colour-literal        palette / white / black classes, `[#hex]`, `[rgb(1 2 3)]` and bare colour
 *                               strings outside packages/theme: colours come from theme tokens
 *   style/stat-tiles            StatCard/StatBand/StatStrip, or figure cards side by side / mapped
 *   style/boxed-card            a card (Card, or rounded + bordered + filled / shadowed block) inside a card
 *   style/second-filled-button  two primary/danger <Button>s that render together
 *   style/icon-in-tile-head     a lucide icon alone in a filled rounded tile beside a heading
 *   type/display-in-rows        Anek only in titles (T-1): a title or figure style, `ef-display` or
 *                               `var(--font-display)` on or inside a row, cell, field or button (JSX
 *                               and CSS). The parity sweep's display-font-in-row-or-control is the
 *                               same rule on the rendered page.
 *   style/tertiary-on-tertiary  text-tertiary on background-tertiary on one element (4.29:1 in light);
 *                               text on that fill is text-secondary
 *   deps/lucide-single-version  extra lucide-react versions in pnpm-lock.yaml
 *   deps/no-react-spring        react-spring imports and package.json declarations
 *   boundaries/cross-app-import a file in apps/<a>/ importing apps/<b>/src
 *   boundaries/country-branch   `=== 'NPL'` / `case 'NPL':` — branch on archetype
 *   boundaries/package-internals an import of another workspace package's internals
 *                               (`@edforge/<pkg>/src/...`), or a relative import that leaves its
 *                               own app or package: go through the package's entry points
 *   boundaries/package-imports-app a file in packages/ importing from apps/ (packages sit below apps)
 *   edfi/local-dto              an API shape (`*Response`, `*Dto`) declared in the frontend instead
 *                               of imported from @aibrains/shared-types
 *   ui/legacy-status-chip       a `<StatusBadge>` / `<StatusPill>` tag: draw status words with StatusWord (SK-1)
 *   privacy/person-data         in tests, fixtures, seeds, e2e and docs: an id-like run of 12+ digits, a
 *                               phone number or an email that is not an obvious invented value or on a
 *                               domain reserved for examples (patterns only; see matchers.mjs)
 *   dead-code/<issue type>      knip findings (report only; `pnpm check:dead` lists them)
 *
 * "UI copy" = English locale JSON (packages/i18n/src/locales/en) plus, in
 * apps/ and packages/ source, JSX text, string children, copy-named
 * attributes/properties (label, title, placeholder, description, …) and t()
 * defaults. Honorifics are also checked in the Nepali locale.
 *
 * Every count is ratcheted against scripts/guardrails/baseline.json: it fails
 * when a count rises and tells you to run `--update` when one falls (which
 * only ever lowers counts). A rule at 0 is therefore a hard rule.
 * Escape hatch for a reviewed exception in source: `// guardrail-allow <rule-id>: <reason>`
 * on the line or the line above.
 *
 * Flags: --update  lower the baseline to today's counts
 *        --verbose list every finding, not just the regressed rules'
 *        --no-knip skip the dead-code rules (fast local loop)
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { countCssDisplayInRows, countCssMicroLabels, findPersonData, isPersonDataScope, isReactSpringSpecifier, lockfileVersions } from './guardrails/matchers.mjs'
import { allowedLines, extractSpecifiers, parse, walk } from './guardrails/extract.mjs'
import { SOURCE_RULES, scanLocale, scanSource } from './guardrails/scan.mjs'
import { compare, formatReport, lowerBaseline } from './guardrails/ratchet.mjs'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const BASELINE = join(ROOT, 'scripts', 'guardrails', 'baseline.json')
const args = new Set(process.argv.slice(2))

const findings = {}
const add = (id, where, detail) => (findings[id] ??= []).push(`${where}  ${detail}`)
const ensure = (...ids) => ids.forEach((id) => (findings[id] ??= []))
const rel = (p) => relative(ROOT, p).split(sep).join('/')

const SOURCE = /\.(?:ts|tsx)$/
const srcRoots = ['apps', 'packages'].flatMap((top) =>
  readdirSync(join(ROOT, top)).map((name) => join(ROOT, top, name, 'src')).filter(existsSync),
)
const sourceFiles = srcRoots.flatMap((dir) => walk(dir, (f) => SOURCE.test(f) && !f.endsWith('.d.ts')))

ensure(...SOURCE_RULES, 'deps/lucide-single-version', 'boundaries/cross-app-import', 'boundaries/package-internals', 'boundaries/package-imports-app')

// ---- locale JSON ----
const LOCALES = join(ROOT, 'packages', 'i18n', 'src', 'locales')
for (const lang of readdirSync(LOCALES)) {
  for (const file of readdirSync(join(LOCALES, lang)).filter((n) => n.endsWith('.json'))) {
    const path = join(LOCALES, lang, file)
    for (const { id, key, detail } of scanLocale(lang, JSON.parse(readFileSync(path, 'utf8')))) add(id, `${rel(path)} ${key}`, detail)
  }
}

// ---- TS/TSX source ----
const appOf = (file) => {
  const m = rel(file).match(/^apps\/([^/]+)\//)
  return m ? m[1] : null
}
const APPS = readdirSync(join(ROOT, 'apps'))
const APP_PACKAGES = new Map(
  APPS.filter((a) => existsSync(join(ROOT, 'apps', a, 'package.json'))).map((a) => [
    JSON.parse(readFileSync(join(ROOT, 'apps', a, 'package.json'), 'utf8')).name,
    a,
  ]),
)

/** The app whose src/ a specifier lands in, or null. */
function targetApp(file, spec) {
  let abs = null
  if (spec.startsWith('.')) abs = resolve(dirname(file), spec)
  else if (spec.startsWith('@/')) abs = join(ROOT, 'apps', appOf(file) ?? '', 'src', spec.slice(2))
  else if (/^(?:\.\.\/)*apps\//.test(spec)) abs = join(ROOT, spec.replace(/^(?:\.\.\/)*/, ''))
  else {
    const m = spec.match(/^(@edforge\/[^/]+)\/src(?:\/|$)/)
    if (m && APP_PACKAGES.has(m[1])) return APP_PACKAGES.get(m[1])
    return null
  }
  const m = rel(abs).match(/^apps\/([^/]+)\/src(?:\/|$)/)
  return m ? m[1] : null
}

// Cross-app boundaries apply to every file in apps/, tests included.
const appFiles = APPS.flatMap((a) => walk(join(ROOT, 'apps', a), (f) => SOURCE.test(f) && !f.endsWith('.d.ts'), [], { includeTests: true }))
for (const file of appFiles) {
  const src = readFileSync(file, 'utf8')
  const allowed = allowedLines(src, 'boundaries/cross-app-import')
  const from = appOf(file)
  for (const { line, spec } of extractSpecifiers(parse(file, src))) {
    const to = targetApp(file, spec)
    if (to && to !== from && !allowed.has(line)) add('boundaries/cross-app-import', `${rel(file)}:${line}`, `${spec} (apps/${from} → apps/${to}/src)`)
  }
}

// Package boundaries: shipped files in apps/ and packages/ (tests may reach internals to mock them).
const unitOf = (p) => rel(p).match(/^((?:apps|packages)\/[^/]+)(?:\/|$)/)?.[1] ?? null
const unitFiles = ['apps', 'packages'].flatMap((top) =>
  readdirSync(join(ROOT, top)).flatMap((n) => walk(join(ROOT, top, n), (f) => SOURCE.test(f) && !f.endsWith('.d.ts'))),
)
for (const file of unitFiles) {
  const src = readFileSync(file, 'utf8')
  const unit = unitOf(file)
  const allowInternals = allowedLines(src, 'boundaries/package-internals')
  const allowApp = allowedLines(src, 'boundaries/package-imports-app')
  for (const { line, spec } of extractSpecifiers(parse(file, src))) {
    const internal = spec.match(/^(@edforge\/[^/]+)\/src(?:\/|$)/)
    if (internal && !APP_PACKAGES.has(internal[1]) && !allowInternals.has(line)) add('boundaries/package-internals', `${rel(file)}:${line}`, `${spec} — import from the package entry point`)
    let target = null
    if (spec.startsWith('.')) target = unitOf(resolve(dirname(file), spec))
    else if (/^(?:\.\.\/)*(?:apps|packages)\//.test(spec)) target = unitOf(join(ROOT, spec.replace(/^(?:\.\.\/)*/, '')))
    if (spec.startsWith('.') && target && target !== unit && !(target?.startsWith('apps/') && unit?.startsWith('apps/')) && !allowInternals.has(line)) add('boundaries/package-internals', `${rel(file)}:${line}`, `${spec} leaves ${unit} — import through the package name`)
    if (unit?.startsWith('packages/') && (target?.startsWith('apps/') || /^@\//.test(spec) || (internal && APP_PACKAGES.has(internal[1]))) && !allowApp.has(line)) add('boundaries/package-imports-app', `${rel(file)}:${line}`, `${spec} — packages must not depend on apps`)
  }
}

for (const file of sourceFiles) {
  for (const { id, line, detail } of scanSource(rel(file), readFileSync(file, 'utf8'))) add(id, `${rel(file)}:${line}`, detail)
}

// ---- CSS micro-labels and the display face in rows ----
for (const dir of srcRoots) {
  for (const file of walk(dir, (f) => f.endsWith('.css'))) {
    const css = readFileSync(file, 'utf8')
    const n = countCssMicroLabels(css)
    for (let i = 0; i < n; i++) add('style/uppercase-microlabel', rel(file), 'text-transform: uppercase + letter-spacing')
    const d = countCssDisplayInRows(css)
    for (let i = 0; i < d; i++) add('type/display-in-rows', rel(file), 'font-family: var(--font-display) on a row, cell, field or button')
  }
}

// ---- invented people only, in every tracked test, fixture, seed and doc ----
ensure('privacy/person-data')
const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(isPersonDataScope)
for (const path of tracked) {
  let text
  try {
    text = readFileSync(join(ROOT, path), 'utf8')
  } catch {
    continue
  }
  const allowed = allowedLines(text, 'privacy/person-data')
  text.split('\n').forEach((line, i) => {
    if (allowed.has(i + 1)) return
    for (const detail of findPersonData(line)) add('privacy/person-data', `${path}:${i + 1}`, detail)
  })
}

// ---- dependencies ----
const lockfile = readFileSync(join(ROOT, 'pnpm-lock.yaml'), 'utf8')
const lucide = lockfileVersions(lockfile, 'lucide-react')
for (const v of lucide.slice(1)) add('deps/lucide-single-version', 'pnpm-lock.yaml', `lucide-react@${v} (also ${lucide.filter((x) => x !== v).join(', ')}) — align every package.json on one version`)

const manifests = [join(ROOT, 'package.json'), ...['apps', 'packages'].flatMap((top) => readdirSync(join(ROOT, top)).map((n) => join(ROOT, top, n, 'package.json')))].filter(existsSync)
for (const path of manifests) {
  const pkg = JSON.parse(readFileSync(path, 'utf8'))
  for (const field of ['dependencies', 'devDependencies', 'peerDependencies']) {
    for (const name of Object.keys(pkg[field] ?? {})) {
      if (isReactSpringSpecifier(name)) add('deps/no-react-spring', rel(path), `${field}.${name}`)
    }
  }
}

// ---- dead code (knip, report mode) ----
if (!args.has('--no-knip')) {
  let report
  try {
    report = execFileSync(join(ROOT, 'node_modules', '.bin', 'knip'), ['--reporter', 'json', '--no-progress', '--no-exit-code'], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'inherit'],
    })
  } catch (err) {
    console.error('knip failed to run:', err.message)
    process.exit(2)
  }
  for (const issue of JSON.parse(report).issues) {
    for (const [type, value] of Object.entries(issue)) {
      if (type === 'file' || type === 'owners') continue
      const items = Array.isArray(value) ? value : value && typeof value === 'object' ? Object.values(value).flat() : []
      ensure(`dead-code/${type}`)
      for (const item of items) add(`dead-code/${type}`, issue.file, item?.name ?? (Array.isArray(item) ? item.map((x) => x.name).join(', ') : ''))
    }
  }
}

// ---- ratchet ----
const current = Object.fromEntries(Object.entries(findings).map(([id, list]) => [id, list.length]))
const baseline = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')).counts ?? {} : {}
// With --no-knip the dead-code rules were not measured: keep their baseline as-is.
if (args.has('--no-knip')) for (const id of Object.keys(baseline)) if (id.startsWith('dead-code/')) current[id] = baseline[id]

if (args.has('--update')) {
  const counts = lowerBaseline(baseline, current)
  const doc = {
    $comment: 'Guardrail ratchet (scripts/check-guardrails.mjs). Counts may only go down: `pnpm check:guardrails --update` lowers them and never raises one.',
    counts,
  }
  writeFileSync(BASELINE, JSON.stringify(doc, null, 2) + '\n')
  const raised = Object.keys(current).filter((id) => current[id] > (counts[id] ?? 0))
  console.log(`Baseline written to ${rel(BASELINE)}.`)
  if (raised.length) console.error(`Not raised (still failing): ${raised.join(', ')}`)
}

const result = compare(args.has('--update') ? lowerBaseline(baseline, current) : baseline, current)
console.log(`Guardrails ratchet (${rel(BASELINE)})\n`)
console.log(formatReport(result, { findings, limit: args.has('--verbose') ? Infinity : 25 }))
if (args.has('--verbose')) {
  for (const [id, list] of Object.entries(findings)) {
    if (!list.length || result.regressions.some((r) => r.id === id)) continue
    console.log(`\n${id} (${list.length})`)
    for (const f of list) console.log(`   ${f}`)
  }
}
if (!result.ok) process.exit(1)
console.log('\n✓ guardrails: no count went up.')
