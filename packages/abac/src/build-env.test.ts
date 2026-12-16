import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// FE#1213: the internal-tenant allowlist never reached the production bundle, so every 'internal' flag was off.
const ROOT = resolve(__dirname, '../../..') + '/'

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === 'node_modules' || name === 'dist') return []
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sources(path)
    return /\.tsx?$/.test(name) && !/\.(test|spec)\.tsx?$/.test(name) ? [path] : []
  })
}

const files = ['apps', 'packages'].flatMap((top) =>
  readdirSync(join(ROOT, top))
    .map((pkg) => join(ROOT, top, pkg, 'src'))
    .filter((src) => {
      try {
        return statSync(src).isDirectory()
      } catch {
        return false
      }
    })
    .flatMap(sources),
)

describe('build-time env reads', () => {
  it('every VITE_ key the source reads passes through turbo into the build', () => {
    const turbo = JSON.parse(readFileSync(join(ROOT, 'turbo.json'), 'utf8')) as { globalPassThroughEnv: string[] }
    const read = new Set(files.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/\.env\.(VITE_[A-Z0-9_]+)/g)].map((m) => m[1])))
    expect([...read].filter((key) => !turbo.globalPassThroughEnv.includes(key))).toEqual([])
  })

  it('no source keeps import.meta.env in a variable, which the build fills with MODE/DEV/PROD only', () => {
    const aliased = files.filter((f) => /\(\s*import\.meta\s+as\s[^)]*\)\.env\s*(?:[;\n]|$)|=\s*import\.meta\.env\s*(?:[;\n]|$)/m.test(readFileSync(f, 'utf8')))
    expect(aliased.map((f) => f.slice(ROOT.length))).toEqual([])
  })
})
