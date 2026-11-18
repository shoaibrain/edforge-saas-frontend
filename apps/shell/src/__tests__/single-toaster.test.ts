import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { getMFSharedConfig } from '@edforge/config/mf-shared'

// `sonner` is a shared singleton, so every mounted <Toaster> subscribes to the
// same store and draws every toast. Two Toasters render each toast twice and
// give screen readers two live regions; no Toaster on an MFE page drops toasts.
const REPO = resolve(__dirname, '../../../..')
const ROOTS = ['apps', 'packages'].map((d) => join(REPO, d))
const SKIP = new Set(['node_modules', 'dist', '.turbo', 'build', 'coverage'])
const SOURCE = /\.(ts|tsx)$/
const TEST = /\.test\.(ts|tsx)$/
const IMPORTS_TOASTER = /import\s*\{[^}]*\bToaster\b[^}]*\}\s*from\s*['"]sonner['"]/
const OWNER = 'apps/shell/src/router.tsx'

function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (SOURCE.test(name) && !TEST.test(name)) out.push(p)
  }
}

describe('single toast region', () => {
  it(`only ${OWNER} renders a sonner <Toaster>`, () => {
    const files: string[] = []
    ROOTS.forEach((r) => walk(r, files))
    expect(files.length).toBeGreaterThan(100)
    const owners = files
      .filter((f) => IMPORTS_TOASTER.test(readFileSync(f, 'utf8')))
      .map((f) => relative(REPO, f))
    expect(owners).toEqual([OWNER])
  })

  it('sonner is a Module Federation singleton for the host and every remote', () => {
    expect(getMFSharedConfig('host').sonner).toMatchObject({ singleton: true })
    expect(getMFSharedConfig('remote').sonner).toMatchObject({ singleton: true })
  })
})
