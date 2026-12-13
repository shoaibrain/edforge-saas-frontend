/**
 * Grade chips for the setup forms (shift grades, a grade's classes). Only the
 * school's `enabledGradeLevels` are offered, so a write can never name a
 * grade the school doesn't teach (BELL_UNKNOWN_GRADE). Codes and the school's
 * own names show as saved: never relabelled or normalised.
 */

import { useTranslation } from '@edforge/i18n'
import { cn } from '@edforge/ui'

export interface GradeChip {
  code: string
  label: string
  /** A short hint beside the name, e.g. "from Day shift". */
  note?: string
  /** The grade can't be chosen here; the reason shows in place of the note. */
  disabledReason?: string
}

export interface GradeChipsProps {
  grades: readonly GradeChip[]
  value: readonly string[]
  onChange: (codes: string[]) => void
  /** Accessible name of the group; defaults to "Grades". */
  label?: string
  className?: string
}

export function GradeChips({ grades, value, onChange, label, className }: GradeChipsProps) {
  const { t } = useTranslation('scheduling')
  const chosen = new Set(value)

  if (grades.length === 0) {
    return <p className="text-sm text-[rgb(var(--text-secondary))]">{t('grades.none')}</p>
  }

  const toggle = (grade: GradeChip) => {
    if (grade.disabledReason) return
    onChange(grades.filter((g) => (g.code === grade.code ? !chosen.has(g.code) : chosen.has(g.code))).map((g) => g.code))
  }

  return (
    <div role="group" aria-label={label ?? t('grades.label')} className={cn('flex flex-wrap gap-x-2', className)}>
      {grades.map((grade) => {
        const on = chosen.has(grade.code)
        const disabled = !!grade.disabledReason
        const note = grade.disabledReason ?? grade.note
        return (
          <button
            key={grade.code}
            type="button"
            aria-pressed={on}
            aria-disabled={disabled || undefined}
            onClick={() => toggle(grade)}
            className={cn('group inline-flex h-11 items-center rounded-full outline-none', disabled && 'cursor-not-allowed')}
          >
            <span
              className={cn(
                'inline-flex h-8.5 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition-colors',
                'group-focus-visible:ring-2 group-focus-visible:ring-[rgb(var(--border-focus))] group-focus-visible:ring-offset-2',
                on
                  ? 'border-[rgb(var(--crayon-teal))] bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]'
                  : 'border-[rgb(var(--border-primary)/0.55)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))]',
                !on && !disabled && 'group-hover:bg-[rgb(var(--background-tertiary))]',
                disabled && 'text-[rgb(var(--text-tertiary))]',
              )}
            >
              {grade.label}
              {note && ' '}
              {note && <span className="text-2xs font-medium opacity-80">{note}</span>}
            </span>
          </button>
        )
      })}
    </div>
  )
}
