/**
 * EditDemographicsModal — Student Detail Sprint 3 S3.6
 *
 * PATCH-form for the eight Ed-Fi descriptor fields. Persists via
 * `useUpdateStudentDescriptors` → PATCH /academics/students/:id/descriptors.
 * Backend emits a `student.descriptor.edited` audit event on success (S3.7).
 *
 * Field layout:
 *   - Sex / primary language / mother-tongue: dropdowns sourced from
 *     `listDescriptorUris(type)`, labelled via `getDisplayName(uri, locale)`.
 *   - Disabilities: dynamic array (disability URI + optional notes); +/- rows.
 *   - Ethnicity: free-text URI input (URI shape only — Sprint 6 replaces this
 *     with a catalog dropdown once the ethnicity taxonomy passes legal review).
 *   - Flags: isTransferred (checkbox), belowPovertyLine (checkbox) +
 *     scholarshipCategory shown conditionally when belowPovertyLine is true.
 */

import { useMemo, useRef } from 'react'
import { useForm, useFieldArray, Controller } from 'react-hook-form'
import { Loader2, Plus, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Modal, ModalFooter, Button, Field, Input, Select, Checkbox, Textarea, isVersionConflict } from '@edforge/ui'
import {
  getDisplayName,
  listDescriptorUris,
  type DescriptorLocale,
} from '@aibrains/shared-types'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { useUpdateStudentDescriptors } from '../../../hooks'
import { getStudent, type StudentDescriptorPatchInput } from '../../../services/academics.service'
import { useActiveSchoolId } from '../../../stores/app.store'
import { versionOf } from '../../../lib/school/guardians-now'
import { useAcademicsI18n } from '../../../lib/i18n'
import { isOmitted } from '../../../lib/school/optional-fields'

// ============================================================================
// PROPS
// ============================================================================

export interface EditDemographicsModalProps {
  student: StudentProfileResponseDto
  onClose: () => void
  locale?: DescriptorLocale
}

// ============================================================================
// FORM SHAPE
// ============================================================================

interface FormShape {
  sexDescriptor: string
  languageDescriptor: string
  motherTongueDescriptor: string
  disabilities: Array<{ descriptor: string; notes: string }>
  ethnicityDescriptor: string
  isTransferred: boolean
  belowPovertyLine: boolean
  scholarshipCategory: string
}

function studentToFormDefaults(student: StudentProfileResponseDto): FormShape {
  return {
    sexDescriptor: student.sexDescriptor ?? '',
    languageDescriptor: student.languageDescriptor ?? '',
    motherTongueDescriptor: student.motherTongueDescriptor ?? '',
    disabilities:
      student.disabilities?.map((d) => ({
        descriptor: d.descriptor,
        notes: d.notes ?? '',
      })) ?? [],
    ethnicityDescriptor: student.ethnicityDescriptor ?? '',
    isTransferred: student.isTransferred ?? false,
    belowPovertyLine: student.belowPovertyLine ?? false,
    scholarshipCategory: student.scholarshipCategory ?? '',
  }
}

/**
 * Project the form values back to the PATCH payload. Empty strings become
 * `undefined` (so the backend doesn't receive `""` for optional URIs). Empty
 * disability rows (no descriptor chosen) are dropped. A list or flag the page
 * never received is sent only if the user filled it in.
 */
function formToPatch(form: FormShape, student: StudentProfileResponseDto): StudentDescriptorPatchInput {
  const patch: StudentDescriptorPatchInput = {}

  if (form.sexDescriptor) patch.sexDescriptor = form.sexDescriptor
  if (form.languageDescriptor) patch.languageDescriptor = form.languageDescriptor
  if (form.motherTongueDescriptor) patch.motherTongueDescriptor = form.motherTongueDescriptor
  if (form.ethnicityDescriptor) patch.ethnicityDescriptor = form.ethnicityDescriptor

  const cleanDisabilities = form.disabilities
    .filter((d) => d.descriptor.trim() !== '')
    .map((d) => (d.notes.trim() ? { descriptor: d.descriptor, notes: d.notes } : { descriptor: d.descriptor }))
  if (!isOmitted(student, 'disabilities') && (student.disabilities || cleanDisabilities.length > 0)) {
    patch.disabilities = cleanDisabilities
  }

  if (student.isTransferred !== undefined || form.isTransferred) patch.isTransferred = form.isTransferred
  if (student.belowPovertyLine !== undefined || form.belowPovertyLine) patch.belowPovertyLine = form.belowPovertyLine
  if (form.belowPovertyLine && form.scholarshipCategory) {
    patch.scholarshipCategory = form.scholarshipCategory
  }

  return patch
}

