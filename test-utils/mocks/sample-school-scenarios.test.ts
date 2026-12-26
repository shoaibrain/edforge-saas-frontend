import { describe, expect, it } from 'vitest'
import { sampleScenarios } from './sample-school-scenarios'

// Only the design gate loads this file, so a bad merge in it showed there on every pull request and nowhere else.
describe('sampleScenarios', () => {
  it('loads', () => expect(Object.keys(sampleScenarios).length).toBeGreaterThan(0))
})
