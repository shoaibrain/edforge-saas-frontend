/**
 * Saving a grade from the grade form: its name and, for a new grade, the
 * grade itself through PATCH /schools/:id/grade-levels (the whole list and
 * every saved name go each time: the server replaces both), then its shift
 * through the bells (shift-move.ts).
 */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { UpdateSchoolGradeLevelsDto } from '@aibrains/shared-types'
import { isVersionConflict } from '@edforge/ui'
import { schoolProfileKey } from '@edforge/api-client/school-reads'
import { apiGet } from '@/lib/api'
import { tenantService } from '@/services/tenant.service'
import { useUpdateBellSchedule } from '@/hooks/useBellSchedules'
import { labelKey, orderByCatalog } from './grades'
import { planShiftMove, runShiftMove, type ShiftOption } from './shift-move'
import { getBellSchedules } from '@/services/bell-schedule.service'

type Labels = Record<string, Record<string, string>>

/** The saved names with `code`'s name in `language` set to `name`; a blank name or the catalog name clears it. */
export function nextLabels(labels: Labels, code: string, language: string, name: string, catalogName: string, enabled: readonly string[]): Labels {
  const keep = new Set(enabled)
  const next: Labels = {}
  for (const [c, byLocale] of Object.entries(labels)) if (keep.has(c)) next[c] = { ...byLocale }
  const key = labelKey(next[code], language) ?? language
  const trimmed = name.trim()
  if (!trimmed || trimmed === catalogName) {
    if (next[code]) delete next[code][key]
  } else {
    next[code] = { ...next[code], [key]: trimmed }
  }
  if (next[code] && Object.keys(next[code]).length === 0) delete next[code]
  return next
}

function sameLabels(a: Labels, b: Labels): boolean {
  const codes = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const code of codes) {
    const x = a[code] ?? {}
    const y = b[code] ?? {}
    const keys = new Set([...Object.keys(x), ...Object.keys(y)])
    for (const k of keys) if (x[k] !== y[k]) return false
  }
  return true
}

interface SavedGrades {
  enabledGradeLevels?: (string | number)[]
  gradeLevelLabels?: Labels
  version?: number
}

/**
 * The list and names go whole, so they are built on what is saved now, not on
 * what the page loaded: a grade someone else added since stays.
 */
async function writeOnLatest(
  schoolId: string,
  shown: readonly string[],
  body: (saved: { enabled: readonly string[]; labels: Labels }) => UpdateSchoolGradeLevelsDto,
): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    const saved = await apiGet<SavedGrades>(`/schools/${schoolId}`)
    const enabled = saved.enabledGradeLevels?.length ? saved.enabledGradeLevels.map(String) : shown
    try {
      await tenantService.patchSchoolGradeLevels(schoolId, {
        ...body({ enabled, labels: saved.gradeLevelLabels ?? {} }),
        ...(saved.version !== undefined && { expectedVersion: saved.version }),
      })
      return
    } catch (err) {
      if (attempt >= 3 || !isVersionConflict(err)) throw err
    }
  }
}

export interface GradeSave {
  code: string
  /** True when the grade is being added to the school. */
  adding: boolean
  name: string
  catalogName: string
  language: string
  /** The shift to follow; undefined leaves it. */
  shiftId?: string
  confirmBandOverlap?: boolean
}

export interface GradeWriteContext {
  schoolId: string
  enabled: readonly string[]
  labels: Labels
  shiftOptions: readonly ShiftOption[]
}

export function useSaveGrade({ schoolId, enabled, labels, shiftOptions }: GradeWriteContext) {
  const queryClient = useQueryClient()
  const updateBell = useUpdateBellSchedule(schoolId)
  return useMutation({
    mutationFn: async (save: GradeSave) => {
      const listFrom = (codes: readonly string[]) => orderByCatalog(save.adding ? [...codes, save.code] : codes)
      const shown = nextLabels(labels, save.code, save.language, save.name, save.catalogName, listFrom(enabled))
      const renamed = !sameLabels(shown, nextLabels(labels, '', save.language, '', '', listFrom(enabled)))
      if (save.adding || renamed) {
        await writeOnLatest(schoolId, enabled, (saved) => {
          const list = listFrom(saved.enabled)
          return {
            enabledGradeLevels: list,
            gradeLevelLabels: renamed
              ? nextLabels(saved.labels, save.code, save.language, save.name, save.catalogName, list)
              : nextLabels(saved.labels, '', save.language, '', '', list),
            ...(save.confirmBandOverlap ? { confirmBandOverlap: true } : {}),
          }
        })
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: schoolProfileKey(schoolId) }),
          queryClient.invalidateQueries({ queryKey: ['school', schoolId] }),
        ])
      }
      if (save.shiftId) {
        // The move is planned on the shifts as saved now, and each write is refused if one moves again.
        const bells = (await getBellSchedules(schoolId)).items as Array<{ bellScheduleId: string; gradeLevels?: string[]; version?: number }>
        const latest = new Map(bells.map((b) => [b.bellScheduleId, b]))
        const options = shiftOptions.map((o) => ({ ...o, gradeLevels: latest.has(o.bellScheduleId) ? (latest.get(o.bellScheduleId)!.gradeLevels ?? []) : o.gradeLevels }))
        const versions = new Map(bells.map((b) => [b.bellScheduleId, b.version]))
        const plan = planShiftMove(options, save.code, save.shiftId)
        await runShiftMove(plan, options, async ({ bellScheduleId, gradeLevels }) => {
          const version = versions.get(bellScheduleId)
          const saved = await updateBell.mutateAsync({ bellScheduleId, data: { gradeLevels, ...(version !== undefined && { expectedVersion: version }) } as { gradeLevels: string[] } })
          versions.set(bellScheduleId, (saved as { version?: number } | undefined)?.version)
        })
      }
    },
  })
}
