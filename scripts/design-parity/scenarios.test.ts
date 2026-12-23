// @vitest-environment node
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { reviewScenario } from '../../e2e/fixtures/review-school'

const MAP = JSON.parse(readFileSync(fileURLToPath(new URL('./map.json', import.meta.url)), 'utf8')) as {
  screens: Record<string, { status: string; school?: string; scenario?: string; scenarios?: Record<string, string>; state?: string; score?: boolean }>
}

describe('design-parity scenarios', () => {
  it('gives every review-school capture a review scenario for its own state', () => {
    for (const [id, e] of Object.entries(MAP.screens)) {
      if (e.school !== 'review' || e.status === 'not built yet') continue
      const name = e.scenario ?? `${id.replace(/--.*$/, '')}:${e.state ?? 'default'}`
      expect(reviewScenario(name), `${id} needs the review scenario ${name}`).toBeDefined()
    }
  })

  it('names no scenario on a parity-school capture (that school has none)', () => {
    for (const [id, e] of Object.entries(MAP.screens)) if (e.school !== 'review') expect(e.scenario, id).toBeUndefined()
  })

  it('lists only scenarios the review school defines, each for its own state', () => {
    for (const [id, e] of Object.entries(MAP.screens)) {
      for (const [state, name] of Object.entries(e.scenarios ?? {})) {
        expect(reviewScenario(name), `${id} lists ${name}`).toBeDefined()
        expect(name).toBe(`${id}:${state}`)
      }
    }
  })

  it('leaves only loading states unscored', () => {
    for (const [id, e] of Object.entries(MAP.screens)) if (e.score === false) expect(e.state, `${id} is unscored`).toBe('loading')
  })
})
