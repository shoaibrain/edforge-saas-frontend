/**
 * The student's demographics, edited from the record's More menu: sex,
 * languages, ethnicity, disabilities and the reporting flags the IEMIS
 * returns read. Each choice comes from the Ed-Fi descriptor catalogs; the
 * server audits every edit.
 */
import { useMemo } from 'react'
import { Controller, useFieldArray, useForm } from 'react-hook-form'
import { Plus, Trash2 } from 'lucide-react'
import { getDisplayName, listDescriptorUris, type DescriptorLocale, type DescriptorType, type StudentProfileResponseDto } from '@aibrains/shared-types'
import { Button, Checkbox, Field, Input, Modal, ModalFooter, Select, Textarea } from '@edforge/ui'
import { useUpdateStudentDescriptors } from '../../../hooks/useStudents'
import type { StudentDescriptorPatchInput } from '../../../services/academics.service'
import { useAcademicsI18n } from '../../../lib/i18n'

interface Form {
  sexDescriptor: string
  languageDescriptor: string
  motherTongueDescriptor: string
  ethnicityDescriptor: string
  disabilities: { descriptor: string; notes: string }[]
  isTransferred: boolean
  belowPovertyLine: boolean
  scholarshipCategory: string
}

const MAX_DISABILITIES = 8

function defaultsOf(s: StudentProfileResponseDto): Form {
  return {
    sexDescriptor: s.sexDescriptor ?? '',
    languageDescriptor: s.languageDescriptor ?? '',
    motherTongueDescriptor: s.motherTongueDescriptor ?? '',
    ethnicityDescriptor: s.ethnicityDescriptor ?? '',
    disabilities: (s.disabilities ?? []).map((d) => ({ descriptor: d.descriptor, notes: d.notes ?? '' })),
    isTransferred: s.isTransferred ?? false,
    belowPovertyLine: s.belowPovertyLine ?? false,
    scholarshipCategory: s.scholarshipCategory ?? '',
  }
}

/** Blank choices are left out, so a field the school never set stays unset. */
function demographicsPatch(f: Form): StudentDescriptorPatchInput {
  return {
    ...(f.sexDescriptor && { sexDescriptor: f.sexDescriptor }),
    ...(f.languageDescriptor && { languageDescriptor: f.languageDescriptor }),
    ...(f.motherTongueDescriptor && { motherTongueDescriptor: f.motherTongueDescriptor }),
    ...(f.ethnicityDescriptor && { ethnicityDescriptor: f.ethnicityDescriptor }),
    disabilities: f.disabilities.filter((d) => d.descriptor).map((d) => (d.notes.trim() ? { descriptor: d.descriptor, notes: d.notes.trim() } : { descriptor: d.descriptor })),
    isTransferred: f.isTransferred,
    belowPovertyLine: f.belowPovertyLine,
    ...(f.belowPovertyLine && f.scholarshipCategory.trim() && { scholarshipCategory: f.scholarshipCategory.trim() }),
  }
}

const GROUP_TITLE = 'm-0 text-base font-semibold text-text-primary'

