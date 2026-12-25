#!/usr/bin/env node
/**
 * Bundle and chunk budget (S14-07, #966).
 *
 * Reads a built output directory (default `output`, as scripts/build-deploy.sh
 * writes it), gzips every JS chunk and checks these numbers against
 * scripts/bundle-budget.json:
 *
 *   - totalGzipKB   all JS, gzipped: printed, never fails (what a page downloads
 *                   is capped by e2e/tests/page-weight.spec.ts)
 *   - largestGzipKB the largest single chunk, gzipped
 *   - over150       chunks over 150 KB gzipped
 *   - named         chunks named on purpose (webpackChunkName), each with its
 *                   own cap and left out of largestGzipKB and over150
 *                   (scripts/bundle-budget-check.mjs)
 *
 * Chunk file names are build ids, not stable across builds, so the budget
 * holds these aggregates rather than per-file sizes. A new chunk over 150 KB
 * raises `over150` and fails unless the budget is raised with a reason in
 * the same commit. The budget only goes down.
 *
 *   node scripts/check-bundle-budget.mjs [dir]           check
 *   node scripts/check-bundle-budget.mjs [dir] --write   record this build (lower only)
 *   node scripts/check-bundle-budget.mjs [dir] --write --force   record a raise
 *                                       (say why in `notes`, in the same commit)
 *   node scripts/check-bundle-budget.mjs [dir] --json    print the numbers
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { LIMIT_KB, measure, overBudget } from './bundle-budget-check.mjs'

const BUDGET_FILE = fileURLToPath(new URL('./bundle-budget.json', import.meta.url))
const args = process.argv.slice(2)
const dir = args.find((a) => !a.startsWith('--')) ?? 'output'

function* jsFiles(root) {
  for (const name of readdirSync(root)) {
    const p = join(root, name)
    if (statSync(p).isDirectory()) yield* jsFiles(p)
    else if (p.endsWith('.js')) yield p
  }
}

const kb = (n) => Math.round((n / 1024) * 10) / 10
const chunks = [...jsFiles(dir)]
  .map((p) => ({ file: relative(dir, p), gzipKB: kb(gzipSync(readFileSync(p), { level: 9 }).length) }))
  .sort((a, b) => b.gzipKB - a.gzipKB)

if (chunks.length === 0) {
  console.error(`No JS under ${dir}: build first (scripts/build-deploy.sh).`)
  process.exit(1)
}

const stored = JSON.parse(readFileSync(BUDGET_FILE, 'utf8'))
const measured = measure(chunks, stored.named)

if (args.includes('--json')) {
  console.log(JSON.stringify({ ...measured, top: chunks.slice(0, 10) }, null, 2))
  process.exit(0)
}

console.log(`Bundle (${dir}): ${measured.chunks} JS chunks, ${measured.totalGzipKB} KB gzipped`)
console.log(`Largest: ${chunks.slice(0, 8).map((c) => `${c.file} ${c.gzipKB} KB`).join(', ')}`)
console.log(`Over ${LIMIT_KB} KB gzipped: ${measured.over150}`)
for (const [name, m] of Object.entries(measured.named)) console.log(`Named chunk ${name}: ${m.gzipKB} KB (cap ${stored.named[name].maxGzipKB} KB)`)

if (args.includes('--write')) {
  const { chunks: _n, named: _m, ...budget } = measured
  // Notes say why a number is what it is (a chunk over 150 KB needs one); they stay across writes.
  let previous
  try {
    previous = JSON.parse(readFileSync(BUDGET_FILE, 'utf8'))
  } catch {
    previous = undefined
  }
  const notes = previous?.notes
  const namedRules = previous?.named
  // The budget only goes down: writing a higher number takes --force (R8).
  const raised = previous
    ? ['largestGzipKB', 'over150'].filter((key) => budget[key] > previous[key]).map((key) => `${key} ${previous[key]} → ${budget[key]}`)
    : []
  if (raised.length && !args.includes('--force')) {
    console.error(`Not written: this build would raise the budget (it only goes down):\n  ${raised.join('\n  ')}\nPass --force to raise it, with the reason in "notes".`)
    process.exit(1)
  }
  writeFileSync(BUDGET_FILE, `${JSON.stringify({ ...budget, ...(namedRules ? { named: namedRules } : {}), ...(notes ? { notes } : {}) }, null, 2)}\n`)
  console.log(`Wrote ${relative(process.cwd(), BUDGET_FILE)}`)
  process.exit(0)
}

// A little headroom on the sizes, for minifier and hash noise between builds; none on the counts or the named caps.
const over = overBudget(measured, stored)
if (over.length) {
  console.error(`Over the bundle budget (scripts/bundle-budget.json only goes down):\n  ${over.join('\n  ')}`)
  process.exit(1)
}
console.log('Within the bundle budget.')
