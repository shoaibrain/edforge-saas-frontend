// @vitest-environment node
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const SCRIPT = fileURLToPath(new URL('./release-notes.mjs', import.meta.url))
const NOTE = '# Release\n\nSchools can now print a receipt from the payments list.\n'

let repo: string
const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim()
const commit = (path: string, text: string) => {
  mkdirSync(join(repo, dirname(path)), { recursive: true })
  writeFileSync(join(repo, path), text)
  git('add', '-A')
  git('commit', '-qm', path)
  return git('rev-parse', 'HEAD')
}
/** What the gate runs: the script against `base`, in a push build when `before` is given. */
const check = (base: string, before?: string) => {
  const event = join(repo, '.git', 'event.json')
  writeFileSync(event, JSON.stringify({ before }))
  const env = { ...process.env, GITHUB_EVENT_NAME: before ? 'push' : 'pull_request', GITHUB_EVENT_PATH: event }
  return spawnSync('node', [join(repo, 'scripts/ci/release-notes.mjs'), base], { cwd: repo, env, encoding: 'utf8' }).status
}

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'release-notes-'))
  git('init', '-q', '-b', 'main')
  git('config', 'user.email', 'ci@school.example')
  git('config', 'user.name', 'ci')
  git('config', 'commit.gpgsign', 'false')
  mkdirSync(join(repo, 'scripts/ci'), { recursive: true })
  copyFileSync(SCRIPT, join(repo, 'scripts/ci/release-notes.mjs'))
  commit('app.txt', 'one')
})
afterEach(() => rmSync(repo, { recursive: true, force: true }))

describe('release notes on a push to main', () => {
  it('passes when the pushed commit carries the note', () => {
    const before = git('rev-parse', 'HEAD')
    commit('docs/releases/2026-01-05.md', NOTE)
    expect(check('main', before)).toBe(0)
  })

  it('passes when the push landed a note, even before its last commit', () => {
    const before = git('rev-parse', 'HEAD')
    commit('docs/releases/2026-01-05.md', NOTE)
    commit('app.txt', 'two')
    expect(check('main', before)).toBe(0)
  })

  it('fails when the push landed no note, whatever an earlier push added', () => {
    const before = commit('docs/releases/2026-01-05.md', NOTE)
    commit('app.txt', 'two')
    expect(check('main', before)).toBe(1)
  })
})

describe('release notes on a pull request into main', () => {
  beforeEach(() => git('switch', '-qc', 'release'))

  it('fails without a note', () => {
    commit('app.txt', 'two')
    expect(check('main')).toBe(1)
  })

  it('passes with one', () => {
    commit('docs/releases/2026-01-05.md', NOTE)
    expect(check('main')).toBe(0)
  })
})
