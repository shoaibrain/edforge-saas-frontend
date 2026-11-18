import type { Problem } from '../../../lib/school/policy-edit'

type Translate = (key: string, values?: Record<string, unknown>) => string

export function problemText(p: Problem, t: Translate): string {
  return t(`school.policies.problem.${p.code}`, p.values)
}

/** What each rounding rule does to the same score, for the examples. */
export const ROUNDING_EXAMPLE = {
  nearest: ['79.996', '80.00'],
  up: ['79.991', '80.00'],
  down: ['79.999', '79.99'],
} as const
