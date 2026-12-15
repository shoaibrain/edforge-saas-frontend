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
  studentsByGrade?: Record<string, number> | null
  locked?: boolean
  invalid?: boolean
}

export function ExamGradePicker({ choices, value, onChange, archetype, studentsByGrade, locked, invalid }: ExamGradePickerProps) {
  const { t, formatNumber } = useAcademicsI18n()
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
        const groupStudents = studentsByGrade
          ? row.reduce((sum, c) => sum + (studentsByGrade[c.value] ?? 0), 0)
          : null
        return (
          <div key={group} className="flex flex-col gap-1.5">
            <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
              <span>
                {t(`examModule.form.gradeGroups.${archetypeKey}.${group}`)}
                {groupStudents !== null && groupStudents > 0 && (
                  <span className="ml-1.5 font-normal normal-case tracking-normal text-[rgb(var(--text-tertiary))]">
                    ({k('grades.studentCount', { count: groupStudents, value: formatNumber(groupStudents) })})
                  </span>
                )}
              </span>
              <button
                type="button"
                className="text-xs font-semibold normal-case tracking-normal text-[rgb(var(--tint-ink))] hover:underline"
                onClick={() => onChange(all ? value.filter((v) => !row.some((c) => c.value === v)) : [...new Set([...value, ...row.map((c) => c.value)])])}
              >
                {all ? k('grades.clear') : k('grades.selectAll')}
              </button>
            </div>
            <ChipMultiSelect
              pill
              label={t(`examModule.form.gradeGroups.${archetypeKey}.${group}`)}
              invalid={invalid}
              options={row.map((c) => {
                const count = studentsByGrade?.[c.value]
                return {
                  value: c.value,
                  label: count !== undefined ? `${c.label} (${formatNumber(count)})` : c.label,
                }
              })}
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
