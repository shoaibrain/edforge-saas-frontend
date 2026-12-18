#!/usr/bin/env node
/**
 * Vitest on what a change can affect (verify:pr's vitest-affected step).
 *
 *   node scripts/vitest-affected.mjs [--base origin/main] [--full]
 *
 * The packages come from turbo's affected filter (`--filter=...[<base>]`: the
 * packages with a changed file and every package that depends on one), so a
 * change to a root file such as package.json selects no package. Each package
 * runs as its own `vitest run <dir>` with 2 workers and a 30 s test timeout,
 * so no single run holds the whole suite. Changed root files under scripts/
 * and test-utils/ run the tests that import them (`vitest related`). A change
 * to what every test runs through (vitest.config.ts, test-utils/setup.ts,
 * tsconfig.base.json) runs every package, as --full does.
 * Exit code 1 when any run fails.
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '')
const argv = process.argv.slice(2)
let base = 'origin/main'
let full = false
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--base') base = argv[++i]
  else if (argv[i] === '--full') full = true
  else {
    console.error(`vitest-affected: unknown argument ${argv[i]}`)
    process.exit(2)
  }
}

const VITEST = ['--maxWorkers=2', '--testTimeout=30000', '--passWithNoTests']
const GLOBAL = ['vitest.config.ts', 'test-utils/setup.ts', 'tsconfig.base.json']
const ROOT_DIRS = /^(scripts|test-utils)\/.+\.(ts|tsx|mjs|js)$/

const sh = (cmd, args) => spawnSync(cmd, args, { cwd: REPO, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
const turboLs = (filter) => {
  const r = sh('pnpm', ['turbo', 'ls', ...(filter ? [`--filter=${filter}`] : []), '--output=json'])
  if (r.status !== 0) throw new Error(`turbo ls failed: ${r.stderr}`)
  return JSON.parse(r.stdout.slice(r.stdout.indexOf('{'))).packages.items.map((p) => p.path).sort()
}

let packages
let related = []
if (full) packages = turboLs()
else {
  const diff = sh('git', ['diff', '--name-only', base])
  if (diff.status !== 0) {
    console.error(`vitest-affected: git diff against ${base} failed: ${diff.stderr}`)
    process.exit(2)
  }
  const untracked = sh('git', ['ls-files', '--others', '--exclude-standard']).stdout
  const changed = [...new Set(`${diff.stdout}\n${untracked}`.split('\n').filter(Boolean))]
  const global = changed.filter((f) => GLOBAL.includes(f))
  if (global.length) {
    console.log(`vitest-affected: ${global.join(', ')} changed; every package runs`)
    packages = turboLs()
    full = true
  } else {
    packages = turboLs(`...[${base}]`)
    related = changed.filter((f) => ROOT_DIRS.test(f) && existsSync(`${REPO}/${f}`))
  }
}
// Root tests are not in any package; --full runs their directories as well.
const runs = packages.map((dir) => ({ name: dir, args: ['vitest', 'run', `${dir}/`, ...VITEST] }))
if (full) runs.push({ name: 'scripts, test-utils', args: ['vitest', 'run', 'scripts/', 'test-utils/', ...VITEST] })
else if (related.length) runs.push({ name: `related to ${related.length} root file(s)`, args: ['vitest', 'related', '--run', ...related, ...VITEST] })

console.log(`vitest-affected: ${full ? 'full run' : `affected since ${base}`}: ${runs.length ? runs.map((r) => r.name).join(', ') : 'nothing to run'}`)
const failed = []
for (const r of runs) {
  const t = Date.now()
  console.log(`\nvitest-affected: ${r.name} ...`)
  const x = spawnSync('pnpm', r.args, { cwd: REPO, stdio: 'inherit' })
  const secs = Math.round((Date.now() - t) / 1000)
  console.log(`vitest-affected: ${r.name} ${x.status === 0 ? 'passed' : 'FAILED'} (${secs}s)`)
  if (x.status !== 0) failed.push(r.name)
}
if (failed.length) console.log(`\nvitest-affected: failed in ${failed.join(', ')}`)
process.exit(failed.length ? 1 : 0)
