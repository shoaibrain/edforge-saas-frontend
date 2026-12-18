/**
 * Optional course details for the course pages: learning objectives and
 * materials. Both read and write the surrounding react-hook-form context.
 */
import { useFieldArray, useFormContext, SelectField, TextField } from '@edforge/forms'
import { Input } from '@edforge/ui'
import { Plus, X } from 'lucide-react'
import { MATERIAL_TYPE_OPTIONS, type CourseFormData } from '../../../schemas/course.form'
import { useAcademicsI18n } from '../../../lib/i18n'

const MAX_OBJECTIVES = 20

export function ObjectivesInput() {
  const { t, formatNumber } = useAcademicsI18n()
  const { watch, setValue } = useFormContext<CourseFormData>()
  const objectives = watch('objectives') ?? []

  const add = (value: string) => {
    if (value.trim() && objectives.length < MAX_OBJECTIVES) {
      setValue('objectives', [...objectives, value.trim()], { shouldDirty: true })
    }
  }

  return (
    <div>
      <label htmlFor="objective-new" className="mb-2 block text-sm font-medium text-[rgb(var(--text-primary))]">
        {t('curriculumModule.form.learningObjectives')}
      </label>
      {objectives.length > 0 && (
        <ul className="mb-2 flex flex-col gap-1.5">
          {objectives.map((objective, index) => (
            <li
              key={`${index}-${objective}`}
              className="flex items-center gap-2 rounded-lg border border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-tertiary)/0.5)] px-3 py-2 text-sm text-[rgb(var(--text-primary))]"
            >
              <span className="flex-1">{objective}</span>
              <button
                type="button"
                aria-label={t('curriculumModule.form.removeObjective', { objective })}
                onClick={() =>
                  setValue('objectives', objectives.filter((_, i) => i !== index), { shouldDirty: true })
                }
                className="rounded p-0.5 text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--state-danger-fg))]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {objectives.length < MAX_OBJECTIVES && (
        <Input
          id="objective-new"
          placeholder={t('curriculumModule.form.objectivePlaceholder')}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              add(event.currentTarget.value)
              event.currentTarget.value = ''
            }
          }}
        />
      )}
      <p className="mt-1 text-xs text-[rgb(var(--text-tertiary))]">
        {t('curriculumModule.form.objectiveCount', {
          count: formatNumber(objectives.length),
          max: formatNumber(MAX_OBJECTIVES),
        })}
      </p>
    </div>
  )
}

export function MaterialsList() {
  const { t } = useAcademicsI18n()
  const { control } = useFormContext<CourseFormData>()
  const { fields, append, remove } = useFieldArray({ control, name: 'textbooks' })

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-medium text-[rgb(var(--text-primary))]">{t('curriculumModule.form.materialsTitle')}</span>
        <button
          type="button"
          onClick={() => append({ type: 'textbook', title: '', author: '', isbn: '', isRequired: true })}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-[rgb(var(--area-academics-ink))] hover:bg-[rgb(var(--area-academics-soft))]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {t('curriculumModule.form.addMaterial')}
        </button>
      </div>
      {fields.length === 0 ? (
        <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('curriculumModule.form.noMaterials')}</p>
      ) : (
        <div className="flex flex-col gap-3">
          {fields.map((field, index) => (
            <div
              key={field.id}
              className="flex flex-col gap-3 rounded-lg border border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-tertiary)/0.5)] p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
                  {t('curriculumModule.form.materialNumber', { number: index + 1 })}
                </span>
                <button
                  type="button"
                  aria-label={t('curriculumModule.form.removeMaterial', { number: index + 1 })}
                  onClick={() => remove(index)}
                  className="rounded p-1 text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--state-danger-fg))]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <SelectField
                  name={`textbooks.${index}.type`}
                  label={t('curriculumModule.form.materialType')}
                  options={MATERIAL_TYPE_OPTIONS.map((o) => ({ value: o.value, label: t(`curriculumModule.form.materialTypes.${o.value}`) }))}
                />
                <TextField
                  name={`textbooks.${index}.title`}
                  label={t('curriculumModule.form.materialTitle')}
                  placeholder={t('curriculumModule.form.materialTitlePlaceholder')}
                />
                <TextField
                  name={`textbooks.${index}.author`}
                  label={t('curriculumModule.form.materialAuthor')}
                  placeholder={t('curriculumModule.form.materialAuthorPlaceholder')}
                />
                <TextField
                  name={`textbooks.${index}.isbn`}
                  label={t('curriculumModule.form.materialIsbn')}
                  placeholder={t('curriculumModule.form.materialIsbnPlaceholder')}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
