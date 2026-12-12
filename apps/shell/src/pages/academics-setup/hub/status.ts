import type { SetupStatus, SetupStepState } from '@/components/scheduling/setup-steps'

export interface SetupFacts {
  hasCurrentYear: boolean
  /** The school's `enabledGradeLevels`; empty when it has none saved. */
  enabledGrades: readonly string[]
  /** The year's open classrooms, as the server counts them; null when unknown. */
  classrooms: number | null
  /** Today's shift profile; null when today has no calendar row. */
  profile: { bell?: unknown | null; gradeBells?: readonly { gradeLevels: readonly string[] }[] } | null
  rooms: number
}

/**
 * No read gives classrooms per grade, so fewer classrooms than grades is the
 * one sure sign that a grade has none.
 */
function classesState({ enabledGrades, classrooms }: SetupFacts): SetupStepState {
  if (enabledGrades.length === 0) return classrooms ? 'check' : 'todo'
  return classrooms !== null && classrooms >= enabledGrades.length ? 'done' : 'check'
}

/** The bell covers each grade today: the school-wide bell, or a shift for every enabled grade. */
function dayState({ profile, enabledGrades }: SetupFacts): SetupStepState {
  if (profile?.bell) return 'done'
  const shifts = profile?.gradeBells ?? []
  if (shifts.length === 0) return 'todo'
  const covered = new Set(shifts.flatMap((s) => s.gradeLevels))
  return enabledGrades.length > 0 && enabledGrades.every((g) => covered.has(g)) ? 'done' : 'check'
}

export function setupStatus(facts: SetupFacts): SetupStatus {
  return {
    year: facts.hasCurrentYear ? 'done' : 'todo',
    classes: classesState(facts),
    day: dayState(facts),
    rooms: facts.rooms > 0 ? 'done' : 'todo',
  }
}
