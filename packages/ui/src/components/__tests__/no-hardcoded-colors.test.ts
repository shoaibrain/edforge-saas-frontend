/**
 * Ratchet: shared components and the shell chrome take colour from tokens
 * (packages/theme/src/base.css), so the crayon palette and Dusk reach them.
 * A literal hex or numeric rgb() here would stay the same in both themes.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = process.cwd()

const SCANNED = [
  'packages/ui/src',
  'apps/shell/src/components/layout',
  'apps/shell/src/components/home',
  'apps/shell/src/components/forms',
  'apps/shell/src/components/onboarding',
  'apps/finance/src/components/overview',
  'apps/finance/src/components/configuration',
  'apps/finance/src/components/shared',
]

const ALLOWED = new Set([
  // Recharts takes literal colours; the hook mirrors the crayon tokens per theme.
  'packages/ui/src/hooks/useV2ChartColors.ts',
  // Landing-page primitives read the --lp-* landing palette with literal fallbacks.
  'packages/ui/src/components/Accordion.tsx',
  'packages/ui/src/components/Tag.tsx',
  // The printed fee schedule is a standalone page in its own window, outside the theme.
  'apps/finance/src/components/configuration/fees-page/fee-sheet.ts',
])

const LITERAL = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?!-)|\brgba?\(\s*\d/

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : files(path)
    return /\.(tsx?|css)$/.test(name) && !/\.(test|stories)\./.test(name) ? [path] : []
  })
}

describe('no hardcoded colours in shared UI and shell chrome', () => {
  it('uses tokens instead of hex or numeric rgb() literals', () => {
    const offenders: string[] = []
    for (const dir of SCANNED) {
      for (const path of files(resolve(ROOT, dir))) {
        const rel = relative(ROOT, path)
        if (ALLOWED.has(rel)) continue
        readFileSync(path, 'utf8')
          .split('\n')
          .forEach((line, i) => {
            const code = line.replace(/\/\/.*$/, '')
            if (LITERAL.test(code) && !/^\s*\*/.test(code)) offenders.push(`${rel}:${i + 1}  ${line.trim()}`)
          })
      }
    }
    expect(offenders).toEqual([])
  })
})
