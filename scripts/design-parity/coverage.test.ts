// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

const SCRIPT = fileURLToPath(new URL('./coverage.mjs', import.meta.url))
const AREAS = ['shell', 'onboarding', 'academics', 'people', 'finance']
let dir = ''

/** coverage.mjs reads map.json and manifests/ beside itself, so each run gets its own copy. */
function run(screens: Record<string, unknown>) {
  dir = mkdtempSync(join(tmpdir(), 'coverage-'))
  mkdirSync(join(dir, 'manifests'))
  copyFileSync(SCRIPT, join(dir, 'coverage.mjs'))
  for (const a of AREAS) {
    const list = a === 'academics' ? [{ id: 'academics-classes-list', title: 'Classes', states: ['default', 'empty', 'error'] }] : []
    writeFileSync(join(dir, 'manifests', `manifest.${a}.json`), JSON.stringify(list))
  }
  writeFileSync(join(dir, 'map.json'), JSON.stringify({ screens }))
  try {
    return { code: 0, out: execFileSync('node', [join(dir, 'coverage.mjs')], { encoding: 'utf8', stdio: 'pipe' }) }
  } catch (e) {
    const err = e as { status: number; stderr: string }
    return { code: err.status, out: err.stderr }
  }
}

const coverage = () =>
  JSON.parse(readFileSync(join(dir, 'coverage.json'), 'utf8')).rows[0].states as { state: string; capture: string | null }[]

afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('design coverage', () => {
  it("counts a `<screen>--<state>` entry as that state's capture", () => {
    const r = run({
      'academics-classes-list': { status: 'mapped', design: 'x.html', devices: [] },
      'academics-classes-list--empty': { status: 'mapped', design: 'x.html', devices: [], state: 'empty' },
    })
    expect(r).toEqual({ code: 0, out: expect.any(String) })
    expect(coverage().find((s) => s.state === 'empty')?.capture).toBe('academics-classes-list--empty')
    expect(coverage().find((s) => s.state === 'error')?.capture).toBeNull()
  })

  it('keeps a capture the screen registers itself', () => {
    run({ 'academics-classes-list': { status: 'mapped', design: 'x.html', devices: [], captures: { error: 'academics-classes-list--error' } } })
    expect(coverage().find((s) => s.state === 'error')?.capture).toBe('academics-classes-list--error')
  })

  it('accepts dev fixtures and reports a state the screen does not have, or an unknown screen', () => {
    const r = run({
      'kit-fixture': { status: 'mapped', design: 'x.html', devices: [], route: '/dev/fresh' },
      'academics-classes-list--offline': { status: 'mapped', design: 'x.html', devices: [] },
      'academics-nowhere': { status: 'mapped', design: 'x.html', devices: [], route: '/academics/nowhere' },
    })
    expect(r.code).toBe(1)
    expect(r.out).not.toContain('kit-fixture')
    expect(r.out).toContain('map.json lists academics-classes-list--offline, which no manifest has')
    expect(r.out).toContain('map.json lists academics-nowhere, which no manifest has')
  })
})
