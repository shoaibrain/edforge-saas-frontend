// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

const SCRIPT = fileURLToPath(new URL('./coverage.mjs', import.meta.url))
const AREAS = ['shell', 'onboarding', 'academics', 'people', 'finance']
const ROUTER = `
const devRoutes = [
  ...(A ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/stream', component: A })] : []),
  ...(B ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/states', component: B })] : []),
]
const settingsRoute = createRoute({ getParentRoute: () => protectedRoute, path: '/settings' })
`
let dir = ''

/** coverage.mjs reads map.json and manifests/ beside itself, so each run gets its own copy. */
function run(screens: Record<string, unknown>, opts: { images?: string[] } = {}) {
  dir = mkdtempSync(join(tmpdir(), 'coverage-'))
  mkdirSync(join(dir, 'manifests'))
  copyFileSync(SCRIPT, join(dir, 'coverage.mjs'))
  for (const a of AREAS) {
    const list = a === 'academics' ? [{ id: 'academics-classes-list', title: 'Classes', states: ['default', 'empty', 'error', 'no-access'] }] : []
    writeFileSync(join(dir, 'manifests', `manifest.${a}.json`), JSON.stringify(list))
  }
  writeFileSync(join(dir, 'map.json'), JSON.stringify({ screens }))
  writeFileSync(join(dir, 'router.tsx'), ROUTER)
  const args = [join(dir, 'coverage.mjs')]
  if (opts.images) {
    mkdirSync(join(dir, 'out'))
    for (const f of opts.images) writeFileSync(join(dir, 'out', f), '')
    args.push('--captures', join(dir, 'out'))
  }
  try {
    const out = execFileSync('node', args, { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, DESIGN_COVERAGE_ROUTER: join(dir, 'router.tsx') } })
    return { code: 0, out }
  } catch (e) {
    const err = e as { status: number; stderr: string }
    return { code: err.status, out: err.stderr }
  }
}

const row = () => JSON.parse(readFileSync(join(dir, 'coverage.json'), 'utf8')).rows[0] as {
  status: string
  states: { state: string; built: boolean; capture: string | null }[]
}
const state = (name: string) => row().states.find((s) => s.state === name)

const screen = (extra: Record<string, unknown> = {}) => ({ status: 'not built yet', design: 'x.html', devices: ['phone', 'desktop'], ...extra })
const capture = (st: string, extra: Record<string, unknown> = {}) => ({
  status: 'mapped', design: 'x.html', devices: ['phone', 'desktop'], route: '/academics/classrooms', persona: 'admin', state: st, ...extra,
})

afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('design coverage', () => {
  it("counts a `<screen>--<state>` entry as that state's capture", () => {
    const r = run({ 'academics-classes-list': screen(), 'academics-classes-list--empty': capture('empty') })
    expect(r).toEqual({ code: 0, out: expect.any(String) })
    expect(state('empty')?.capture).toBe('academics-classes-list--empty')
    expect(state('error')?.capture).toBeNull()
  })

  it('counts a name under captures only when a map entry or a captured image has it', () => {
    run({ 'academics-classes-list': screen({ captures: { error: 'academics-classes-list--error', empty: 'classes-empty-shot' } }) })
    expect(state('error')?.capture).toBeNull()
    expect(state('empty')?.capture).toBeNull()

    run({
      'academics-classes-list': screen({ captures: { error: 'academics-classes-list--error' } }),
      'academics-classes-list--error': capture('error'),
    })
    expect(state('error')?.capture).toBe('academics-classes-list--error')

    const r = run(
      { 'academics-classes-list': screen({ captures: { empty: 'classes-empty-shot' } }) },
      { images: ['classes-empty-shot--phone--light--react.png'] },
    )
    expect(r.code).toBe(0)
    expect(r.out).toContain('held to the images')
  })

  it('marks the listed states built and holds each to a capture of that state with its scenario', () => {
    const ok = run({
      'academics-classes-list': screen({ coverage: ['empty', 'no-access'], scenarios: { empty: 'academics-classes-list:empty' } }),
      'academics-classes-list--empty': capture('empty', { scenario: 'academics-classes-list:empty' }),
      'academics-classes-list--no-access': capture('no-access', { persona: 'nurse' }),
    })
    expect(ok.code).toBe(0)
    expect(row().status).toBe('partly built')
    expect(row().states.filter((s) => s.built).map((s) => s.state)).toEqual(['empty', 'no-access'])

    const deleted = run({
      'academics-classes-list': screen({ coverage: ['empty', 'no-access'], scenarios: { empty: 'academics-classes-list:empty' } }),
      'academics-classes-list--no-access': capture('no-access', { persona: 'nurse' }),
    })
    expect(deleted.code).toBe(1)
    expect(deleted.out).toContain('academics-classes-list [empty]: no capture (academics-classes-list--empty is neither a map.json entry nor a captured image)')
    expect(deleted.out).not.toContain('[no-access]')
  })

  it('refuses a built state whose capture would not show it', () => {
    const r = run({
      'academics-classes-list': screen({ coverage: ['empty', 'error', 'default', 'no-access', 'offline'], scenarios: { empty: 'academics-classes-list:empty', error: 'academics-classes-list:error' } }),
      'academics-classes-list--empty': capture('empty'),
      'academics-classes-list--error': capture('default', { scenario: 'academics-classes-list:error' }),
      'academics-classes-list--default': capture('default', { route: '/dev/states?screen=classes' }),
      'academics-classes-list--no-access': capture('no-access', { status: 'not built yet' }),
    })
    expect(r.code).toBe(1)
    expect(r.out).toContain('academics-classes-list [empty]: capture academics-classes-list--empty does not apply the scenario academics-classes-list:empty')
    expect(r.out).toContain('academics-classes-list [error]: capture academics-classes-list--error draws state default, not error')
    expect(r.out).toContain('academics-classes-list [default]: no MSW scenario, capture academics-classes-list--default is a dev fixture')
    expect(r.out).toContain('academics-classes-list [no-access]: capture academics-classes-list--no-access is not captured')
    expect(r.out).toContain('academics-classes-list marks offline built, which its manifest does not list')
  })

  it('with --captures, needs an image of each built state on every device its capture lists', () => {
    const map = {
      'academics-classes-list': screen({ coverage: ['no-access'] }),
      'academics-classes-list--no-access': capture('no-access', { persona: 'nurse' }),
    }
    expect(run(map, { images: ['academics-classes-list--no-access--phone--light--react.png', 'academics-classes-list--no-access--desktop--light--react.png'] }).code).toBe(0)
    const r = run(map, { images: ['academics-classes-list--no-access--phone--light--react.png'] })
    expect(r.code).toBe(1)
    expect(r.out).toMatch(/capture academics-classes-list--no-access has no image in .* for desktop/)
  })

  it('keeps "built" meaning every state of the screen', () => {
    const r = run({ 'academics-classes-list': screen({ coverage: 'built' }), 'academics-classes-list--empty': capture('empty') })
    expect(r.code).toBe(1)
    expect(r.out).toContain('academics-classes-list [default]: no MSW scenario, no capture')
    expect(r.out).toContain('academics-classes-list [empty]: no MSW scenario')
    expect(r.out).toContain('academics-classes-list [no-access]: no capture')
  })

  it('exempts only dev fixtures on a registered dev route, keyed after it; a typo is reported', () => {
    const ok = run({
      'kit-stream-default': { status: 'partial', design: 'x.html', devices: [], route: '/dev/stream?state=default' },
      'dev-states-classes-empty-en': { status: 'partial', design: 'x.html', devices: [], route: '/dev/states?screen=classes' },
      'fs11-states-classes-error': { status: 'partial', design: 'x.html', devices: [], route: '/dev/states' },
      'academics-classes-list@golden-table': { status: 'mapped', design: 'x.html', devices: [], route: '/dev/golden/table' },
    })
    expect(ok.code).toBe(0)

    const r = run({
      'kit-stream-default': { status: 'partial', design: 'x.html', devices: [], route: '/dev/stram?state=default' },
      'kit-steam-empty': { status: 'partial', design: 'x.html', devices: [], route: '/dev/stream?state=empty' },
      'academics-classes-lst--empty': { status: 'partial', design: 'x.html', devices: [], route: '/dev/states' },
      'kit-paper-default': { status: 'partial', design: 'x.html', devices: [], route: '/dev/paper' },
      'academics-classes-list--offline': { status: 'mapped', design: 'x.html', devices: [] },
      'academics-nowhere': { status: 'mapped', design: 'x.html', devices: [], route: '/academics/nowhere' },
      'academics-nowhere@golden-table': { status: 'mapped', design: 'x.html', devices: [], route: '/dev/golden/table' },
    })
    expect(r.code).toBe(1)
    expect(r.out).toContain('map.json lists kit-stream-default at /dev/stram, which is not a dev route in apps/shell/src/router.tsx')
    expect(r.out).toContain('map.json lists kit-steam-empty at /dev/stream; a dev fixture is keyed <kit|dev|fs<N>>-stream-...')
    expect(r.out).toContain('map.json lists academics-classes-lst--empty at /dev/states; a dev fixture is keyed <kit|dev|fs<N>>-states-...')
    expect(r.out).toContain('map.json lists kit-paper-default at /dev/paper, which is not a dev route')
    expect(r.out).toContain('map.json lists academics-nowhere@golden-table at /dev/golden/table, which is not a dev route')
    expect(r.out).toContain('map.json lists academics-classes-list--offline, which no manifest has')
    expect(r.out).toContain('map.json lists academics-nowhere, which no manifest has')
  })
})
