/**
 * useSchoolGradeOptions — finance-app local mirror of academics-app
 * `useSchoolEnabledGradeOptions` (Sprint B.3 lift-to-shared-package is
 * deferred; an inline copy keeps the Sprint B chip work unblocked
 * without spinning a new workspace package this turn).
 *
 * Resolution order matches the academics hook:
 *   1. `school.enabledGradeLevels` (non-empty array)
 *   2. `school.gradeRange` → derive via shared-types getGradeLevelsInRange
 *   3. Full GRADE_LEVEL_OPTIONS catalog (safer than an empty dropdown)
 *
 * The grades come from the shell's boot school list when its row names
 * them; otherwise from the identity `/schools/:schoolId` endpoint (same
 * shape, same `['school', id]` cache entry as the shell).
 */

import { useMemo } from 'react'
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { apiGet } from '@edforge/api-client'
import { getGradeLevelsInRange, type GradeLevel, type SchoolResponseDto } from '@aibrains/shared-types'

/** What this hook reads of a school; the boot list carries only some of it. */
type SchoolRead = Partial<Pick<SchoolResponseDto, 'schoolId' | 'name' | 'gradeRange'>> & {
  id?: string
  enabledGradeLevels?: string[]
}

interface GradeOption {
  value: string
  label: string
}

/**
 * Canonical 20-code grade catalog. Trimmed mirror of the academics-app
 * `GRADE_LEVEL_OPTIONS` so finance doesn't depend on academics MFE
 * package internals. Order matches the catalog.
 */
const GRADE_LEVEL_OPTIONS: readonly GradeOption[] = [
  { value: 'ECD', label: 'ECD' },
  { value: 'PPC', label: 'PPC' },
  { value: 'PG', label: 'Pre-K (PG)' },
  { value: 'NUR', label: 'Nursery (NUR)' },
  { value: 'LKG', label: 'LKG' },
  { value: 'UKG', label: 'UKG' },
  { value: 'KG', label: 'Kindergarten' },
  { value: '1', label: 'Grade 1' },
  { value: '2', label: 'Grade 2' },
  { value: '3', label: 'Grade 3' },
  { value: '4', label: 'Grade 4' },
  { value: '5', label: 'Grade 5' },
  { value: '6', label: 'Grade 6' },
  { value: '7', label: 'Grade 7' },
  { value: '8', label: 'Grade 8' },
  { value: '9', label: 'Grade 9' },
  { value: '10', label: 'Grade 10' },
  { value: '11', label: 'Grade 11' },
  { value: '12', label: 'Grade 12' },
]

export interface UseSchoolGradeOptionsResult {
  /** Filter chip options — always begins with "All Grades" sentinel. */
  options: { value: string; label: string }[]
  /** Underlying grade codes (no "All" sentinel). */
  gradeCodes: string[]
  isLoading: boolean
  source: 'enabledGradeLevels' | 'gradeRange' | 'fallback'
  /** For a sheet that goes to paper; undefined until the school is read. */
  schoolName?: string
}

export interface UseSchoolGradeOptionsArgs {
  /**
   * Append a "Unknown grade" sentinel to `options[]` that submits the
   * literal value `__UNRESOLVED__`. The finance backend's
   * `listBySchoolAndGrade` (Sprint B.1) accepts this exact literal as
   * the discriminator for "rows whose gradeLevel could not be resolved
   * to a canonical code at issue time" — see
   * `server/application/microservices/finance/src/invoices/invoices.controller.ts`
   * line 47 (`@Query('gradeLevel')`).
   *
   * Only the finance list pages (invoice list + payment list) opt in;
   * other consumers (e.g. the bulk-generate wizard) intentionally do
   * not, because "Unknown" is a filter-only concept — you can't
   * generate an invoice "for the Unknown grade."
   */
  includeUnknownOption?: boolean
}

/**
 * The school as the shell's school list already holds it (`['schools',
 * tenantId]`, read on boot), when that row names its grades. The list has
 * no `gradeRange`, so a school without `enabledGradeLevels` still reads its
 * own record.
 */