export function DemographicsSheet({ student, schoolId, onClose }: { student: StudentProfileResponseDto; schoolId: string; onClose: () => void }) {
  const { t, locale } = useAcademicsI18n()
  const k = (key: string) => t(`studentRecord.demographics.${key}`)
  const lang: DescriptorLocale = locale.startsWith('ne') ? 'ne-NP' : 'en'
  const save = useUpdateStudentDescriptors()
  const { control, register, handleSubmit, watch, formState } = useForm<Form>({ defaultValues: defaultsOf(student) })
  const disabilities = useFieldArray({ control, name: 'disabilities' })
  const poor = watch('belowPovertyLine')
  const busy = save.isPending

  const options = useMemo(() => {
    const of = (type: DescriptorType) => listDescriptorUris(type).map((uri) => ({ value: uri, label: getDisplayName(uri, lang) }))
    return { sex: of('SexDescriptor'), language: of('LanguageDescriptor'), ethnicity: of('EthnicityDescriptor'), disability: of('DisabilityDescriptor') }
  }, [lang])
  const scholarshipStored = !!student.scholarshipCategory?.trim()
  const povertyLocked = scholarshipStored && !!student.belowPovertyLine
  const stored = defaultsOf(student)
  const anyChoiceStored = !!(stored.sexDescriptor || stored.languageDescriptor || stored.motherTongueDescriptor || stored.ethnicityDescriptor)

  // A blank choice is left out of the save, and the server cannot unset a field, so a choice
  // that is already recorded is only offered other values.
  const choice = (name: 'sexDescriptor' | 'languageDescriptor' | 'motherTongueDescriptor' | 'ethnicityDescriptor', label: string, list: { value: string; label: string }[]) => {
    const current = stored[name]
    const offered = current && !list.some((o) => o.value === current) ? [{ value: current, label: getDisplayName(current, lang) }, ...list] : list
    return (
      <Controller
        name={name}
        control={control}
        render={({ field }) => (
          <Select label={label} optionalText={null} value={field.value} onChange={(v) => field.onChange(v ?? '')} disabled={busy} options={current ? offered : [{ value: '', label: k('notSet') }, ...offered]} />
        )}
      />
    )
  }

  const onSubmit = handleSubmit(async (values) => {
    await save.mutateAsync({ studentId: student.studentId, schoolId, data: demographicsPatch(values) })
    onClose()
  })

  return (
    <Modal presentation="panel" open onClose={onClose} closeDisabled={busy} title={k('title')} description={k('body')} size="lg">
      <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-6">
        <section className="flex flex-col gap-3">
          <h3 className={GROUP_TITLE}>{k('person')}</h3>
          {anyChoiceStored && <p className="m-0 text-sm text-text-secondary">{k('cannotClear')}</p>}
          {choice('sexDescriptor', k('sex'), options.sex)}
          {choice('languageDescriptor', k('language'), options.language)}
          {choice('motherTongueDescriptor', k('motherTongue'), options.language)}
          {choice('ethnicityDescriptor', k('ethnicity'), options.ethnicity)}
        </section>

        <section className="flex flex-col gap-3">
          <h3 className={GROUP_TITLE}>{k('disabilities')}</h3>
          {disabilities.fields.length === 0 && <p className="m-0 text-sm text-text-secondary">{k('noDisabilities')}</p>}
          {disabilities.fields.map((row, i) => (
            <div key={row.id} className="flex items-start gap-2 rounded-xl bg-background-tertiary p-3">
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Controller
                  control={control}
                  name={`disabilities.${i}.descriptor`}
                  render={({ field }) => (
                    <Select
                      aria-label={k('disability')}
                      value={field.value}
                      onChange={(v) => field.onChange(v ?? '')}
                      disabled={busy}
                      options={[{ value: '', label: k('chooseDisability') }, ...options.disability]}
                    />
                  )}
                />
                <Textarea {...register(`disabilities.${i}.notes`)} aria-label={k('notes')} placeholder={k('notes')} rows={2} maxLength={500} disabled={busy} />
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={() => disabilities.remove(i)} aria-label={k('removeDisability')} disabled={busy}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          ))}
          {disabilities.fields.length < MAX_DISABILITIES && (
            <div>
              <Button type="button" variant="outline" size="sm" onClick={() => disabilities.append({ descriptor: '', notes: '' })} disabled={busy}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                {k('addDisability')}
              </Button>
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <h3 className={GROUP_TITLE}>{k('reporting')}</h3>
          <Controller
            name="isTransferred"
            control={control}
            render={({ field }) => <Checkbox label={k('transferredIn')} checked={field.value} onChange={(e) => field.onChange(e.target.checked)} disabled={busy} />}
          />
          <Controller
            name="belowPovertyLine"
            control={control}
            render={({ field }) => <Checkbox label={k('belowPovertyLine')} checked={field.value} onChange={(e) => field.onChange(e.target.checked)} disabled={busy || povertyLocked} />}
          />
          {povertyLocked && <p className="m-0 text-sm text-text-secondary">{k('povertyLocked')}</p>}
          {poor && (
            <Field label={k('scholarship')} optionalText={null} helperText={scholarshipStored ? k('scholarshipKeep') : k('scholarshipHelp')} error={formState.errors.scholarshipCategory?.message}>
              <Input {...register('scholarshipCategory', { validate: (v) => !scholarshipStored || !!v.trim() || k('scholarshipKeep') })} maxLength={80} disabled={busy} />
            </Field>
          )}
        </section>

        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            {k('cancel')}
          </Button>
          <Button type="submit" isLoading={busy} disabled={!formState.isDirty}>
            {k('save')}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
