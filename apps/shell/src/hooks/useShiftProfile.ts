import { useQuery } from '@tanstack/react-query'
import type { ShiftProfileResponseDto } from '@edforge/types/scheduling'
import { getShiftProfile } from '../services/shift-profile.service'

export const shiftProfileKeys = {
  all: ['shift-profile'] as const,
  school: (schoolId: string) => [...shiftProfileKeys.all, schoolId] as const,
  day: (schoolId: string, date: string, gradeLevel?: string) =>
    [...shiftProfileKeys.school(schoolId), date, gradeLevel ?? 'all'] as const,
}

/** `data` is null when the date has no calendar row. */
export function useShiftProfile(schoolId: string, date: string, gradeLevel?: string, enabled = true) {
  return useQuery<ShiftProfileResponseDto | null, Error>({
    queryKey: shiftProfileKeys.day(schoolId, date, gradeLevel),
    queryFn: () => getShiftProfile(schoolId, date, gradeLevel),
    enabled: enabled && !!schoolId && !!date,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}
