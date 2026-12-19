#!/usr/bin/env node
/**
 * The quarantine list (scripts/ci/quarantine.json).
 *
 *   --vitest-exclude          `--exclude <file>` arguments for the blocking vitest run
 *   --vitest-files            the quarantined vitest files (for the non-blocking run)
 *   --playwright-grep-invert  one regex of the quarantined Playwright titles (empty when none)
 *   --check                   every entry is complete, its file exists and its date has not passed
 */
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '')
const { tests } = JSON.parse(readFileSync(`${ROOT}/scripts/ci/quarantine.json`, 'utf8'))
const mode = process.argv[2]
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const vitest = tests.filter((t) => t.kind === 'vitest')
const pw = tests.filter((t) => t.kind === 'playwright')

if (mode === '--vitest-exclude') console.log(vitest.map((t) => `--exclude ${t.test}`).join(' '))
else if (mode === '--vitest-files') console.log(vitest.map((t) => t.test).join(' '))
else if (mode === '--playwright-grep-invert') console.log(pw.length ? pw.map((t) => esc(t.test)).join('|') : '')
else if (mode === '--check') {
  const today = new Date().toISOString().slice(0, 10)
  const bad = []
  for (const t of tests) {
    const name = `${t.kind} ${t.test}`
    for (const k of ['kind', 'test', 'reason', 'detail', 'owner', 'added', 'until']) if (!t[k]) bad.push(`${name}: no ${k}`)
    if (!['vitest', 'playwright'].includes(t.kind)) bad.push(`${name}: kind must be vitest or playwright`)
    if (!['flaky', 'known-failing', 'waits-on-backend'].includes(t.reason)) bad.push(`${name}: reason must be flaky, known-failing or waits-on-backend`)
    if (t.until && t.until < today) bad.push(`${name}: quarantined until ${t.until}; fix it, delete it with a ledger line, or re-date it with a reason`)
    if (t.kind === 'vitest' && !existsSync(`${ROOT}/${t.test}`)) bad.push(`${name}: file not found (deleted? then drop the entry and add a ledger line)`)
    if (t.file && !existsSync(`${ROOT}/${t.file}`)) bad.push(`${name}: file ${t.file} not found`)
  }
  console.log(`quarantine: ${tests.length} test(s) held out of the blocking gates`)
  for (const t of tests) console.log(`  ${t.kind} ${t.test}  [${t.reason} until ${t.until}] ${t.detail}`)
  if (bad.length) {
    console.error(bad.join('\n'))
    process.exit(1)
  }
} else {
  console.error('usage: quarantine.mjs --vitest-exclude | --vitest-files | --playwright-grep-invert | --check')
  process.exit(2)
}
