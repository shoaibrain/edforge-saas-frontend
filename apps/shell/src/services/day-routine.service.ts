import { DAY_ROUTINE_BLOCK_KINDS, type DayRoutineBlockDto, type DayRoutineResponseDto } from '@aibrains/shared-types'
import { apiDelete, apiGet, apiPatch, apiPost } from '../lib/api'

export const ROUTINE_BLOCK_KINDS = DAY_ROUTINE_BLOCK_KINDS
export type RoutineBlockKind = DayRoutineBlockDto['kind']

export type RoutineBlock = DayRoutineBlockDto
export type DayRoutine = DayRoutineResponseDto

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
