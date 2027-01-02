/** What a grading policy and the promotion rules say, as the grading pages write them. */
import type { GradingPolicyResponseDto, PromotionRuleResponseDto } from '@aibrains/shared-types'
import { letterBands } from '../../../lib/school/policy'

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

export interface MovingUpGroup {
  /** The attendance minimum of these grades' rules; 0 where no rule sets one. */
  attendance: number
  grades: string[]
}

/** The grades that share an attendance minimum. Only a rule the server gave can set one: a grade without a rule has none to state. */
export function movingUpGroups(rules: readonly PromotionRuleResponseDto[], enabled: readonly string[]): MovingUpGroup[] {
  const byGrade = new Map(rules.filter((r) => r.isActive).map((r) => [r.gradeLevel as string, r.minAttendancePct]))
  const groups = new Map<number, string[]>()
  for (const code of new Set([...enabled, ...byGrade.keys()])) {
    const attendance = byGrade.get(code) ?? 0
    groups.set(attendance, [...(groups.get(attendance) ?? []), code])
  }
  if (!groups.size) return [{ attendance: 0, grades: [] }]
  return [...groups].map(([attendance, grades]) => ({ attendance, grades }))
}

/** The sentence a group takes: every grade alike, or its own grades named; with or without attendance. */
export function movingUpKey(group: MovingUpGroup, alone: boolean): 'movesUpPassed' | 'movesUpPassedAttendance' | 'movesUpPassedFor' | 'movesUpPassedAttendanceFor' {
  if (group.attendance > 0) return alone ? 'movesUpPassedAttendance' : 'movesUpPassedAttendanceFor'
  return alone ? 'movesUpPassed' : 'movesUpPassedFor'
}
