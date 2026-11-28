/**
 * Learning goals for one course (plan §5.4): competencies (standards with
 * outcomes under them) with their outcomes, which are aligned on their own or
 * included through their competency, and which this year's classwork and
 * exams assessed.
 */
import type { LearningStandard, StandardsCoverageRow } from '../../types/wave1'

export type GoalFilter = 'all' | 'assessed' | 'gap'

export interface GoalOutcome {
  standard: LearningStandard
  /** Aligned directly on the course (removable), rather than through its competency. */
  own: boolean
  assessed: boolean
}

export interface GoalGroup {
  competency: LearningStandard | null
  /** The competency itself is aligned on the course. */
  aligned: boolean
  outcomes: GoalOutcome[]
  assessedCount: number
  total: number
}

export interface GoalSummary {
  groups: GoalGroup[]
  planned: number
  assessed: number
  competencies: number
}

export function goalGroups(catalogue: readonly LearningStandard[], alignedIds: readonly string[], coverage: readonly StandardsCoverageRow[], filter: GoalFilter = 'all'): GoalSummary {
  const byId = new Map(catalogue.map((s) => [s.learningStandardId, s]))
  const aligned = new Set(alignedIds)
  const assessed = new Set(coverage.flatMap((r) => r.assessedOutcomeIds))
  const childrenOf = new Map<string, LearningStandard[]>()
  for (const s of catalogue) if (s.parentLearningStandardId) childrenOf.set(s.parentLearningStandardId, [...(childrenOf.get(s.parentLearningStandardId) ?? []), s])

  const planned = new Map<string, GoalOutcome>()
  const groupKey = (s: LearningStandard) => s.parentLearningStandardId ?? (childrenOf.has(s.learningStandardId) ? s.learningStandardId : '')
  for (const id of aligned) {
    const s = byId.get(id)
    if (!s) continue
    const kids = childrenOf.get(id)
    if (kids?.length) {
      for (const kid of kids) if (!planned.has(kid.learningStandardId)) planned.set(kid.learningStandardId, { standard: kid, own: aligned.has(kid.learningStandardId), assessed: assessed.has(kid.learningStandardId) })
    } else {
      planned.set(id, { standard: s, own: true, assessed: assessed.has(id) })
    }
  }
  const groups = new Map<string, GoalGroup>()
  for (const o of planned.values()) {
    const key = groupKey(o.standard)
    const competency = key ? (byId.get(key) ?? null) : null
    const g = groups.get(key) ?? { competency, aligned: !!competency && aligned.has(competency.learningStandardId), outcomes: [], assessedCount: 0, total: 0 }
    g.total += 1
    if (o.assessed) g.assessedCount += 1
    if (filter === 'all' || (filter === 'assessed' ? o.assessed : !o.assessed)) g.outcomes.push(o)
    groups.set(key, g)
  }
  const list = [...groups.values()]
    .map((g) => ({ ...g, outcomes: g.outcomes.sort((a, b) => a.standard.learningStandardItemCode.localeCompare(b.standard.learningStandardItemCode)) }))
    .filter((g) => g.outcomes.length > 0)
    .sort((a, b) => (a.competency?.learningStandardItemCode ?? '~').localeCompare(b.competency?.learningStandardItemCode ?? '~'))
  return {
    groups: list,
    planned: planned.size,
    assessed: [...planned.values()].filter((o) => o.assessed).length,
    competencies: [...groups.values()].filter((g) => g.competency).length,
  }
}

/** The course's standards after removing one, rebuilt from a fresh read of the course (R30). */
export function withoutStandard(current: readonly string[] | undefined, id: string): string[] {
  return (current ?? []).filter((x) => x !== id)
}

/** The course's standards after aligning more, rebuilt from a fresh read, max 100. */
export function withStandards(current: readonly string[] | undefined, add: readonly string[]): string[] {
  return [...new Set([...(current ?? []), ...add])].slice(0, 100)
}
