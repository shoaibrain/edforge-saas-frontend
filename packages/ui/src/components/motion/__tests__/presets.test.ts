/**
 * The Framer Motion presets are the motion tokens (M-2): one source of truth.
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { durations, ease, motionPresets } from '../presets'

const here = dirname(fileURLToPath(import.meta.url))
const TOKENS = readFileSync(resolve(here, '../../../../../theme/src/tokens.css'), 'utf8')
const token = (name: string) => TOKENS.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim()

describe('motion presets', () => {
  it('match the duration tokens', () => {
    for (const [name, seconds] of Object.entries(durations)) {
      expect(token(`duration-${name}`)).toBe(`${Math.round(seconds * 1000)}ms`)
    }
  })

  it('match the curve tokens', () => {
    const names = { out: 'ease-out', inOut: 'ease-in-out', in: 'ease-in', sheet: 'ease-sheet', spring: 'ease-spring' }
    for (const [key, name] of Object.entries(names)) {
      expect(token(name)).toBe(`cubic-bezier(${ease[key as keyof typeof ease].join(', ')})`)
    }
  })

  it('never runs chrome longer than 320ms', () => {
    for (const [name, t] of Object.entries(motionPresets)) {
      if (name === 'data' || !('duration' in t)) continue
      expect(t.duration).toBeLessThanOrEqual(0.32)
    }
  })
})
