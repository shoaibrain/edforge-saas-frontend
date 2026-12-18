#!/usr/bin/env node
/**
 * One-command PR verifier (W0-10).
 *
 *   pnpm verify:pr [--base origin/main] [--known-failing <file>] [--out <file>] [--skip a,b] [--no-base-check] [--full]
 *   pnpm verify:pr path/to/summary.md          (a bare argument is the output file)
 *
 * Runs, in order: install, typecheck, lint, lint:scripts, guardrails, tokens, icons,
 * shared-types pin, vitest (scripts/vitest-affected.mjs: per package turbo's
 * affected filter selects, 2 workers, 30 s test timeout; --full runs every package),
 * build, bundle budget, no-mocks-in-bundle, design coverage. Prints a markdown
 * summary table (paste it as a PR comment) to stdout and writes it to --out.
 *
 * Each step ends as:
 *   pass          exit 0
 *   fail          non-zero here and zero on the base (or the base was not checked)
 *   pre-existing  non-zero here and non-zero on the base, or listed in --known-failing
 *   unknown       non-zero here, and the base build a check needs is itself broken
 *   skipped       not run (--skip, or the build it needs failed)
 * The base is checked by running the failing command in a throwaway detached
 * worktree of the base ref (installed with --frozen-lockfile), removed at the end.
 * Exit code is 1 when any step is `fail` or `unknown`.
 *
 * --known-failing: one step id per line (ids below), `#` comments allowed.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '')

const argv = process.argv.slice(2)
const opt = { base: 'origin/main', known: null, out: null, skip: new Set(), baseCheck: true, full: false }
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]
  if (a === '--base') opt.base = argv[++i]
  else if (a === '--known-failing') opt.known = argv[++i]
  else if (a === '--out') opt.out = argv[++i]
  else if (a === '--skip') argv[++i].split(',').forEach((s) => opt.skip.add(s))
  else if (a === '--no-base-check') opt.baseCheck = false
  else if (a === '--full') opt.full = true
  else if (!a.startsWith('--') && !opt.out) opt.out = a
  else {
    console.error(`verify-pr: unknown argument ${a}`)
    process.exit(2)
  }
}

const git = (args, cwd = REPO) => spawnSync('git', args, { cwd, encoding: 'utf8' })
const refOk = (r) => git(['rev-parse', '--verify', '--quiet', `${r}^{commit}`]).status === 0
let base = opt.base
const baseNote = []
if (!refOk(base)) {
  const fb = ['main', 'HEAD~1'].find(refOk)
  baseNote.push(`base ${base} not found; using ${fb ?? 'none'}`)
  base = fb ?? null
}
const baseSha = base ? git(['rev-parse', '--short', base]).stdout.trim() : null

const known = new Set(
  opt.known && existsSync(opt.known)
    ? readFileSync(opt.known, 'utf8').split('\n').map((l) => l.replace(/#.*/, '').trim()).filter(Boolean)
    : [],
)

const STUB = { VITE_API_URL: 'http://stub' }
const DIST = 'apps/shell/dist'
// needsBuild: the step reads the built output, so a base check builds the base first.
const STEPS = [
  { id: 'install', cmd: 'pnpm install --frozen-lockfile', base: false },
  { id: 'typecheck', cmd: 'pnpm turbo typecheck' },
  { id: 'lint', cmd: 'pnpm turbo lint' },
  { id: 'lint-scripts', cmd: 'pnpm lint:scripts --quiet' },
  { id: 'guardrails', cmd: 'pnpm check:guardrails' },
  { id: 'tokens', cmd: 'pnpm check:tokens' },
  { id: 'icons', cmd: 'pnpm check:icons' },
  { id: 'shared-types-pin', cmd: 'pnpm lint:shared-types-pin' },
  { id: 'vitest-affected', cmd: () => `node scripts/vitest-affected.mjs ${opt.full ? '--full' : `--base ${base}`}`, base: false },
  // A turbo cache restore leaves chunks from earlier builds beside the new ones, so the bundle checks fail on stale files: start from an empty dist.
  { id: 'build', cmd: `rm -rf ${DIST} && pnpm build`, env: STUB },
  { id: 'bundle-budget', cmd: `node scripts/check-bundle-budget.mjs ${DIST}`, needsBuild: true },
  { id: 'no-mocks-in-bundle', cmd: `node scripts/check-no-mocks-in-bundle.mjs ${DIST}`, needsBuild: true },
  { id: 'design-coverage', cmd: 'pnpm design:coverage --check' },
]

