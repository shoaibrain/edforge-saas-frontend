import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const HERE = join(process.cwd(), 'scripts/ci')
const SCRIPT = join(HERE, 'quarantine.mjs')
const { tests } = JSON.parse(readFileSync(join(HERE, 'quarantine.json'), 'utf8')) as {
  tests: { kind: string; test: string; until: string }[]
}
const run = (args: string[], env: Record<string, string> = {}) =>
  spawnSync('node', [SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, ...env } })
const dayAfter = (date: string) => new Date(Date.parse(date) + 86_400_000).toISOString().slice(0, 10)

describe('quarantine list', () => {
  it('is complete: every entry has an owner, dates, a ledger line and a test that still exists', () => {
    const r = run(['--check', '--tier', 'pr'])
    expect(r.stderr).toBe('')
    expect(r.status).toBe(0)
  })

  it('holds a Playwright test by its whole title, never by a shared beginning', () => {
    const held = tests.filter((t) => t.kind === 'playwright')
    if (!held.length) return
    const rx = new RegExp(run(['--playwright-grep-invert']).stdout.trim())
    for (const t of held) {
      expect(rx.test(`smoke e2e/tests/x.spec.ts suite @smoke ${t.test}`)).toBe(true)
      expect(rx.test(`smoke e2e/tests/x.spec.ts suite ${t.test} @smoke @phone`)).toBe(true)
      expect(rx.test(`smoke e2e/tests/x.spec.ts suite ${t.test} with 116 classrooms`)).toBe(false)
    }
  })

  it('fails the production gate once an end date has passed, and says so in the other gates', () => {
    if (!tests.length) return
    const env = { QUARANTINE_TODAY: dayAfter(tests.map((t) => t.until).sort()[0]) }
    const release = run(['--check'], env)
    expect(release.status).toBe(1)
    expect(release.stderr).toContain('quarantined until')
    const uat = run(['--check', '--tier', 'uat'], env)
    expect(uat.status).toBe(0)
    expect(uat.stdout).toContain('OVERDUE')
  })

  it('never lets the clock be set back to dodge an end date', () => {
    const r = run(['--check'], { QUARANTINE_TODAY: '2000-01-01' })
    expect(r.stdout).not.toContain('2000-01-01')
    expect(run(['--check', '--tier', 'pr'], { QUARANTINE_TODAY: '2000-01-01' }).status).toBe(0)
  })
})
