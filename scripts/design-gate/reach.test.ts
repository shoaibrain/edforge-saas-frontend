// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { reached } from './reach.mjs'

const map = JSON.parse(readFileSync(join(__dirname, '../design-parity/map.json'), 'utf8'))
const screensReached = (changed: string[]) => [...new Set(reached(changed, map).map((r: { id: string }) => r.id.split('--')[0]))]
const captures = Object.values(map.screens as Record<string, { route?: string; status: string }>).filter((e) => e.route && e.status !== 'not built yet' && !e.route.startsWith('/dev/')).length

describe('screens a change reaches (G-7)', () => {
  it('a page change reaches that page only (2.0.1 Staff and its 1.x directory share one route)', () => {
    expect(screensReached(['apps/people/src/routes/staff.tsx'])).toEqual(['people-staff-staff-directory', 'people-staff-staff'])
  })

  it('a table kit change reaches every page that draws the kit, through the package barrel', () => {
    const hit = screensReached(['packages/ui/src/components/table/DataTable.tsx'])
    expect(hit).toContain('people-staff-staff-directory')
    expect(hit).toContain('shell-table-students')
  })

  it('a token change reaches every capture, through the shell stylesheet', () => {
    expect(reached(['packages/theme/src/tokens.css'], map)).toHaveLength(captures)
  })

  it('a test-only or unrelated file reaches nothing', () => {
    expect(reached(['scripts/ci/gate.sh', 'docs/README.md', 'apps/people/src/routes/staff.test.tsx', 'apps/people/README.md'], map)).toEqual([])
  })

  it.each([
    'packages/theme/tokens/tokens.json',
    'packages/theme/postcss.config.js',
    'apps/shell/rsbuild.config.ts',
    'apps/shell/public/favicon.svg',
    'apps/people/package.json',
    'package.json',
    'pnpm-lock.yaml',
    'apps/shell/src/assets/fonts/inter.woff2',
  ])('a build input with no import edge (%s) reaches every capture', (file) => {
    expect(reached([file], map)).toHaveLength(captures)
  })
})
