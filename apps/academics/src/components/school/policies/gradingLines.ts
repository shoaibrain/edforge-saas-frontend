/** What a grading policy says, as the grading page writes it. */
import type { GradingPolicyResponseDto } from '@aibrains/shared-types'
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
