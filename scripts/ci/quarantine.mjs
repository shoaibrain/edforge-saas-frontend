#!/usr/bin/env node
/**
 * The quarantine list (scripts/ci/quarantine.json).
 *
 *   --vitest-exclude          `--exclude <file>` arguments for the blocking vitest run
 *   --vitest-files            the quarantined vitest files (for the non-blocking run)
 *   --playwright-grep-invert  one regex of the quarantined Playwright titles (empty when none).
 *                             A title is matched whole (only @tags may follow it), so holding one
 *                             test never holds another whose title merely starts the same way.
 *   --check [--tier pr|uat|release]
 *                             every entry is complete: reason, detail, owner, dates; its test still
 *                             exists under that exact title; it has a line in test-ledger.md; its
 *                             end date is at most MAX_DAYS after `added`. Runs in every gate.
 *                             A passed end date fails the release gate and is printed as overdue in
 *                             the others; entries within WARN_DAYS of their date are listed.
 */
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '')
const { tests } = JSON.parse(readFileSync(`${ROOT}/scripts/ci/quarantine.json`, 'utf8'))
const mode = process.argv[2]
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const MAX_DAYS = 30
const WARN_DAYS = 7
const DAY = 86_400_000
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '') && !Number.isNaN(Date.parse(d))
const days = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY)
/** The quoted test titles of a spec file: 'a', "a" or `a`, with any trailing @tags dropped. */
const titlesIn = (source) =>
  [...source.matchAll(/\btest(?:\.(?:only|skip|fixme|fail|slow))?\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2].replace(/(?:\s+@[\w-]+)+$/, ''))
/** A template title (`${route} stays within…`) matches any value in place of each ${…}. */
const titleMatches = (title, wanted) => new RegExp(`^${title.split(/\$\{[^}]*\}/).map(esc).join('.+')}$`).test(wanted)
const vitest = tests.filter((t) => t.kind === 'vitest')
const pw = tests.filter((t) => t.kind === 'playwright')

if (mode === '--vitest-exclude') console.log(vitest.map((t) => `--exclude ${t.test}`).join(' '))
else if (mode === '--vitest-files') console.log(vitest.map((t) => t.test).join(' '))
else if (mode === '--playwright-grep-invert') console.log(pw.length ? `(?:${pw.map((t) => esc(t.test)).join('|')})(?: @[\\w-]+)*$` : '')
else if (mode === '--check') {
  const tier = process.argv.includes('--tier') ? process.argv[process.argv.indexOf('--tier') + 1] : 'release'
  // QUARANTINE_TODAY lets a test look ahead; it can only move the date later, never dodge an end date.
  const real = new Date().toISOString().slice(0, 10)
  const today = isDate(process.env.QUARANTINE_TODAY) && process.env.QUARANTINE_TODAY > real ? process.env.QUARANTINE_TODAY : real
  const ledger = existsSync(`${ROOT}/scripts/ci/test-ledger.md`) ? readFileSync(`${ROOT}/scripts/ci/test-ledger.md`, 'utf8') : ''
  const bad = []
  const overdue = []
  const soon = []
  const seen = new Set()
  for (const t of tests) {
    const name = `${t.kind} ${t.test}`
    for (const k of ['kind', 'test', 'reason', 'detail', 'owner', 'added', 'until']) if (!String(t[k] ?? '').trim()) bad.push(`${name}: no ${k}`)
    if (!['vitest', 'playwright'].includes(t.kind)) bad.push(`${name}: kind must be vitest or playwright`)
    if (!['flaky', 'known-failing', 'waits-on-backend'].includes(t.reason)) bad.push(`${name}: reason must be flaky, known-failing or waits-on-backend`)
    if (seen.has(name)) bad.push(`${name}: listed twice`)
    seen.add(name)
    for (const k of ['added', 'until']) if (t[k] && !isDate(t[k])) bad.push(`${name}: ${k} must be a date, YYYY-MM-DD`)
    if (isDate(t.added) && isDate(t.until)) {
      if (t.added > today) bad.push(`${name}: added ${t.added} is in the future`)
      if (days(t.added, t.until) > MAX_DAYS) bad.push(`${name}: held ${days(t.added, t.until)} days (${t.added} to ${t.until}); the most is ${MAX_DAYS}. To hold it longer, set added to today, say why in detail, and add a ledger line`)
      if (t.until < today) overdue.push(`${name}: quarantined until ${t.until} (owner ${t.owner}); fix it, delete it with a ledger line, or re-date it with a reason`)
      else if (days(today, t.until) <= WARN_DAYS) soon.push(`${name}: ${days(today, t.until)} day(s) left, until ${t.until} (owner ${t.owner})`)
    }
    if (t.kind === 'vitest' && !existsSync(`${ROOT}/${t.test}`)) bad.push(`${name}: file not found (deleted? then drop the entry and add a ledger line)`)
    if (t.kind === 'playwright' && !t.file) bad.push(`${name}: no file (the spec the title is in)`)
    if (t.file && !existsSync(`${ROOT}/${t.file}`)) bad.push(`${name}: file ${t.file} not found`)
    else if (t.kind === 'playwright' && t.file && t.test && !titlesIn(readFileSync(`${ROOT}/${t.file}`, 'utf8')).some((title) => titleMatches(title, t.test)))
      bad.push(`${name}: no test with this exact title in ${t.file} (renamed or deleted? then it is no longer held: update or drop the entry, with a ledger line)`)
    if (t.test && !ledger.includes(t.kind === 'playwright' ? `"${t.test}"` : t.test)) bad.push(`${name}: no line in scripts/ci/test-ledger.md`)
  }
  console.log(`quarantine: ${tests.length} test(s) held out of the blocking gates`)
  for (const t of tests) console.log(`  ${t.kind} ${t.test}  [${t.reason} until ${t.until}, ${t.owner}] ${t.detail}`)
  if (soon.length) console.log(`\nquarantine: ending within ${WARN_DAYS} days\n  ${soon.join('\n  ')}`)
  if (overdue.length && tier !== 'release') console.log(`\nquarantine: OVERDUE (the production gate fails on these)\n  ${overdue.join('\n  ')}`)
  if (tier === 'release') bad.push(...overdue)
  if (bad.length) {
    console.error(`\n${bad.join('\n')}`)
    process.exit(1)
  }
} else {
  console.error('usage: quarantine.mjs --vitest-exclude | --vitest-files | --playwright-grep-invert | --check [--tier pr|uat|release]')
  process.exit(2)
}
