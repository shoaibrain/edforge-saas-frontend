// @vitest-environment node
/**
 * Editing a person is the Add staff form in edit mode (/staff/$staffId/edit).
 * The old EditStaffModal is gone: nothing in the apps or packages may import
 * or render it again.
 */
import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const ROOT = resolve(__dirname, '../../../..')
const SKIP = new Set(['node_modules', 'dist', '.turbo', 'build', 'coverage'])

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name) || name.startsWith('.')) continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) sources(path, out)
    else if (/\.(tsx?|jsx?)$/.test(name) && path !== __filename) out.push(path)
  }
  return out
}

describe('legacy edit modal', () => {
  it('is not imported or rendered anywhere', () => {
    const hits = ['apps', 'packages']
      .flatMap((d) => sources(join(ROOT, d)))
      .filter((f) => /\bEditStaffModal\b/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(ROOT, f))
    expect(hits).toEqual([])
  })
})
