#!/usr/bin/env node
/**
 * The must-never-break set (scripts/ci/must-never-break.json): money, grading, roles and
 * privacy, Ed-Fi, dates. Every gate runs it in full.
 *
 *   node scripts/ci/must-never-break.mjs            check each group still matches at least `min` test files, then run them
 *   node scripts/ci/must-never-break.mjs --list     print the files, run nothing
 *   node scripts/ci/must-never-break.mjs --update   raise each group's `min` to today's count (never lowers one)
 */
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '')
const FILE = `${ROOT}/scripts/ci/must-never-break.json`
const args = new Set(process.argv.slice(2))
const doc = JSON.parse(readFileSync(FILE, 'utf8'))
const TEST = /\.test\.[cm]?[jt]sx?$/

const files = {}
const short = []
for (const [name, g] of Object.entries(doc.groups)) {
  const r = spawnSync('git', ['ls-files', '--', ...g.paths.map((p) => `:(glob)${p}`)], { cwd: ROOT, encoding: 'utf8' })
  if (r.status !== 0) {
    console.error(r.stderr)
    process.exit(2)
  }
  files[name] = r.stdout.split('\n').filter((f) => TEST.test(f))
  if (files[name].length < g.min) short.push(`${name}: ${files[name].length} test files, at least ${g.min} expected (${g.why})`)
  if (!files[name].length) short.push(`${name}: matches no test file`)
}

if (args.has('--update')) {
  for (const [name, g] of Object.entries(doc.groups)) g.min = Math.max(g.min, files[name].length)
  writeFileSync(FILE, JSON.stringify(doc, null, 2) + '\n')
}
for (const [name, list] of Object.entries(files)) console.log(`must-never-break ${name}: ${list.length} test files (min ${doc.groups[name].min})`)
if (args.has('--list')) {
  for (const list of Object.values(files)) for (const f of list) console.log(`  ${f}`)
  process.exit(short.length ? 1 : 0)
}
if (short.length && !args.has('--update')) {
  console.error(`\nmust-never-break: a group lost tests. Restore them, or lower its min in the same PR with the reason:\n  ${short.join('\n  ')}`)
  process.exit(1)
}
if (args.has('--update')) process.exit(0)

const all = [...new Set(Object.values(files).flat())]
const run = spawnSync('pnpm', ['exec', 'vitest', 'run', ...all, '--maxWorkers=4', '--testTimeout=30000'], { cwd: ROOT, stdio: 'inherit' })
process.exit(run.status ?? 1)
