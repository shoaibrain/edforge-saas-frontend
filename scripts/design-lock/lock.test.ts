// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const CLI = join(__dirname, 'lock.mjs')

function cli(args: string[], env: Record<string, string>) {
  try {
    return { code: 0, out: execFileSync('node', [CLI, ...args], { env: { ...process.env, ...env }, encoding: 'utf8', stdio: 'pipe' }) }
  } catch (e) {
    const err = e as { status: number; stdout: string; stderr: string }
    return { code: err.status, out: err.stdout + err.stderr }
  }
}

describe('design lock (G-1)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'design-src-'))
  const lock = join(mkdtempSync(join(tmpdir(), 'design-lock-')), 'design.lock.json')
  mkdirSync(join(dir, 'screens/shell'), { recursive: true })
  writeFileSync(join(dir, 'screens/shell/today.html'), '<main><h1>Today</h1></main>')
  writeFileSync(join(dir, 'places.json'), '{"places":[]}')
  const env = { DESIGN_SOURCE_DIR: dir, DESIGN_LOCK_FILE: lock }

  it('locks a module, then passes while the source matches', () => {
    expect(cli(['write', 'shell', '--tag', 'v2.0.0-shell', '--commit', 'a'.repeat(40), 'screens/shell/today.html', 'places.json'], env).code).toBe(0)
    const written = JSON.parse(readFileSync(lock, 'utf8'))
    expect(Object.keys(written.modules.shell.files)).toEqual(['places.json', 'screens/shell/today.html'])
    expect(cli(['check'], env)).toMatchObject({ code: 0 })
    expect(cli(['pin'], env).out.trim()).toBe(`shoaibrain/edforge-design-v2 ${'a'.repeat(40)}`)
  })

  it('fails a screen that changed without a new lock', () => {
    writeFileSync(join(dir, 'screens/shell/today.html'), '<main><h1>Today</h1><button>Export</button></main>')
    const r = cli(['check'], env)
    expect(r.code).toBe(1)
    expect(r.out).toContain('screens/shell/today.html (shell v2.0.0-shell): changed since it was locked')
  })

  it('never writes the design into the repository', () => {
    const r = cli(['fetch', '--out', join(__dirname, 'out')], env)
    expect(r.code).toBe(2)
    expect(r.out).toContain('inside the repository')
  })

  it('fetch says where to read from when no source is set', () => {
    const r = cli(['fetch', '--out', '/tmp/design-lock-test-out'], { DESIGN_LOCK_FILE: lock, DESIGN_SOURCE_DIR: '' })
    expect(r.code).toBe(2)
  })

  it('check with no design checkout checks the lock shape only, and says so', () => {
    const r = cli(['check'], { DESIGN_LOCK_FILE: lock, DESIGN_SOURCE_DIR: '', DESIGN_LOCKED_DIR: '' })
    expect(r.code).toBe(0)
    expect(r.out).toContain('not checked here (no checkout)')
  })
})

describe('a pull request that moves the design pin', () => {
  const lock = (name: string, commit: string, approvedProposals: string[] = []) => ({ version: 2, design: { repo: 'owner/design', commit: commit.repeat(40), name, approvedProposals }, modules: {} })
  const base = lock('v2.0.1', 'a', ['inbox/notes'])

  it('may move it to a newer version of the same design, approving nothing new', async () => {
    const { pinMoveProblems } = await import('./lock.mjs')
    expect(pinMoveProblems(base, lock('v2.0.2', 'b'))).toEqual([])
    expect(pinMoveProblems(base, lock('v2.0.1', 'a', ['x/y']))).toEqual([])
  })

  it('may not move it back, sideways, to another repository, or approve a proposal itself', async () => {
    const { pinMoveProblems } = await import('./lock.mjs')
    expect(pinMoveProblems(base, lock('v2.0.0', 'b')).join()).toMatch(/not newer/)
    expect(pinMoveProblems(base, lock('v2.0.1', 'b')).join()).toMatch(/not newer/)
    expect(pinMoveProblems(base, { ...lock('v2.0.2', 'b'), design: { ...lock('v2.0.2', 'b').design, repo: 'someone/else' } }).join()).toMatch(/repository/)
    expect(pinMoveProblems(base, lock('v2.0.2', 'b', ['inbox/notes', 'today/idea'])).join()).toMatch(/approves today\/idea/)
  })

  it('may lift a hold uat records, but may not add one', async () => {
    const { pinMoveProblems } = await import('./lock.mjs')
    const held = { ...base, design: { ...base.design, notApproved: ['today/today'] } }
    const move = (notApproved: string[]) => ({ ...lock('v2.0.2', 'b'), design: { ...lock('v2.0.2', 'b').design, notApproved } })
    expect(pinMoveProblems(held, move([]))).toEqual([])
    expect(pinMoveProblems(held, move(['today/today']))).toEqual([])
    expect(pinMoveProblems(held, move(['today/today', 'calendar/week', 'students/students'])).join()).toMatch(/holds calendar\/week, students\/students out of the gate/)
  })

  it('reads a pinned commit as on main only when the design checkout shows it there', async () => {
    const { onMain } = await import('./lock.mjs')
    const dir = mkdtempSync(join(tmpdir(), 'pin-main-'))
    const git = (...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: dir, encoding: 'utf8' }).trim()
    git('init', '-q', '-b', 'main')
    git('commit', '-q', '--allow-empty', '-m', 'one')
    const one = git('rev-parse', 'HEAD')
    git('update-ref', 'refs/remotes/origin/main', one)
    git('checkout', '-q', '-b', 'lane')
    git('commit', '-q', '--allow-empty', '-m', 'lane only')
    expect(onMain(dir, one)).toBe(true)
    expect(onMain(dir, git('rev-parse', 'HEAD'))).toBe(false)
    expect(onMain(mkdtempSync(join(tmpdir(), 'no-git-')), one)).toBe(false)
  })

  it('pin takes the moved lock over the tooling copy, and refuses one that may not move', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pin-move-'))
    const tools = join(dir, 'design.lock.json')
    mkdirSync(join(dir, 'pr'))
    writeFileSync(tools, JSON.stringify(base))
    writeFileSync(join(dir, 'pr/design.lock.json'), JSON.stringify(lock('v2.0.2', 'b')))
    const ok = cli(['pin'], { DESIGN_LOCK_FILE: tools, DESIGN_GATE_PR: join(dir, 'pr') })
    expect(ok).toMatchObject({ code: 0, out: `owner/design ${'b'.repeat(40)}\n` })
    expect(JSON.parse(readFileSync(tools, 'utf8')).design.name).toBe('v2.0.2')
    writeFileSync(join(dir, 'pr/design.lock.json'), JSON.stringify(lock('v2.0.0', 'c')))
    expect(cli(['pin'], { DESIGN_LOCK_FILE: tools, DESIGN_GATE_PR: join(dir, 'pr') }).code).toBe(1)
  })
})
