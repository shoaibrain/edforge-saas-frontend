/**
 * useScheduleResources Hooks (Sprint 3 - Task 3.12)
 *
 * React Query hooks for cross-service Identity resources
 * (ClassPeriods & Locations) used when creating/editing sections.
 */

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiGet } from '../lib/api'
import { seedFrom, shellKeys } from '../lib/shell-cache'
import {
  getClassPeriods,
  getLocations,
  type ClassPeriodListResponseDto,
  type LocationListResponseDto,
} from '../services/academics.service'

// ============================================================================
// QUERY KEYS
// ============================================================================

export const scheduleResourceKeys = {
  classPeriods: (schoolId: string) => ['class-periods', schoolId] as const,
  bellSchedules: (schoolId: string) => ['bell-schedules', 'academics', schoolId] as const,
  locations: (schoolId: string) => ['locations', schoolId] as const,
}

// ============================================================================
// CLASS PERIODS (from Identity service)
// ============================================================================

export function useSchoolClassPeriods(schoolId: string, enabled = true) {
  const client = useQueryClient()
  return useQuery<ClassPeriodListResponseDto, Error>({
    queryKey: scheduleResourceKeys.classPeriods(schoolId),
    // The bell schedule Today read, when the shell made it.
    ...seedFrom<ClassPeriodListResponseDto>(client, shellKeys.classPeriods(schoolId)),
    queryFn: () => getClassPeriods(schoolId),
    enabled: enabled && !!schoolId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

/** The school's bells, only to tell "no bell" from "a bell whose periods are not class periods yet". */
export function useSchoolBellSchedules(schoolId: string, enabled = true) {
  return useQuery<BellScheduleListLite, Error>({
    queryKey: scheduleResourceKeys.bellSchedules(schoolId),
    queryFn: () => apiGet<BellScheduleListLite>(`/schools/${schoolId}/bell-schedules`),
    enabled: enabled && !!schoolId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

interface BellScheduleListLite {
  items: { bellScheduleId: string; classPeriods?: { isAcademic?: boolean }[] }[]
}

// ============================================================================
// LOCATIONS (from Identity service)
// ============================================================================

export function useSchoolLocations(schoolId: string, enabled = true) {
  return useQuery<LocationListResponseDto, Error>({
    queryKey: scheduleResourceKeys.locations(schoolId),
    queryFn: () => getLocations(schoolId),
    enabled: enabled && !!schoolId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}
