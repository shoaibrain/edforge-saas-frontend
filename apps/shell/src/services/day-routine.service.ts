import { apiDelete, apiGet, apiPatch, apiPost } from '../lib/api'

export const ROUTINE_BLOCK_KINDS = ['wake', 'prayer', 'study', 'meal', 'rest', 'games', 'school', 'sleep', 'other'] as const
export type RoutineBlockKind = (typeof ROUTINE_BLOCK_KINDS)[number]

export interface RoutineBlock {
  name: string
  startTime: string
  endTime: string
  kind: RoutineBlockKind
}

export interface DayRoutine {
  routineId: string
  schoolId: string
  name: string
  scope: 'hostel' | 'school'
  gradeLevels?: string[]
  weekdays?: number[]
  effectiveDate: string
  endDate?: string
  blocks: RoutineBlock[]
}

export interface DayRoutineInput {
  name: string
  scope: 'hostel' | 'school'
  gradeLevels?: string[]
  weekdays?: number[]
  effectiveDate: string
  endDate?: string | null
  blocks: RoutineBlock[]
}

const base = (schoolId: string) => `/schools/${schoolId}/bell-schedules`
const KIND = { params: { kind: 'routine' } }

export async function getDayRoutines(schoolId: string, date?: string): Promise<DayRoutine[]> {
  const res = await apiGet<{ items: DayRoutine[] }>(base(schoolId), { kind: 'routine', ...(date && { date }) })
  return res.items ?? []
}

export const createDayRoutine = (schoolId: string, body: DayRoutineInput) => apiPost<DayRoutine, DayRoutineInput>(base(schoolId), body, KIND)

export const updateDayRoutine = (schoolId: string, routineId: string, body: Partial<DayRoutineInput>) =>
  apiPatch<DayRoutine, Partial<DayRoutineInput>>(`${base(schoolId)}/${routineId}`, body, KIND)

export const deleteDayRoutine = (schoolId: string, routineId: string) => apiDelete<void>(`${base(schoolId)}/${routineId}`, KIND)
