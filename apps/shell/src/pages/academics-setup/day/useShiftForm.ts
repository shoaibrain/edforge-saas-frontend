import { useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { retrySingleHolder } from '@edforge/api-client'
import { isBreak, toMinutes, type BellBlock } from '@edforge/ui'
import type { BellScheduleResponseDto } from '@edforge/types/scheduling'
import { classPeriodKeys, useClassPeriods } from '@/hooks/useClassPeriods'
import { useApplyBellSchedulePreset } from '@/hooks/useBellSchedules'
import { REFUSAL_SHOWN } from '@/hooks/useWriteErrorToast'
import { createBellSchedule, setDefaultBellSchedule, updateBellSchedule } from '@/services/bell-schedule.service'
import { createClassPeriod, updateClassPeriod } from '@/services/class-period.service'
import { getSchoolTimetablePage } from '@/services/timetable.service'
import { invalidateAfterBellWrite } from '@/lib/scheduling/invalidate'
import { writeOnLatestGrades } from './latest-grades'
import {
  addBlock,
  draftFromBell,
  gradeMoves,
  isGraded,
  planShiftSave,
  problemsOf,
  rebind,
  removeBlock,
  shiftBlocks,
  type BlockNames,
  type PeriodWrite,
  type ShiftBlock,
  type ShiftContext,
  type ShiftDraft,
} from './shift-draft'
import { runShiftSave, type ShiftSaveResult, type ShiftWriteApi } from './shift-writes'

export interface ShiftFailure {
  error: unknown
  /** Periods saved before the failing step. */
  savedPeriods: string[]
}

export interface Rename {
  from: string
  to: string
  /** Classrooms meeting in the period today, when the school's timetable for today could be read whole. */
  classrooms: number | null
}

export interface UseShiftFormArgs {
  schoolId: string
  bell: BellScheduleResponseDto | null
  /** The draft a new shift starts from (new timings for another shift). */
  initial?: ShiftDraft
  bells: readonly BellScheduleResponseDto[]
  today: string
  names: BlockNames
  /** Asked before a save that renames periods; false cancels the save. */
  confirmRenames: (renames: Rename[]) => Promise<boolean>
  /** Asked when the bell would end other bells in the past; false keeps it unsaved. */
  confirmBackdated: (error: unknown) => Promise<boolean>
  /** Asked when a school-wide bell would end shift bells; false keeps it unsaved. */
  confirmSupersede: (error: unknown) => Promise<boolean>
  onSaved: (result: Extract<ShiftSaveResult, { ok: true }>) => void
  /** A new shift was made from the school's preset. */
  onStarted: (bell: BellScheduleResponseDto) => void
}

const periodUseKey = (schoolId: string, date: string) => ['academics-setup', 'day', 'period-use', schoolId, date] as const

export function useShiftForm({ schoolId, bell, initial, bells, today, names, confirmRenames, confirmBackdated, confirmSupersede, onSaved, onStarted }: UseShiftFormArgs) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<ShiftDraft>(() => initial ?? draftFromBell(bell))
  const [tried, setTried] = useState(false)
  // The grades this shift listed when it was opened.
  const [openedGrades] = useState<string[]>(() => bell?.gradeLevels ?? [])
  const [selected, setSelected] = useState<string | undefined>(() => (initial ?? draftFromBell(bell)).blocks.find((b) => !isBreak(b))?.id)
  const [failure, setFailure] = useState<ShiftFailure | null>(null)
  const periods = useClassPeriods(schoolId)

  const ctx = useMemo<ShiftContext>(() => ({ self: bell, bells, periods: periods.data?.items ?? [], today }), [bell, bells, periods.data, today])
  const plan = useMemo(() => planShiftSave(draft, ctx), [draft, ctx])
  const problems = useMemo(() => problemsOf(draft, ctx, plan.periods), [draft, ctx, plan.periods])
  const moves = useMemo(() => gradeMoves(draft, ctx), [draft, ctx])

  const api: ShiftWriteApi = {
    createPeriod: (body) => createClassPeriod(schoolId, body, REFUSAL_SHOWN),
    updatePeriod: (id, body) => updateClassPeriod(schoolId, id, body, REFUSAL_SHOWN),
    createBell: (body) => (body.isDefault ? retrySingleHolder(() => createBellSchedule(schoolId, body, REFUSAL_SHOWN)) : createBellSchedule(schoolId, body, REFUSAL_SHOWN)),
    updateBell: (id, body) => {
      const update = (next: typeof body) => updateBellSchedule(schoolId, id, next, REFUSAL_SHOWN)
      if (!body.gradeLevels) return update(body)
      // A release writes its `after` list, or its `before` list when putting the grades back.
      const release = plan.releases.find((r) => r.bellScheduleId === id)
      const [from, to] = !release ? [openedGrades, body.gradeLevels] : body.gradeLevels === release.before ? [release.after, release.before] : [release.before, release.after]
      return writeOnLatestGrades(schoolId, id, from, to, (grades) => update({ ...body, ...grades }))
    },
    setDefault: (id) => retrySingleHolder(() => setDefaultBellSchedule(schoolId, id, REFUSAL_SHOWN)),
    confirmBackdated,
    confirmSupersede,
  }

  const save = useMutation({
    mutationFn: () => runShiftSave(plan, api),
    onSettled: () =>
      Promise.all([invalidateAfterBellWrite(queryClient, schoolId), queryClient.invalidateQueries({ queryKey: classPeriodKeys.list(schoolId) })]),
  })
  const preset = useApplyBellSchedulePreset(schoolId)

  /** Classrooms meeting in each period today, from the first page of the school's timetable; null when that page isn't the whole day. */
  const periodUse = async (): Promise<Map<string, number> | null> => {
    try {
      const page = await queryClient.fetchQuery({
        queryKey: periodUseKey(schoolId, today),
        queryFn: () => getSchoolTimetablePage(schoolId, today),
        staleTime: 60 * 1000,
      })
      if (page.nextCursor) return null
      const sections = new Map<string, Set<string>>()
      for (const p of page.periods) sections.set(p.classPeriodId, (sections.get(p.classPeriodId) ?? new Set()).add(p.sectionId))
      return new Map([...sections].map(([id, s]) => [id, s.size]))
    } catch {
      return null
    }
  }

  const renamesOf = async (writes: readonly PeriodWrite[]): Promise<Rename[]> => {
    const renamed = writes.filter((w) => w.renamedFrom !== undefined)
    if (renamed.length === 0) return []
    const use = await periodUse()
    return renamed.map((w) => ({ from: w.renamedFrom!, to: w.name, classrooms: use ? (use.get(w.periodId!) ?? 0) : null }))
  }

  const submit = async () => {
    setTried(true)
    setFailure(null)
    if (problems.length > 0 || !periods.isSuccess || save.isPending) return
    const renames = await renamesOf(plan.periods)
    if (renames.length > 0 && !(await confirmRenames(renames))) return
    const result = await save.mutateAsync()
    if (result.ok) onSaved(result)
    else setFailure({ error: result.error, savedPeriods: result.savedPeriods })
  }

  const startFromPreset = (type: 'academic' | 'exam_day') => {
    setTried(true)
    setFailure(null)
    if (problems.some((p) => p.kind === 'nameMissing' || p.kind === 'nameLong' || p.kind === 'nameTaken')) return
    preset.mutate(
      { type, effectiveDate: today, bellScheduleName: draft.name.trim(), isDefault: !isGraded(draft) && draft.makeDefault },
      { onSuccess: onStarted, onError: (error) => setFailure({ error, savedPeriods: [] }) },
    )
  }

  const set = (patch: Partial<ShiftDraft>) => setDraft((d) => ({ ...d, ...patch }))

  const setGrades = (gradeLevels: string[]) =>
    setDraft((d) => {
      if (d.gradeLevels.length > 0 || gradeLevels.length === 0 || (d.startTime && d.endTime) || d.blocks.length === 0) return { ...d, gradeLevels }
      const starts = d.blocks.map((b) => b.startTime).sort()
      const ends = d.blocks.map((b) => b.endTime).sort()
      return { ...d, gradeLevels, startTime: d.startTime || starts[0]!, endTime: d.endTime || ends[ends.length - 1]! }
    })

  const setBlocks = (next: BellBlock[]) => setDraft((d) => ({ ...d, blocks: rebind(d.blocks, next) }))

  const updateBlock = (id: string, patch: Partial<ShiftBlock>) =>
    setDraft((d) => ({ ...d, blocks: d.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)) }))

  const add = (kind: 'period' | 'break', afterId?: string) => {
    const next = addBlock(draft.blocks, kind, names, draft.startTime, afterId)
    set({ blocks: next.blocks })
    setSelected(next.id)
  }

  const remove = (id: string) => {
    setDraft((d) => ({ ...d, blocks: removeBlock(d.blocks, id) }))
    setSelected(undefined)
  }

  /** A new start moves the whole day with it (a shorter winter morning keeps its periods). */
  const setStart = (startTime: string) =>
    setDraft((d) => {
      const hhmm = /^\d{2}:\d{2}$/
      const from = hhmm.test(d.startTime) ? d.startTime : ''
      const delta = from && hhmm.test(startTime) ? toMinutes(startTime) - toMinutes(from) : 0
      return { ...d, startTime, blocks: shiftBlocks(d.blocks, delta) }
    })

  return {
    draft,
    set,
    setGrades,
    setBlocks,
    setStart,
    updateBlock,
    add,
    remove,
    selected,
    setSelected,
    ctx,
    plan,
    problems,
    shownProblems: tried ? problems : [],
    moves,
    periods,
    failure,
    saving: save.isPending,
    starting: preset.isPending,
    submit,
    startFromPreset,
  }
}

export type ShiftForm = ReturnType<typeof useShiftForm>
