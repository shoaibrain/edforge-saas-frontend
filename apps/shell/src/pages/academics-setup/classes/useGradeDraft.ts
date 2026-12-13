import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { GRADE_LEVEL_OPTIONS, GRADE_LEVEL_DESCRIPTOR_CATALOG, GRADE_RANGE_TO_DESCRIPTOR } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { useArchetype } from '@/lib/settings/archetype'
import { gradeCodesFor } from '@/lib/settings/archetype-options'
import { useSchedulingAccess } from '@/lib/scheduling/access'
import { gradeLabel } from '@/components/settings/school-wizard/school-wizard.labels'
import type { ClassesData } from './useClassesData'
import { currentShift } from './shift-move'
import { useSaveGrade } from './useGradeWrites'

const DESCRIPTORS = new Map(GRADE_LEVEL_DESCRIPTOR_CATALOG.entries.map((e) => [e.code, e]))
const NAME_MAX = 50

/** How reports name a grade code (read only: set by the code, never by the school's name for it). */
export function reportedAs(code: string, language: string): { code: string; name: string } | null {
  const descriptor = GRADE_RANGE_TO_DESCRIPTOR[code as keyof typeof GRADE_RANGE_TO_DESCRIPTOR]
  const entry = descriptor ? DESCRIPTORS.get(descriptor) : undefined
  if (!descriptor || !entry) return null
  return { code: descriptor, name: (language.startsWith('ne') ? entry.displayName['ne-NP'] : undefined) ?? entry.displayName.en }
}

/** Grade codes the school can add: the archetype's (the whole catalog without one), less those it has. */
export function addableCodes(archetypeCodes: readonly string[] | null, enabled: readonly string[]): string[] {
  const have = new Set(enabled)
  return GRADE_LEVEL_OPTIONS.map((o) => o.value as string).filter((code) => !have.has(code) && (!archetypeCodes || archetypeCodes.includes(code)))
}

export type DraftProblem = 'pickGrade' | 'nameTaken' | 'nameLong'

/** The grade form's draft: one grade (`code`), or a new one (`code` null) from `addable`. */
export function useGradeDraft(data: ClassesData, schoolId: string, code: string | null, onDone: () => void) {
  const { t, i18n } = useTranslation('settings')
  const { t: ts } = useTranslation('scheduling')
  const language = i18n.language
  const archetype = useArchetype()
  const canEditGrades = usePermission('edit', 'gradelevels', schoolId)
  const canEditShift = useSchedulingAccess(schoolId).canEditBell
  const adding = code === null
  const addable = useMemo(() => (adding ? addableCodes(gradeCodesFor(archetype), data.enabled) : []), [adding, archetype, data.enabled])
  const row = code ? data.rows.find((r) => r.code === code) : undefined

  const [picked, setPicked] = useState<string>('')
  const gradeCode = code ?? picked
  const [name, setName] = useState(() => (code ? data.nameOf(code) : ''))
  const initialShift = code ? currentShift(data.shiftOptions, code)?.bellScheduleId : data.shiftOptions.find((o) => o.isDefault)?.bellScheduleId
  const [shiftId, setShiftId] = useState<string | undefined>(initialShift)
  const [tried, setTried] = useState(false)
  const save = useSaveGrade({ schoolId, enabled: data.enabled, labels: data.labels, shiftOptions: data.shiftOptions })

  const catalogName = gradeCode ? gradeLabel(t, gradeCode) : ''
  const shownName = name.trim() || catalogName
  const others = data.rows.filter((r) => r.code !== gradeCode).map((r) => r.name.trim().toLowerCase())
  const problems: DraftProblem[] = [
    ...(adding && !picked ? (['pickGrade'] as const) : []),
    ...(shownName && others.includes(shownName.toLowerCase()) ? (['nameTaken'] as const) : []),
    ...(name.trim().length > NAME_MAX ? (['nameLong'] as const) : []),
  ]
  const shift = data.shiftOptions.find((o) => o.bellScheduleId === shiftId)

  function submit(confirmBandOverlap = false) {
    setTried(true)
    if (problems.length > 0 || save.isPending) return
    const shiftChanged = canEditShift && !!shiftId && shiftId !== initialShift
    save.mutate(
      {
        code: gradeCode,
        adding,
        name: canEditGrades ? name : (code ? data.nameOf(code) : ''),
        catalogName,
        language,
        ...(shiftChanged || (adding && canEditShift && shift && !shift.isDefault) ? { shiftId } : {}),
        confirmBandOverlap,
      },
      {
        onSuccess: () => {
          toast.success(ts(adding ? 'classes.form.added' : 'classes.form.saved', { name: shownName }))
          onDone()
        },
      },
    )
  }

  return {
    adding,
    addable,
    code: gradeCode,
    row,
    picked,
    pick: (value: string) => {
      setPicked(value)
      if (!name.trim() || name === (picked ? gradeLabel(t, picked) : '')) setName(gradeLabel(t, value))
    },
    name,
    setName,
    shownName,
    catalogName,
    shiftId,
    setShiftId,
    shift,
    problems,
    shownProblems: tried ? problems : problems.filter((p) => p !== 'pickGrade'),
    canEditGrades,
    canEditShift,
    reported: gradeCode ? reportedAs(gradeCode, language) : null,
    language,
    save,
    submit,
  }
}

export type GradeDraft = ReturnType<typeof useGradeDraft>
