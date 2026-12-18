/**
 * The standards a course covers, picked from the school's catalogue (shown
 * only while `acadStandards` is on). The list offers standards for the
 * course's grades and standards with no grade; each pick shows as a chip to
 * remove. The form saves them as `learningStandardIds`.
 */
import { X } from 'lucide-react'
import { Combobox, cn, focusRingInset } from '@edforge/ui'
import { useLearningStandards } from '../../../hooks/useStandards'
import { normalise } from '../../../lib/school/standards'

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface CourseStandardsPickerProps {
  schoolId: string
  grades: readonly string[]
  value: readonly string[]
  onChange: (ids: string[]) => void
  t: Translate
}

export function CourseStandardsPicker({ schoolId, grades, value, onChange, t }: CourseStandardsPickerProps) {
  const k = (key: string, values?: Record<string, unknown>) => t(`curriculumModule.coursePage.standards.${key}`, values)
  const catalogue = useLearningStandards(schoolId)
  const all = catalogue.data?.items ?? []
  const byId = new Map(all.map((s) => [s.learningStandardId, s]))
  const wanted = new Set(grades.map(normalise))
  const options = all
    .filter((s) => !value.includes(s.learningStandardId))
    .filter((s) => s.gradeLevels.length === 0 || wanted.size === 0 || s.gradeLevels.some((g) => wanted.has(normalise(g))))
    .map((s) => ({ value: s.learningStandardId, label: s.learningStandardItemCode, description: s.description }))

  return (
    <div className="flex flex-col gap-2">
      <Combobox
        label={k('label')}
        helperText={catalogue.isError ? k('failed') : k('help')}
        options={options}
        value={null}
        onChange={(id) => id && onChange([...value, id])}
        placeholder={k('placeholder')}
        emptyMessage={all.length ? k('empty') : k('noCatalogue')}
        loading={catalogue.isLoading}
      />
      {value.length === 0 ? (
        <p className="text-sm text-[rgb(var(--text-tertiary))]">{k('none')}</p>
      ) : (
        <ul aria-label={k('label')} className="flex flex-wrap gap-1.5">
          {value.map((id) => {
            const s = byId.get(id)
            const code = s?.learningStandardItemCode ?? (catalogue.isLoading ? '…' : k('unknown'))
            return (
              <li key={id} title={s?.description} className="inline-flex h-7 items-center gap-1 rounded-full bg-[rgb(var(--area-academics-soft))] pl-2.5 pr-1 text-xs font-semibold text-[rgb(var(--area-academics-ink))]">
                <span className="font-mono">{code}</span>
                <button
                  type="button"
                  aria-label={k('remove', { code })}
                  onClick={() => onChange(value.filter((x) => x !== id))}
                  className={cn('grid h-5 w-5 place-items-center rounded-full hover:bg-[rgb(var(--background-secondary))]', focusRingInset)}
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
