import type { DayRoutineInput, RoutineBlock } from '@/services/day-routine.service'

export interface RoutineDraft {
  name: string
  scope: 'hostel' | 'school'
  grades: string
  weekdays: number[]
  effectiveDate: string
  endDate: string
  blocks: RoutineBlock[]
}

export const EMPTY_BLOCK: RoutineBlock = { name: '', startTime: '', endTime: '', kind: 'other' }

export const emptyRoutine = (today: string): RoutineDraft => ({ name: '', scope: 'hostel', grades: '', weekdays: [], effectiveDate: today, endDate: '', blocks: [{ ...EMPTY_BLOCK }] })

export function routineProblems(d: RoutineDraft): string[] {
  const out: string[] = []
  if (!d.name.trim()) out.push('name')
  if (!d.effectiveDate) out.push('effectiveDate')
  if (d.endDate && d.effectiveDate && d.endDate < d.effectiveDate) out.push('endBeforeStart')
  if (d.blocks.length === 0) out.push('noBlocks')
  if (d.blocks.some((b) => !b.name.trim() || !b.startTime || !b.endTime)) out.push('blockIncomplete')
  else if (d.blocks.some((b) => b.startTime === b.endTime)) out.push('blockZero')
  return out
}

export function routineInput(d: RoutineDraft, editing: boolean): DayRoutineInput {
  const grades = d.grades.split(',').map((g) => g.trim()).filter(Boolean)
  return {
    name: d.name.trim(),
    scope: d.scope,
    ...(grades.length > 0 ? { gradeLevels: grades } : {}),
    ...(d.weekdays.length > 0 ? { weekdays: [...d.weekdays].sort((a, b) => a - b) } : {}),
    effectiveDate: d.effectiveDate,
    ...(d.endDate ? { endDate: d.endDate } : editing ? { endDate: null } : {}),
    blocks: d.blocks.map((b) => ({ ...b, name: b.name.trim() })),
  }
}
