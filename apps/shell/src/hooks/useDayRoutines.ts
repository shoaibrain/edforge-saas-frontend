import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createDayRoutine,
  deleteDayRoutine,
  getDayRoutines,
  updateDayRoutine,
  type DayRoutine,
  type DayRoutineInput,
} from '../services/day-routine.service'

export const dayRoutineKeys = {
  all: ['day-routines'] as const,
  school: (schoolId: string) => [...dayRoutineKeys.all, schoolId] as const,
  on: (schoolId: string, date: string) => [...dayRoutineKeys.school(schoolId), 'on', date] as const,
}

export function useDayRoutines(schoolId: string, enabled: boolean) {
  return useQuery<DayRoutine[], Error>({
    queryKey: dayRoutineKeys.school(schoolId),
    queryFn: () => getDayRoutines(schoolId),
    enabled: enabled && !!schoolId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

export function useDayRoutinesOn(schoolId: string, date: string, enabled: boolean) {
  return useQuery<DayRoutine[], Error>({
    queryKey: dayRoutineKeys.on(schoolId, date),
    queryFn: () => getDayRoutines(schoolId, date),
    enabled: enabled && !!schoolId && !!date,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: false,
  })
}

export function useDayRoutineWrites(schoolId: string) {
  const qc = useQueryClient()
  const done = () => qc.invalidateQueries({ queryKey: dayRoutineKeys.school(schoolId) })
  return {
    save: useMutation({
      mutationFn: ({ routineId, body }: { routineId?: string; body: DayRoutineInput }) =>
        routineId ? updateDayRoutine(schoolId, routineId, body) : createDayRoutine(schoolId, body),
      onSuccess: done,
    }),
    remove: useMutation({ mutationFn: (routineId: string) => deleteDayRoutine(schoolId, routineId), onSuccess: done }),
  }
}
