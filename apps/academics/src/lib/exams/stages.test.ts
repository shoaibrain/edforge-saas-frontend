import { describe, expect, it } from 'vitest'
import type { ExamStatus } from '@aibrains/shared-types'
import { EXAM_STAGES, groupByStage, stageOf } from './stages'

const e = (id: string, status: ExamStatus) => ({ id, status })

describe('exam stages (S8-07)', () => {
  it('puts every status in one stage', () => {
    expect((['closed', 'in_progress', 'draft', 'scheduled', 'published'] as const).map((s) => stageOf(s).key)).toEqual(['ready', 'marking', 'coming', 'coming', 'published'])
    expect(EXAM_STAGES.flatMap((s) => s.statuses)).toHaveLength(5)
  })

  it('groups in stage order, keeping the order given inside a stage and leaving empty stages out', () => {
    const groups = groupByStage([e('a', 'draft'), e('b', 'closed'), e('c', 'scheduled'), e('d', 'closed')])
    expect(groups.map((g) => [g.stage.key, g.rows.map((r) => r.id)])).toEqual([
      ['ready', ['b', 'd']],
      ['coming', ['a', 'c']],
    ])
  })
})
