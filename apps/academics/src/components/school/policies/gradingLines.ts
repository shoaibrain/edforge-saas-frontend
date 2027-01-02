/** What a grading policy and the promotion rules say, as the two grading pages write them. */
import type { GradingPolicyResponseDto, PromotionRuleResponseDto } from '@aibrains/shared-types'
import { letterBands } from '../../../lib/school/policy'
import type { Defaults } from './promotionDefaults'

const bare = (letter: string) => letter.replace(/[+\-−]/g, '')

export interface LetterScale {
  /** The school writes + and − on its letters. */
  signed: boolean
  bottom: string
  first: { letter: string; min: number }
  second: { letter: string; min: number }
}

/** Where the top two letters start: the plain A and B where the school writes them, else the lowest of that letter. */
export function letterScale(policy: GradingPolicyResponseDto): LetterScale | null {
  const bands = letterBands(policy)
  const floors = new Map<string, number>()
  for (const b of bands) floors.set(bare(b.letter), b.min)
  for (const b of bands) if (b.letter === bare(b.letter)) floors.set(b.letter, b.min)
  const letters = [...floors].map(([letter, min]) => ({ letter, min }))
  const [first, second] = letters
  if (!first || !second) return null
  return { signed: bands.some((b) => bare(b.letter) !== b.letter), bottom: letters[letters.length - 1]!.letter, first, second }
}

export interface PromotionGroup {
  pass: number
  attendance: number
  grades: string[]
}

/** The grades that share a rule, for every grade the school teaches: one without a rule of its own moves up on the school's defaults. */
export function promotionGroups(rules: readonly PromotionRuleResponseDto[], enabled: readonly string[], defaults: Defaults): PromotionGroup[] {
  const groups = new Map<string, PromotionGroup>()
  const byGrade = new Map(rules.filter((r) => r.isActive).map((r) => [r.gradeLevel as string, r]))
  for (const code of new Set([...enabled, ...byGrade.keys()])) {
    const { passingThresholdPct: pass, minAttendancePct: attendance } = byGrade.get(code) ?? defaults
    const key = `${pass}/${attendance}`
    const group = groups.get(key) ?? { pass, attendance, grades: [] }
    group.grades.push(code)
    groups.set(key, group)
  }
  return [...groups.values()]
}

/** The sentence a group takes: every grade alike, or its own grades named; with or without attendance. */
export function promotionKey(group: PromotionGroup, alone: boolean): 'movesUp' | 'movesUpFor' | 'movesUpPlain' | 'movesUpForPlain' {
  if (group.attendance > 0) return alone ? 'movesUp' : 'movesUpFor'
  return alone ? 'movesUpPlain' : 'movesUpForPlain'
}
