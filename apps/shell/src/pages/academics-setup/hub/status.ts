import type { SetupStatus, SetupStepId, SetupStepState } from '@/components/scheduling/setup-steps'
import type { AttentionKind } from '@/services/setup-attention.service'
import { STEP_OF } from './attention'

export interface SetupFacts {
  hasCurrentYear: boolean
  /** The school's `enabledGradeLevels`; empty when it has none saved. */
  enabledGrades: readonly string[]
  /** The year's open classrooms, as the server counts them; null when unknown. */
  classrooms: number | null
  /** Today's shift profile; null when today has no calendar row. */
  profile: { bell?: unknown | null; gradeBells?: readonly { gradeLevels: readonly string[] }[] } | null
  /**
   * The school's regular bells live today, whether or not today is a school
   * day: on a holiday the profile has no bell, but the bells still run (#1062).
   */
  liveBells?: readonly { gradeLevels?: readonly string[] | null }[]
  rooms: number
  /** The kinds of setup problem the school has open (FE#1050); each holds its step at "To check". */
  problems?: readonly AttentionKind[]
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
function dayState({ profile, liveBells = [], enabledGrades }: SetupFacts): SetupStepState {
  if (profile?.bell || liveBells.some((b) => !b.gradeLevels?.length)) return 'done'
  const shifts = [...(profile?.gradeBells ?? []), ...liveBells.map((b) => ({ gradeLevels: b.gradeLevels ?? [] }))]
  if (shifts.length === 0) return 'todo'
  const covered = new Set(shifts.flatMap((s) => s.gradeLevels))
  return enabledGrades.length > 0 && enabledGrades.every((g) => covered.has(g)) ? 'done' : 'check'
}

export function setupStatus(facts: SetupFacts): SetupStatus {
  const status: SetupStatus = {
    year: facts.hasCurrentYear ? 'done' : 'todo',
    classes: classesState(facts),
    day: dayState(facts),
    rooms: facts.rooms > 0 ? 'done' : 'todo',
  }
  const held = new Set<SetupStepId>((facts.problems ?? []).flatMap((k) => STEP_OF[k] ?? []))
  for (const step of held) if (status[step] === 'done') status[step] = 'check'
  return status
}
