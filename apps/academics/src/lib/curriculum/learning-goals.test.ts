import { describe, expect, it } from 'vitest'
import type { LearningStandard, StandardsCoverageRow } from '../../types/wave1'
import { goalGroups, withStandards, withoutStandard } from './learning-goals'

const s = (id: string, code: string, parent?: string): LearningStandard => ({ learningStandardId: id, contentStandardId: 'cs', schoolId: 's', learningStandardItemCode: code, description: code, gradeLevels: ['9'], parentLearningStandardId: parent, createdAt: '', updatedAt: '', updatedBy: '' })
const catalogue = [s('c1', 'M9.1'), s('o1', 'M9.1.1', 'c1'), s('o2', 'M9.1.2', 'c1'), s('c2', 'M9.2'), s('o3', 'M9.2.1', 'c2'), s('o4', 'M9.2.2', 'c2')]
const cov = [{ assessedOutcomeIds: ['o1', 'o3'] }] as unknown as StandardsCoverageRow[]

describe('goalGroups', () => {
  it('expands an aligned competency into its outcomes and keeps outcomes aligned on their own', () => {
    const r = goalGroups(catalogue, ['c1', 'o3'], cov)
    expect(r.planned).toBe(3)
    expect(r.assessed).toBe(2)
    expect(r.groups.map((g) => [g.competency?.learningStandardItemCode, g.aligned, g.outcomes.map((o) => [o.standard.learningStandardItemCode, o.own, o.assessed])])).toEqual([
      ['M9.1', true, [['M9.1.1', false, true], ['M9.1.2', false, false]]],
      ['M9.2', false, [['M9.2.1', true, true]]],
    ])
  })

  it('filters assessed and not-yet outcomes', () => {
    expect(goalGroups(catalogue, ['c1'], cov, 'gap').groups[0]?.outcomes.map((o) => o.standard.learningStandardId)).toEqual(['o2'])
    expect(goalGroups(catalogue, ['c1'], cov, 'assessed').groups[0]?.outcomes.map((o) => o.standard.learningStandardId)).toEqual(['o1'])
  })

  it('rebuilds lists from a fresh read', () => {
    expect(withoutStandard(['a', 'b'], 'a')).toEqual(['b'])
    expect(withStandards(['a'], ['a', 'b'])).toEqual(['a', 'b'])
  })
})
