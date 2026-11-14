import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

// Avatars are generated locally (packages/ui/src/avatar.ts). The remote
// avatar API received names and ids, so no source file may reference it.
const REPO = resolve(__dirname, '../../../..')
const ROOTS = ['apps', 'packages'].map((d) => join(REPO, d))
const SKIP = new Set(['node_modules', 'dist', '.turbo', 'build', 'coverage'])
const EXT = /\.(ts|tsx|js|jsx|mjs|cjs|json|html|css)$/
const REMOTE_HOST = ['api', 'dicebear', 'com'].join('.')

function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (EXT.test(name)) out.push(p)
  }
}

describe('no remote avatar service', () => {
  it(`no file under apps/ or packages/ references ${REMOTE_HOST}`, () => {
    const files: string[] = []
    ROOTS.forEach((r) => walk(r, files))
    expect(files.length).toBeGreaterThan(100)
    const offenders = files.filter((f) => readFileSync(f, 'utf8').includes(REMOTE_HOST)).map((f) => relative(REPO, f))
    expect(offenders).toEqual([])
  })
})
