/** Steps 4 and 5: how the child attends and what is charged, then the papers in hand. */
import { Button, Input, NativeSelect, Segmented } from '@edforge/ui'
import { FileText } from 'lucide-react'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { documentAccept } from '../../../../lib/file-checks'
import type { QueuedUpload } from '../../../../hooks/useUploadQueue'
import type { StudentDocumentType } from '../../../../types/wave1'
import type { AdmitForm } from './useAdmitDraft'
import { Field } from './fields'

export function ServicesStep({ form, lines, money }: { form: AdmitForm; lines: ReadonlyArray<{ id: string; name: string; amount: number }>; money: (n: number) => string }) {
  const { t } = useAcademicsI18n()
  const { draft, set } = form
  return (
    <>
      <Field label={t('school.students.admit.stay')}>
        <Segmented aria-label={t('school.students.admit.stay')} className="self-start" value={draft.stay} onChange={(v) => set({ stay: v })} options={[{ value: 'day', label: t('school.students.admit.day') }, { value: 'boarder', label: t('school.students.admit.boarder') }]} />
      </Field>
      {lines.length > 0 && (
        <dl className="m-0">
          {lines.map((l) => (
            <div key={l.id} className="flex justify-between gap-3 border-t border-[rgb(var(--separator))] py-2 text-sm">
              <dt>{l.name}</dt>
              <dd className="m-0 tabular-nums">{money(l.amount)}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  )
}

export function PapersStep({ docs, transfer, onPick }: { docs: readonly QueuedUpload[]; transfer: boolean; onPick: (type: StudentDocumentType, file: File) => void }) {
  const { t } = useAcademicsI18n()
  const types: StudentDocumentType[] = transfer ? ['birth_certificate', 'transfer_certificate'] : ['birth_certificate']
  return (
    <>
      {types.map((type) => {
        const chosen = docs.find((d) => d.tag === type)
        return (
          <div key={type} className="flex items-center gap-3 border-t border-[rgb(var(--separator))] pt-3 first:border-t-0 first:pt-0">
            <FileText className="h-5 w-5 flex-none text-[rgb(var(--text-secondary))]" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <b className="block text-sm">{t(`school.students.admit.paper.${type}`)}</b>
              <span className="block text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{chosen ? chosen.file.name : t('school.students.admit.notAdded')}</span>
            </span>
            <Button variant="plain" size="sm" onClick={() => document.getElementById(`admit-file-${type}`)?.click()}>
              {t(chosen ? 'school.students.admit.replace' : 'school.students.admit.addFile')}
            </Button>
            <input id={`admit-file-${type}`} type="file" hidden accept={documentAccept(type).join(',')} onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(type, f); e.target.value = '' }} />
          </div>
        )
      })}
    </>
  )
}

const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

/**
 * Health, kept from the earlier admit page: no other page can add an allergy
 * yet, and a child must not arrive on the first day without it.
 */
/** The server takes each comma-separated item up to 100 characters and refuses the whole admission past that. */
export const tooLong = (list: string) => list.split(',').some((x) => x.trim().length > 100)

export function HealthStep({ form }: { form: AdmitForm }) {
  const { t } = useAcademicsI18n()
  const { draft, set } = form
  return (
    <div className="grid gap-3.5 md:grid-cols-2">
      <p className="text-phone-footnote leading-4.5 text-[rgb(var(--foreground-secondary))] md:col-span-2">{t('school.students.admit.healthWait')}</p>
      {(['allergies', 'conditions', 'medicines'] as const).map((k) => (
        <div key={k} className={k === 'allergies' ? 'md:col-span-2' : undefined}>
          <Field label={t(`school.students.add.${k}`)} htmlFor={`admit-${k}`} hint={t('school.students.add.commaHint')} error={tooLong(draft[k]) ? t('school.students.admit.healthTooLong') : undefined}>
            <Input id={`admit-${k}`} value={draft[k]} onChange={(e) => set({ [k]: e.target.value })} aria-invalid={tooLong(draft[k]) || undefined} />
          </Field>
        </div>
      ))}
      <Field label={t('school.students.add.blood')}>
        <NativeSelect value={draft.bloodType} onChange={(v) => set({ bloodType: v ?? '' })} clearable placeholder={t('school.students.admit.choose')} aria-label={t('school.students.add.blood')} options={BLOOD.map((b) => ({ value: b, label: b }))} />
      </Field>
    </div>
  )
}
