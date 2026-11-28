/**
 * Grades sitting the exam (ExamForm step 3): one row per band of the
 * school's own grade codes (custom codes kept, R32), each with Select all /
 * Clear. On IEMIS archetypes each row says which codes report under a
 * different canonical code, in text (reachable by touch and keyboard, R19).
 */
import { ChipMultiSelect, LockedValue } from '@edforge/ui'
import { examGradeGroups, reportedAs, type GradeChoice } from '../../../lib/exams/grades'
import { useAcademicsI18n } from '../../../lib/i18n'

export interface ExamGradePickerProps {
  choices: readonly GradeChoice[]
  value: string[]
  onChange: (next: string[]) => void
  archetype: string | null
  locked?: boolean
  invalid?: boolean
}

export function ExamGradePicker({ choices, value, onChange, archetype, locked, invalid }: ExamGradePickerProps) {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.form.${key}`, o)
  const selected = new Set(value)
  if (locked) {
    return (
      <LockedValue
        label={k('fields.grades')}
        value={choices.filter((c) => selected.has(c.value)).map((c) => c.label).join(', ') || value.join(', ')}
        reason={k('locks.grades')}
      />
    )
  }
  const archetypeKey = archetype === 'PABSON' ? 'PABSON' : 'GENERIC'
  return (
    <div className="flex flex-col gap-3">
      {examGradeGroups(choices).map(({ group, choices: row }) => {
        const all = row.every((c) => selected.has(c.value))
        const hints = row.map((c) => ({ c, code: reportedAs(c.value, archetype) })).filter((x) => x.code)
        return (
          <div key={group} className="flex flex-col gap-1.5">
            <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
              {t(`examModule.form.gradeGroups.${archetypeKey}.${group}`)}
              <button
                type="button"
                className="text-xs font-semibold normal-case tracking-normal text-[rgb(var(--crayon-violet-ink))] hover:underline"
                onClick={() => onChange(all ? value.filter((v) => !row.some((c) => c.value === v)) : [...new Set([...value, ...row.map((c) => c.value)])])}
              >
                {all ? k('grades.clear') : k('grades.selectAll')}
              </button>
            </div>
            <ChipMultiSelect
              label={t(`examModule.form.gradeGroups.${archetypeKey}.${group}`)}
              accent="violet"
              invalid={invalid}
              options={row.map((c) => ({ value: c.value, label: c.label }))}
              value={value.filter((v) => row.some((c) => c.value === v))}
              onChange={(next) => onChange([...value.filter((v) => !row.some((c) => c.value === v)), ...next])}
            />
            {hints.length > 0 && (
              <p className="text-xs text-[rgb(var(--text-tertiary))]">
                {hints.map((h) => k('grades.iemis', { grade: h.c.label, code: h.code })).join(' · ')}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}