const run = (cmd, cwd, env = {}) => {
  const t = Date.now()
  const r = spawnSync('bash', ['-c', cmd], {
    cwd,
    env: { ...process.env, ...env, CI: process.env.CI ?? '1' },
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    timeout: 30 * 60 * 1000,
  })
  return { code: r.status ?? 1, out: `${r.stdout ?? ''}${r.stderr ?? ''}`, secs: Math.round((Date.now() - t) / 1000) }
}

// ── Base worktree (lazy) ─────────────────────────────────────────────────────
let baseTree = null
let baseBuilt = null
const ensureBaseTree = () => {
  if (baseTree !== null) return baseTree
  baseTree = false
  if (!base) return false
  const dir = join(mkdtempSync(join(tmpdir(), 'verify-pr-base-')), 'wt')
  if (git(['worktree', 'add', '--detach', dir, base]).status !== 0) return false
  if (run('pnpm install --frozen-lockfile --prefer-offline', dir).code !== 0) {
    git(['worktree', 'remove', '--force', dir])
    return false
  }
  baseTree = dir
  return dir
}
const ensureBaseBuild = (dir) => {
  if (baseBuilt === null) {
    rmSync(join(dir, DIST), { recursive: true, force: true })
    baseBuilt = run('pnpm build', dir, STUB).code === 0
  }
  return baseBuilt
}
const failsOnBase = (step, cmd) => {
  if (!opt.baseCheck || step.base === false) return 'no'
  const dir = ensureBaseTree()
  if (!dir) return 'no'
  if (step.needsBuild && !ensureBaseBuild(dir)) return 'unknown'
  return run(cmd, dir, step.env).code !== 0 ? 'yes' : 'no'
}

// ── Run ──────────────────────────────────────────────────────────────────────
const results = []
let buildFailed = false
for (const step of STEPS) {
  const cmd = typeof step.cmd === 'function' ? step.cmd() : step.cmd
  let r
  if (opt.skip.has(step.id)) r = { status: 'skipped', note: '--skip', secs: 0 }
  else if (step.needsBuild && buildFailed) r = { status: 'skipped', note: 'build failed', secs: 0 }
  else if (step.id === 'vitest-affected' && !base && !opt.full) r = { status: 'skipped', note: 'no base ref', secs: 0 }
  else {
    process.stderr.write(`verify-pr: ${step.id} ...\n`)
    const x = run(cmd, REPO, step.env)
    if (x.code === 0) r = { status: 'pass', secs: x.secs }
    else if (known.has(step.id)) r = { status: 'pre-existing', note: 'known-failing list', secs: x.secs, out: x.out }
    else {
      const onBase = failsOnBase(step, cmd)
      if (onBase === 'yes') r = { status: 'pre-existing', note: `also fails on ${baseSha}`, secs: x.secs, out: x.out }
      else if (onBase === 'unknown') r = { status: 'unknown', note: 'base build broken (unknown)', secs: x.secs, out: x.out }
      else r = { status: 'fail', secs: x.secs, out: x.out }
    }
    process.stderr.write(`verify-pr: ${step.id} ${r.status} (${x.secs}s)\n`)
    if (step.id === 'build' && r.status !== 'pass') buildFailed = true
  }
  results.push({ id: step.id, cmd, ...r })
}
if (typeof baseTree === 'string') git(['worktree', 'remove', '--force', baseTree])

// ── Report ───────────────────────────────────────────────────────────────────
const mark = { pass: 'pass', fail: 'FAIL', unknown: 'UNKNOWN', 'pre-existing': 'pre-existing', skipped: 'skipped' }
const head = git(['rev-parse', '--short', 'HEAD']).stdout.trim()
const branch = git(['branch', '--show-current']).stdout.trim()
const failed = results.filter((r) => r.status === 'fail' || r.status === 'unknown')
const md = [
  `## verify:pr ${failed.length ? 'FAILED' : 'passed'}`,
  '',
  `Branch \`${branch}\` at \`${head}\`, base \`${base ?? 'none'}\`${baseSha ? ` (\`${baseSha}\`)` : ''}.${baseNote.length ? ' ' + baseNote.join('; ') + '.' : ''}`,
  '',
  '| Step | Result | Time | Command |',
  '| --- | --- | --- | --- |',
  ...results.map((r) => `| ${r.id} | ${mark[r.status]}${r.note ? ` (${r.note})` : ''} | ${r.secs}s | \`${r.cmd}\` |`),
  '',
]
for (const r of results.filter((x) => x.status !== 'pass' && x.status !== 'skipped')) {
  const tail = (r.out ?? '').trim().split('\n').slice(-30).join('\n')
  md.push(`<details><summary>${r.id}: ${r.status}</summary>`, '', '```', tail, '```', '', '</details>', '')
}
const text = md.join('\n')
console.log(text)
if (opt.out) writeFileSync(opt.out, text + '\n')
process.exit(failed.length ? 1 : 0)