// ============================================================================
// COMPONENT
// ============================================================================

export function EditDemographicsModal({
  student,
  onClose,
  locale = 'en',
}: EditDemographicsModalProps) {
  const { t } = useAcademicsI18n()
  const mutation = useUpdateStudentDescriptors()
  const schoolId = useActiveSchoolId()

  const sexOptions = useMemo(() => listDescriptorUris('SexDescriptor'), [])
  const languageOptions = useMemo(() => listDescriptorUris('LanguageDescriptor'), [])
  const disabilityOptions = useMemo(() => listDescriptorUris('DisabilityDescriptor'), [])

  const loaded = useRef(studentToFormDefaults(student))
  const { register, handleSubmit, control, watch, reset, formState } = useForm<FormShape>({
    defaultValues: loaded.current,
  })

  const disabilitiesArray = useFieldArray({ control, name: 'disabilities' })
  const belowPovertyLine = watch('belowPovertyLine')
  const isSubmitting = mutation.isPending

  const onSubmit = handleSubmit(async (values) => {
    // Read again so the save lands on the record as it is now, and names its version.
    const now = await getStudent(student.studentId, schoolId ?? undefined).catch(() => null)
    if (!now) {
      toast.error(t('studentProfile.guardian.notSaved'))
      return
    }
    const latest = studentToFormDefaults(now as unknown as StudentProfileResponseDto)
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
    // Compared by value: the form's dirty marks miss a removed last row.
    const dirty = (Object.keys(values) as (keyof FormShape)[]).filter((key) => !same(values[key], loaded.current[key]))
    const merged = { ...latest, ...Object.fromEntries(dirty.map((key) => [key, values[key]])) } as FormShape
    if (dirty.some((key) => !same(latest[key], loaded.current[key]) && !same(latest[key], values[key]))) {
      loaded.current = latest
      reset(merged)
      toast.info(t('common:conflict.reloaded'))
      return
    }
    try {
      await mutation.mutateAsync({
        studentId: student.studentId,
        data: formToPatch(merged, now as unknown as StudentProfileResponseDto),
        expectedVersion: versionOf(now),
      })
    } catch (error) {
      // The hook has already said why; what was typed stays for the next save.
      if (isVersionConflict(error)) return
      throw error
    }
    onClose()
  })

  return (
    <Modal presentation="panel"
      open
      onClose={onClose}
      title={t('studentProfile.demographics.editTitle')}
      description={t('studentProfile.demographics.editDescription', {
        student: student.fullName ?? t('studentProfile.demographics.thisStudent'),
      })}
      size="lg"
    >
      <form onSubmit={onSubmit} className="space-y-5">
        {/* Identity descriptors */}
        <section className="space-y-3">
          <h4 className="text-xs font-semibold text-text-tertiary">
            {t('studentProfile.demographics.identity')}
          </h4>

          <Controller
            name="sexDescriptor"
            control={control}
            render={({ field }) => (
              <Select
                label={t('studentProfile.demographics.sex')}
                optionalText={null}
                value={field.value ?? ''}
                onChange={(v) => field.onChange(v ?? '')}
                disabled={isSubmitting}
                options={[
                  { value: '', label: t('studentProfile.demographics.notSpecifiedOption') },
                  ...sexOptions.map((uri) => ({ value: uri, label: getDisplayName(uri, locale) })),
                ]}
              />
            )}
          />

          {!isOmitted(student, 'languageDescriptor') && (
            <Controller
              name="languageDescriptor"
              control={control}
              render={({ field }) => (
                <Select
                  label={t('studentProfile.demographics.primaryLanguage')}
                  optionalText={null}
                  value={field.value ?? ''}
                  onChange={(v) => field.onChange(v ?? '')}
                  disabled={isSubmitting}
                  options={[
                    { value: '', label: t('studentProfile.demographics.notSpecifiedOption') },
                    ...languageOptions.map((uri) => ({ value: uri, label: getDisplayName(uri, locale) })),
                  ]}
                />
              )}
            />
          )}

          {!isOmitted(student, 'motherTongueDescriptor') && (
            <Controller
              name="motherTongueDescriptor"
              control={control}
              render={({ field }) => (
                <Select
                  label={t('studentProfile.demographics.motherTongue')}
                  optionalText={null}
                  value={field.value ?? ''}
                  onChange={(v) => field.onChange(v ?? '')}
                  disabled={isSubmitting}
                  options={[
                    { value: '', label: t('studentProfile.demographics.notSpecifiedOption') },
                    ...languageOptions.map((uri) => ({ value: uri, label: getDisplayName(uri, locale) })),
                  ]}
                />
              )}
            />
          )}

          {!isOmitted(student, 'ethnicityDescriptor') && (
            <Field
              label={t('studentProfile.demographics.ethnicityDescriptorUri')}
              optionalText={null}
              helperText={
                <>
                  {t('studentProfile.demographics.ethnicityHelper')}{' '}
                  {t('studentProfile.demographics.format')}: <code>uri://...</code>
                </>
              }
            >
              <Input
                {...register('ethnicityDescriptor')}
                placeholder="uri://ed-fi.org/EthnicityDescriptor#..."
                disabled={isSubmitting}
              />
            </Field>
          )}

        </section>

        {/* Disabilities */}
        {!isOmitted(student, 'disabilities') && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-text-tertiary">
                {t('studentProfile.demographics.disabilities')}
              </h4>
              <button
                type="button"
                onClick={() => disabilitiesArray.append({ descriptor: '', notes: '' })}
                data-testid="add-disability"
                className="inline-flex items-center gap-1 text-xs text-accent-primary hover:underline"
                disabled={isSubmitting}
              >
                <Plus className="w-3 h-3" aria-hidden /> {t('studentProfile.demographics.addDisability')}
              </button>
            </div>

            {disabilitiesArray.fields.length === 0 && (
              <p className="text-xs italic text-text-tertiary py-1">{t('studentProfile.demographics.noDisabilitiesPeriod')}</p>
            )}

            {disabilitiesArray.fields.map((field, index) => (
              <div
                key={field.id}
                className="grid grid-cols-[1fr,auto] gap-3 items-start border border-border-secondary rounded-lg p-3"
                data-testid={`disability-row-${index}`}
              >
                <div className="space-y-2">
                  <Controller
                    control={control}
                    name={`disabilities.${index}.descriptor`}
                    render={({ field: f }) => (
                      <Select
                        aria-label={t('studentProfile.demographics.disability')}
                        value={f.value ?? ''}
                        onChange={(v) => f.onChange(v ?? '')}
                        disabled={isSubmitting}
                        options={[
                          { value: '', label: t('studentProfile.demographics.selectDisability') },
                          ...disabilityOptions.map((uri) => ({ value: uri, label: getDisplayName(uri, locale) })),
                        ]}
                      />
                    )}
                  />
                  <Textarea
                    {...register(`disabilities.${index}.notes`)}
                    placeholder={t('studentProfile.demographics.disabilityNotesPlaceholder')}
                    rows={2}
                    disabled={isSubmitting}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => disabilitiesArray.remove(index)}
                  aria-label={t('studentProfile.demographics.removeDisability')}
                  className="p-2 rounded-md text-text-tertiary hover:text-[rgb(var(--state-danger-fg))] hover:bg-[rgb(var(--state-danger-bg)/0.18)] transition-colors self-start"
                  disabled={isSubmitting}
                >
                  <Trash2 className="w-4 h-4" aria-hidden />
                </button>
              </div>
            ))}
          </section>
        )}

        {/* Flags */}
        <section className="space-y-3">
          <h4 className="text-xs font-semibold text-text-tertiary">{t('studentProfile.demographics.flags')}</h4>

          <Controller
            name="isTransferred"
            control={control}
            render={({ field }) => (
              <Checkbox
                label={t('studentProfile.demographics.transferredFromAnotherSchool')}
                checked={!!field.value}
                onChange={(e) => field.onChange(e.target.checked)}
                disabled={isSubmitting}
              />
            )}
          />

          {!isOmitted(student, 'belowPovertyLine') && (
            <Controller
              name="belowPovertyLine"
              control={control}
              render={({ field }) => (
                <Checkbox
                  label={t('studentProfile.demographics.belowPovertyLine')}
                  checked={!!field.value}
                  onChange={(e) => field.onChange(e.target.checked)}
                  disabled={isSubmitting}
                />
              )}
            />
          )}

          {belowPovertyLine && !isOmitted(student, 'scholarshipCategory') && (
            <Field label={t('studentProfile.demographics.scholarshipCategory')} optionalText={null}>
              <Input
                {...register('scholarshipCategory')}
                placeholder={t('studentProfile.demographics.scholarshipPlaceholder')}
                disabled={isSubmitting}
              />
            </Field>
          )}
        </section>

        <ModalFooter>
          <Button type="button" variant="ghost" onClick={onClose} disabled={isSubmitting}>
            {t('actions.cancel')}
          </Button>
          <Button type="submit" disabled={isSubmitting || !formState.isDirty}>
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> {t('actions.saving')}
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-1.5" /> {t('actions.saveChanges')}
              </>
            )}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
