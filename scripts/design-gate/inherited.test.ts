import { deflateSync } from 'node:zlib'
import { tmpdir } from 'node:os'
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUILD_ENV, mappedBefore, mayWaive, notCaptured, sameCapture, sameResult, splitLines, stripIds } from './inherited.mjs'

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

describe('a page that loses more of the design', () => {
  const lost = (design: string, full?: string[]) => row([{ name: 'fixed words', react: 'has none', critical: true, design, ...(full ? { full } : {}) }])

  it('is another result when only the design side says so', () => {
    expect(sameResult(lost('has "assign", "save", "close"'), lost('has "assign"'))).toBe(false)
  })

  it('is another result when the change is past what the message prints', () => {
    expect(sameResult(lost('has "a" and 9 more', ['a', 'c']), lost('has "a" and 9 more', ['a', 'b']))).toBe(false)
  })
})

describe('the two screenshots', () => {
  const dir = () => mkdtempSync(join(tmpdir(), 'inherited-'))
  const [head, base] = [dir(), dir()]
  const shot = { files: { react: 'classes--react.png' } }
  writeFileSync(join(head, shot.files.react), 'Homeroom teacher')

  it('excuse only when drawn the same: a header no check reads still counts', () => {
    writeFileSync(join(base, shot.files.react), 'Homeroom teacher')
    expect(sameCapture(head, shot, base, shot)).toBe(true)
    writeFileSync(join(base, shot.files.react), 'Zebra crossing')
    expect(sameCapture(head, shot, base, shot)).toBe(false)
  })

  it('excuse the browser\'s own corner jitter, and nothing bigger', () => {
    const drawn = (changed: number, by: number) => {
      const [width, height] = [200, 2]
      // Each row: a filter byte, then RGB; row 2 uses filter 2 (up), so zeros repeat row 1.
      const raw = Buffer.alloc((width * 3 + 1) * height)
      raw.fill(200, 1, width * 3 + 1)
      for (let i = 0; i < changed; i++) raw.fill(200 + by, 1 + i * 3, 4 + i * 3)
      raw[width * 3 + 1] = 2
      const chunk = (type: string, data: Buffer) => {
        const out = Buffer.alloc(12 + data.length)
        out.writeUInt32BE(data.length, 0)
        out.write(type, 4, 'latin1')
        data.copy(out, 8)
        return out
      }
      const ihdr = Buffer.alloc(13)
      ihdr.writeUInt32BE(width, 0)
      ihdr.writeUInt32BE(height, 4)
      ihdr.set([8, 2, 0, 0, 0], 8)
      return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
    }
    const same = (changed: number, by: number) => {
      writeFileSync(join(head, shot.files.react), drawn(0, 0))
      writeFileSync(join(base, shot.files.react), drawn(changed, by))
      return sameCapture(head, shot, base, shot)
    }
    expect(same(4, 3)).toBe(true)
    expect(same(4, 13)).toBe(false)
    expect(same(150, 3)).toBe(false)
  })

  it('never excuse when a screenshot is missing', () => {
    expect(sameCapture(dir(), shot, dir(), shot)).toBe(false)
    expect(sameCapture(head, shot, base, undefined)).toBe(false)
  })
})

describe('mapping a page', () => {
  const map = (status: string, extra = {}) => ({ screens: { overview: { status, ...extra } } })

  it('excuses nothing the base had not mapped, or whose entry the change touched', () => {
    expect(mappedBefore(map('mapped'), map('not built yet'), 'overview')).toBe(false)
    expect(mappedBefore(map('mapped'), { screens: {} }, 'overview')).toBe(false)
    expect(mappedBefore(map('mapped', { route: '/b' }), map('mapped', { route: '/a' }), 'overview')).toBe(false)
    expect(mappedBefore(map('mapped', { as: { teacher: 'mapped' } }), map('mapped'), 'overview@teacher')).toBe(false)
    expect(mappedBefore(map('not built yet'), map('not built yet'), 'overview')).toBe(false)
  })

  it('can excuse what was mapped and left alone, in the role that was mapped', () => {
    expect(mappedBefore(map('mapped'), map('mapped'), 'overview')).toBe(true)
    const roles = map('not built yet', { as: { teacher: 'mapped' } })
    expect(mappedBefore(roles, roles, 'overview@teacher')).toBe(true)
    expect(mappedBefore(roles, roles, 'overview')).toBe(false)
  })
})

describe('stripIds', () => {
  it('reads two builds of one finding as one', () => {
    expect(stripIds('uppercase _r_k_ :r1:')).toBe(stripIds('uppercase _r_1a_ :r7:'))
  })
})

describe('splitLines', () => {
  it('excuses one line for each the base also has', () => {
    expect(splitLines(['a', 'a', 'b'], ['a', 'c'])).toEqual({ inherited: ['a'], own: ['a', 'b'] })
  })
})

describe('notCaptured', () => {
  const entry = { key: 'a-b', status: 'mapped', route: '/x', persona: 'admin' }
  it('leaves out, against the base, only what the base already said', () => {
    const gap = { ...entry, status: 'not built yet' }
    expect(splitLines(notCaptured(gap), notCaptured(gap)).own).toEqual([])
    expect(splitLines(notCaptured(gap), notCaptured(entry)).own).toHaveLength(1)
    expect(splitLines(notCaptured({ ...entry, as: { parent: 'not built yet' } }), notCaptured(entry)).own).toEqual(['a-b@parent: not captured (its "as" status for parent is "not built yet")'])
  })
})

describe('mayWaive', () => {
  it('never waives a capture the base map already has, so a change cannot unbuild one', () => {
    const base = { screens: { 'a--error': {} } }
    expect(mayWaive('a--error', true, base)).toBe(false)
    expect(mayWaive('a--new', true, base)).toBe(true)
    expect(mayWaive('a--new', false, base)).toBe(false)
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