export function listedSchool(queryClient: QueryClient, schoolId: string | null): { school: SchoolRead } | undefined {
  if (!schoolId) return undefined
  for (const [, data] of queryClient.getQueriesData<unknown>({ queryKey: ['schools'] })) {
    if (!Array.isArray(data)) continue
    const row = (data as Array<{ id?: string; schoolId?: string; enabledGradeLevels?: unknown } | null>).find((s) => s?.id === schoolId || s?.schoolId === schoolId)
    const grades = row?.enabledGradeLevels
    if (Array.isArray(grades) && grades.length > 0) {
      return { school: { schoolId, enabledGradeLevels: grades.map(String) } }
    }
  }
  return undefined
}

function listedName(queryClient: QueryClient, schoolId: string | null): string | undefined {
  for (const [, data] of queryClient.getQueriesData<unknown>({ queryKey: ['schools'] })) {
    if (!Array.isArray(data)) continue
    const row = (data as Array<{ id?: string; schoolId?: string; name?: string; schoolName?: string } | null>).find((s) => !!schoolId && (s?.id === schoolId || s?.schoolId === schoolId))
    if (row) return row.schoolName ?? row.name
  }
  return undefined
}

export function useSchoolGradeOptions(
  schoolId: string | null,
  args: UseSchoolGradeOptionsArgs = {},
): UseSchoolGradeOptionsResult {
  const queryClient = useQueryClient()
  // The grades come from the boot school list when it has them: no second
  // read of the school. The shared `['school', id]` entry is never seeded
  // with this partial row (Settings reads the full record from it).
  const listedGrades = listedSchool(queryClient, schoolId)?.school.enabledGradeLevels?.join(',')
  const listed = useMemo<SchoolRead | undefined>(
    () => (listedGrades ? { schoolId: schoolId ?? undefined, enabledGradeLevels: listedGrades.split(',') } : undefined),
    [listedGrades, schoolId],
  )
  const { data: record, isLoading } = useQuery({
    queryKey: ['school', schoolId],
    queryFn: () => apiGet<SchoolRead>(`/schools/${schoolId}`),
    enabled: !!schoolId && !listed,
    staleTime: 10 * 60 * 1000,
  })
  const school = record ?? listed
  const schoolName = record?.name ?? listedName(queryClient, schoolId)

  const { gradeCodes, source } = useMemo<{
    gradeCodes: string[]
    source: 'enabledGradeLevels' | 'gradeRange' | 'fallback'
  }>(() => {
    const enabled = school?.enabledGradeLevels
    if (Array.isArray(enabled) && enabled.length > 0) {
      const enabledSet = new Set(enabled.map(String))
      const filtered = GRADE_LEVEL_OPTIONS.map(o => o.value).filter(v => enabledSet.has(v))
      if (filtered.length > 0) {
        return { gradeCodes: filtered, source: 'enabledGradeLevels' }
      }
    }
    const range = school?.gradeRange
    if (range) {
      try {
        const valid = getGradeLevelsInRange(
          range.start as GradeLevel,
          range.end as GradeLevel,
        )
        const validSet = new Set<string>(valid)
        const filtered = GRADE_LEVEL_OPTIONS.map(o => o.value).filter(v => validSet.has(v))
        if (filtered.length > 0) {
          return { gradeCodes: filtered, source: 'gradeRange' }
        }
      } catch {
        // fall through to full catalog
      }
    }
    return { gradeCodes: GRADE_LEVEL_OPTIONS.map(o => o.value), source: 'fallback' }
  }, [school?.enabledGradeLevels, school?.gradeRange])

  const { includeUnknownOption = false } = args
  const options = useMemo(() => {
    const opts = gradeCodes.map(code => {
      const known = GRADE_LEVEL_OPTIONS.find(o => o.value === code)
      return known ?? { value: code, label: code }
    })
    const base = [{ value: '', label: 'All Grades' }, ...opts]
    // Sprint B-tail (PR #341 follow-up + A.5 close): the Unknown sentinel
    // lights up the rows the A.5 backfill flagged as
    // `gradeLevelResolutionStatus: 'unresolved'` — those are absent from
    // GSI14 so the regular grade chips can't surface them. Backend routes
    // the literal `__UNRESOLVED__` to a sparse-status query path.
    if (includeUnknownOption) {
      base.push({ value: '__UNRESOLVED__', label: 'Unknown grade' })
    }
    return base
  }, [gradeCodes, includeUnknownOption])

  return { options, gradeCodes, isLoading, source, schoolName }
}
