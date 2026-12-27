/**
 * The grades a school teaches, for every grade picker in the shell and the
 * modules. The codes are the school's own (school-first): nothing here
 * renames or normalises them.
 */

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { GRADE_LEVEL_OPTIONS, getGradeLevelsInRange, type GradeLevel } from '@aibrains/shared-types'
import { apiGet } from '../index'

/** GET /schools/:schoolId — the school's own record, as the server sends it. */
export const schoolProfileKey = (schoolId: string | null | undefined) => ['school', 'profile', schoolId] as const

export type SchoolGradeOption = (typeof GRADE_LEVEL_OPTIONS)[number]

interface SchoolGradeProfile {
  enabledGradeLevels?: unknown[]
  gradeRange?: { start: string; end: string }
  gradeLevelLabels?: Record<string, Record<string, string>>
}

const NO_LABELS: Record<string, Record<string, string>> = {}

export interface SchoolGradeOptions {
  /** The grades to offer, in catalog order. */
  options: readonly SchoolGradeOption[]
  isLoading: boolean
  /** Where `options` came from; only `enabledGradeLevels` is what the server checks grades against. */
  source: 'enabledGradeLevels' | 'gradeRange' | 'fallback'
  /** The school's own names for its grades, by code then locale, as saved. */
  labels: Record<string, Record<string, string>>
  /** The school didn't answer (error, or offline with nothing kept): `options` is a stand-in, never a base to save from. */
  failed: boolean
  retry: () => void
}

/**
 * Resolution, in order:
 *   1. a non-empty `enabledGradeLevels` → those codes;
 *   2. else a legacy `gradeRange` → the codes in that range;
 *   3. else (no school yet, or no data) → the full catalog, so a picker is never empty.
 */
export function useSchoolEnabledGradeOptions(schoolId: string | null): SchoolGradeOptions {
  const { data: profile, isLoading, refetch } = useQuery<SchoolGradeProfile, Error>({
    queryKey: schoolProfileKey(schoolId),
    queryFn: () => apiGet<SchoolGradeProfile>(`/schools/${schoolId}`),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })

  const options = useMemo<readonly SchoolGradeOption[]>(() => {
    const enabled = profile?.enabledGradeLevels
    if (Array.isArray(enabled) && enabled.length > 0) {
      const enabledSet = new Set<string>(enabled.map(String))
      const filtered = GRADE_LEVEL_OPTIONS.filter((o) => enabledSet.has(o.value))
      return filtered.length > 0 ? filtered : GRADE_LEVEL_OPTIONS
    }
    const range = profile?.gradeRange
    if (range) {
      try {
        const validSet = new Set<string>(getGradeLevelsInRange(range.start as GradeLevel, range.end as GradeLevel))
        const filtered = GRADE_LEVEL_OPTIONS.filter((o) => validSet.has(o.value))
        if (filtered.length > 0) return filtered
      } catch {
        // an unknown range falls through to the full catalog
      }
    }
    return GRADE_LEVEL_OPTIONS
  }, [profile?.enabledGradeLevels, profile?.gradeRange])

  const source: SchoolGradeOptions['source'] =
    Array.isArray(profile?.enabledGradeLevels) && profile.enabledGradeLevels.length > 0
      ? 'enabledGradeLevels'
      : profile?.gradeRange
        ? 'gradeRange'
        : 'fallback'

  const failed = !!schoolId && !profile && !isLoading

  return { options, isLoading, source, labels: profile?.gradeLevelLabels ?? NO_LABELS, failed, retry: () => void refetch() }
}
