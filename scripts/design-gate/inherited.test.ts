import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUILD_ENV, sameResult, splitLines } from './inherited.mjs'

const check = (name: string, react: string, critical = true) => ({ name, react, critical, design: 'd' })
const row = (failed = [check('fixed words', 'absent')], structure = 71, score = 80) => ({ score, structure: { score: structure, failed } })

describe('a failure the change did not cause', () => {
  it('is the same result, within rendering noise', () => {
    expect(sameResult(row(), row())).toBe(true)
    expect(sameResult(row(undefined, 71.4, 80.9), row())).toBe(true)
  })

  it('is not one the change made worse: a new check, another value, or a lower score', () => {
    expect(sameResult(row([check('fixed words', 'absent'), check('title colour', '1,2,3')]), row())).toBe(false)
    expect(sameResult(row([check('fixed words', 'Off the clock')]), row())).toBe(false)
    expect(sameResult(row(undefined, 68), row())).toBe(false)
    expect(sameResult(row(undefined, 71, 75), row())).toBe(false)
  })

  it('is not one the change made better: a page being built gets no allowance from the page it replaces', () => {
    expect(sameResult(row([], 88), row())).toBe(false)
    expect(sameResult(row(undefined, 79), row())).toBe(false)
  })

  it('is never an error or a missing capture', () => {
    expect(sameResult({ error: 'timeout' }, { error: 'timeout' })).toBe(false)
    expect(sameResult(row(), undefined)).toBe(false)
  })
})

describe('splitLines', () => {
  it('excuses one line for each the base also has', () => {
    expect(splitLines(['a', 'a', 'b'], ['a', 'c'])).toEqual({ inherited: ['a'], own: ['a', 'b'] })
  })
})

describe('BUILD_ENV', () => {
  it('is what design-build.yml builds the pull request with', () => {
    const yml = readFileSync(join(__dirname, '../../.github/workflows/design-build.yml'), 'utf8')
    const block = yml.slice(yml.indexOf('Build the app as the e2e gate builds it'), yml.indexOf('bash scripts/build-deploy.sh'))
    const set = Object.fromEntries([...block.matchAll(/^ {10}(\w+): "?([^"\n]*)"?$/gm)].map((m) => [m[1], m[2]]))
    expect(set).toEqual(BUILD_ENV)
  })
})
