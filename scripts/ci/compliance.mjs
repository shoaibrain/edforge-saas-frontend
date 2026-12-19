#!/usr/bin/env node
/**
 * Compliance checks for the production gate (Gate 3).
 *
 *   node scripts/ci/compliance.mjs [--base origin/main] [--skip audit,licences]
 *
 *   artifacts   no signed-in browser states, MCP captures or test results are tracked
 *   secrets     no live-looking secret in any tracked file (AWS keys, GitHub tokens, private keys,
 *               Slack/Stripe/Google keys); a reviewed fake takes `secret-scan-allow` on its line
 *   headers     the security headers in vercel.json (CSP, frame, sniffing, referrer, permissions)
 *               equal scripts/ci/security-headers.json; a change updates that file in the same PR,
 *               so the diff shows a reviewer exactly what moved
 *   audit       `pnpm audit --prod`: fails on a critical advisory in a production dependency
 *               unless scripts/ci/audit-exceptions.json covers it with a reason and an end date
 *               (high and below are reported). Never `audit fix --force`.
 *   licences    every production dependency's licence is on the allowlist below
 * Exit 1 when any check fails.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '')
const argv = process.argv.slice(2)
const skip = new Set((argv.includes('--skip') ? argv[argv.indexOf('--skip') + 1] : '').split(',').filter(Boolean))
const failures = []
const out = (title, lines) => {
  console.log(`\n── ${title}\n${lines.length ? lines.join('\n') : 'pass'}`)
}
const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(Boolean)

// ── artifacts ──
{
  const bad = tracked.filter((f) => /^e2e\/(\.auth|\.mcp-artifacts|test-results|playwright-report)\//.test(f) || (/(^|\/)\.env(\.[a-z]+)?$/.test(f) && !/\.(example|sample|template)$/.test(f)))
  if (bad.length) failures.push('artifacts')
  out('artifacts (auth states, captures, env files)', bad)
}

// ── secrets ──
const SECRET = [
  ['aws-access-key', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['github-token', /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})\b/],
  ['private-key', /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/],
  ['slack-token', /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/],
  ['stripe-live-key', /\b(?:sk|rk)_live_[A-Za-z0-9]{16,}\b/],
  ['google-api-key', /\bAIza[0-9A-Za-z_-]{35}\b/],
]
{
  const hits = []
  for (const f of tracked) {
    if (/\.(png|jpe?g|gif|webp|ico|woff2?|ttf|otf|pdf|zip|gz|lock)$/.test(f) || f === 'pnpm-lock.yaml') continue
    let text
    try {
      text = readFileSync(`${ROOT}/${f}`, 'utf8')
    } catch {
      continue
    }
    text.split('\n').forEach((line, i) => {
      if (line.includes('secret-scan-allow')) return
      for (const [id, rx] of SECRET) if (rx.test(line)) hits.push(`${f}:${i + 1}  ${id}`)
    })
  }
  if (hits.length) failures.push('secrets')
  out('secrets', hits)
}

// ── headers ──
{
  const SNAP = `${ROOT}/scripts/ci/security-headers.json`
  const vercel = JSON.parse(readFileSync(`${ROOT}/vercel.json`, 'utf8'))
  const now = Object.fromEntries((vercel.routes ?? []).filter((r) => r.headers && Object.keys(r.headers).some((h) => /security|frame|content-type-options|referrer|permissions/i.test(h))).map((r) => [r.src, r.headers]))
  if (argv.includes('--update-headers')) writeFileSync(SNAP, JSON.stringify(now, null, 2) + '\n')
  const want = JSON.parse(readFileSync(SNAP, 'utf8'))
  const lines = []
  for (const src of new Set([...Object.keys(want), ...Object.keys(now)])) {
    for (const h of new Set([...Object.keys(want[src] ?? {}), ...Object.keys(now[src] ?? {})])) {
      if ((want[src] ?? {})[h] !== (now[src] ?? {})[h]) lines.push(`${src} ${h}: reviewed "${(want[src] ?? {})[h] ?? '(none)'}", vercel.json "${(now[src] ?? {})[h] ?? '(none)'}"`)
    }
  }
  if (lines.length) {
    failures.push('headers')
    lines.push('', 'A header changed. If it is meant to, run `node scripts/ci/compliance.mjs --update-headers` and commit scripts/ci/security-headers.json so the change is reviewed.')
  }
  out('security headers (vercel.json vs scripts/ci/security-headers.json)', lines)
}

// ── audit ──
if (!skip.has('audit')) {
  const r = spawnSync('pnpm', ['audit', '--prod', '--json'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  const lines = []
  let report = null
  try {
    report = JSON.parse(r.stdout)
  } catch {
    lines.push(`pnpm audit gave no report (exit ${r.status}): ${(r.stderr || r.stdout).trim().slice(0, 300)}`)
    failures.push('audit')
  }
  if (report) {
    const v = report.metadata?.vulnerabilities ?? {}
    lines.push(`production dependencies: critical ${v.critical ?? 0}, high ${v.high ?? 0}, moderate ${v.moderate ?? 0}, low ${v.low ?? 0}`)
    const today = new Date().toISOString().slice(0, 10)
    const excepted = new Map(JSON.parse(readFileSync(`${ROOT}/scripts/ci/audit-exceptions.json`, 'utf8')).exceptions.filter((e) => e.until >= today).map((e) => [e.advisory, e]))
    let blocking = 0
    for (const a of Object.values(report.advisories ?? {})) {
      if (!['critical', 'high'].includes(a.severity)) continue
      const id = String(a.github_advisory_id ?? a.url ?? '').split('/').pop()
      const ex = a.severity === 'critical' ? excepted.get(id) : null
      if (a.severity === 'critical' && !ex) blocking++
      lines.push(`  ${a.severity}${ex ? ` (reviewed exception until ${ex.until})` : ''} ${a.module_name}: ${a.title} (${a.url})`)
    }
    if (blocking) {
      failures.push('audit')
      lines.push('', `${blocking} critical advisory not covered by scripts/ci/audit-exceptions.json: upgrade the dependency (never \`audit fix --force\`).`)
    }
  }
  out('dependency audit (production, report; critical fails)', lines)
}

// ── licences ──
const ALLOWED = /^(MIT|MIT-0|ISC|0BSD|BSD-2-Clause|BSD-3-Clause|Apache-2\.0|CC0-1\.0|CC-BY-4\.0|Unlicense|BlueOak-1\.0\.0|Python-2\.0|MPL-2\.0|OFL-1\.1|WTFPL|Zlib)$/
if (!skip.has('licences')) {
  const r = spawnSync('pnpm', ['licenses', 'list', '--prod', '--json'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  const lines = []
  let list = null
  try {
    list = JSON.parse(r.stdout)
  } catch {
    lines.push(`pnpm licenses gave no list (exit ${r.status}): ${(r.stderr || r.stdout).trim().slice(0, 300)}`)
    failures.push('licences')
  }
  if (list) {
    for (const [licence, pkgs] of Object.entries(list)) {
      // "A OR B": one allowed term is enough; "A AND B": every term must be allowed.
      const ok = licence.replace(/[()]/g, '').split(/\s+OR\s+/).some((alt) => alt.split(/\s+AND\s+/).every((l) => ALLOWED.test(l.trim())))
      if (!ok) for (const p of pkgs) if (!p.name.startsWith('@edforge/')) lines.push(`${p.name}@${(p.versions ?? [p.version]).join(',')}: ${licence}`)
    }
    if (lines.length) failures.push('licences')
  }
  out('licences (production dependencies)', lines)
}

console.log(`\ncompliance: ${failures.length ? `FAIL (${[...new Set(failures)].join(', ')})` : 'pass'}`)
process.exit(failures.length ? 1 : 0)
