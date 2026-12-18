#!/usr/bin/env node
/**
 * HIG ratchet (#717 spec §3.0, §6.3).
 *
 * Counts, per wave scope, the patterns the phone redesign burns down:
 *   crayon         inline `crayon-*` colour references
 *   palette        Tailwind palette classes (`bg-emerald-500`, `text-amber-700`, …)
 *   hex            arbitrary hex classes (`[#1d9e75]`)
 *   accentProps    `accent="…"` / `hue="…"` module-colour arguments
 *   tableFiles     files that render a raw `<table>`
 *   overlays       `<Modal>` / `<Drawer>` opened without `presentation=`
 *   headlessDialog `Dialog` imported straight from `@headlessui/react`
 *   retiredTokens  uses of tokens the design language retired (crayon-*, sky-*,
 *                  accent-*, elevation-*, action-primary-*, mint, shell-page-bg);
 *                  packages/theme keeps them as aliases until FS-21
 *
 * A scope may list `metrics` to count only those; otherwise it counts every
 * metric except retiredTokens, which scripts/hig-ratchet/retired-tokens.json
 * counts across all apps and packages.
 *
 * `pnpm check:hig` fails when any count goes UP from its baseline in
 * scripts/hig-ratchet/<scope>.json. `pnpm check:hig --update` rewrites the
 * baselines to today's counts; a wave commits its own file only, lower.
 */
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const DIR = join(ROOT, 'scripts', 'hig-ratchet')
const UPDATE = process.argv.includes('--update')

const PALETTE =
  /\b(?:bg|text|border|ring|fill|stroke|from|via|to|outline|divide|accent|decoration|shadow|placeholder)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g
const CRAYON = /crayon-[a-z]+/g
const HEX = /\[#[0-9a-fA-F]{3,8}\]/g
const ACCENT = /\b(?:accent|hue)=["'](?:teal|violet|gold|orange|blue|red|green|purple)["']/g
const RETIRED =
  /\bcrayon-[a-z]+|\bsky-(?:morning|afternoon|evening|night)\b|\baccent-(?:academics|finance|attendance|enrollment|coral|reports|settings)\b|\belevation-(?:flat|raised|overlay|modal|popover)\b|\baction-primary-(?:bg|fg)\b|--mint\b|--shell-page-bg\b/g
const DEFAULT_METRICS = ['crayon', 'palette', 'hex', 'accentProps', 'tableFiles', 'overlays', 'headlessDialog']
const HEADLESS_DIALOG = /import\s*(?:type\s*)?\{[^}]*\bDialog\b[^}]*\}\s*from\s*['"]@headlessui\/react['"]/g

/** Opening `<Modal …>` / `<Drawer …>` tags without a `presentation` prop. Brace-aware, so `=>` inside props does not end the tag. */
function countUnopenedOverlays(src) {
  let count = 0
  const re = /<(Modal|Drawer)\b/g
  let m
  while ((m = re.exec(src))) {
    let depth = 0
    let end = m.index + m[0].length
    for (; end < src.length; end++) {
      const ch = src[end]
      if (ch === '{') depth++
      else if (ch === '}') depth--
      else if (ch === '>' && depth === 0) break
    }
    if (!/\bpresentation\s*=/.test(src.slice(m.index, end))) count++
  }
  return count
}

function walk(path, out) {
  if (!existsSync(path)) return
  const stat = statSync(path)
  if (stat.isFile()) {
    if (/\.(tsx?|css)$/.test(path) && !/\.(test|spec|stories)\./.test(path)) out.push(path)
    return
  }
  for (const name of readdirSync(path)) {
    if (name === 'node_modules' || name === '__tests__' || name === 'dist') continue
    walk(join(path, name), out)
  }
}

function filesFor(scope) {
  const files = []
  for (const glob of scope.paths) walk(join(ROOT, glob), files)
  const excluded = (scope.exclude ?? []).map((p) => join(ROOT, p))
  return files.filter((f) => !excluded.some((x) => f === x || f.startsWith(x + '/')))
}

function measure(scope) {
  const counts = { crayon: 0, palette: 0, hex: 0, accentProps: 0, tableFiles: 0, overlays: 0, headlessDialog: 0, retiredTokens: 0 }
  for (const file of filesFor(scope)) {
    const src = readFileSync(file, 'utf8')
    counts.crayon += (src.match(CRAYON) ?? []).length
    counts.palette += (src.match(PALETTE) ?? []).length
    counts.hex += (src.match(HEX) ?? []).length
    counts.accentProps += (src.match(ACCENT) ?? []).length
    if (/<table\b/.test(src)) counts.tableFiles += 1
    if (file.endsWith('x')) counts.overlays += countUnopenedOverlays(src)
    counts.headlessDialog += (src.match(HEADLESS_DIALOG) ?? []).length
    counts.retiredTokens += (src.match(RETIRED) ?? []).length
  }
  return Object.fromEntries((scope.metrics ?? DEFAULT_METRICS).map((metric) => [metric, counts[metric]]))
}

const scopes = readdirSync(DIR)
  .filter((n) => n.endsWith('.json'))
  .sort()
  .map((name) => ({ name, path: join(DIR, name), ...JSON.parse(readFileSync(join(DIR, name), 'utf8')) }))

let failed = false
const rows = []
for (const scope of scopes) {
  const now = measure(scope)
  if (UPDATE) {
    const { name: _n, path, ...rest } = scope
    writeFileSync(path, JSON.stringify({ ...rest, counts: now }, null, 2) + '\n')
  }
  for (const [metric, value] of Object.entries(now)) {
    const base = scope.counts?.[metric] ?? 0
    const status = UPDATE ? 'set' : value > base ? 'UP' : value < base ? 'down' : '='
    if (!UPDATE && value > base) failed = true
    rows.push(`${scope.scope.padEnd(14)} ${metric.padEnd(15)} ${String(base).padStart(5)} → ${String(value).padStart(5)}  ${status}`)
  }
}

console.log(`HIG ratchet (${relative(ROOT, DIR)})\nscope          metric          base    now`)
console.log(rows.join('\n'))
if (failed) {
  console.error('\nA count went up. Use tokens, shared primitives and sheet presentation instead (spec §4), or lower the count.')
  process.exit(1)
}
if (UPDATE) console.log('\nBaselines rewritten. Commit only your own scope file, and only lower counts.')
