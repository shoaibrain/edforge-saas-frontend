/** A bus's name, plate and seats, added from the buses list. */
import { useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { useCreateBus } from '@edforge/api-client/hooks'
import { LiveNotice } from '@edforge/ui'
import { Field, Input } from '@edforge/ui/forms'

export default function AddBus({ schoolId, done }: { schoolId: string; done: () => void }) {
  const { t } = useTranslation('people')
  const create = useCreateBus(schoolId)
  const [form, setForm] = useState({ label: '', registrationNumber: '', seats: '' })
  const seats = Number(form.seats)
  const ready = !!form.label.trim() && form.registrationNumber.trim().length >= 2 && Number.isInteger(seats) && seats >= 1 && seats <= 120
  const field = (key: keyof typeof form, label: string, mode?: 'numeric') => (
    <Field label={label} controlId={`bus-${key}`} optionalText={null}>
      <Input id={`bus-${key}`} value={form[key]} inputMode={mode} autoComplete="off" onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </Field>
  )
  const save = async () => {
    try {
      await create.mutateAsync({ label: form.label.trim(), registrationNumber: form.registrationNumber.trim(), seats })
      done()
    } catch {
      /* the failed line below says so; what was typed stays */
    }
  }
  return (
    <form
      className="mb-4 flex flex-col gap-3 rounded-xl bg-background-secondary p-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (ready) void save()
      }}
    >
      {field('label', t('buses.name'))}
      {field('registrationNumber', t('buses.plate'))}
      {field('seats', t('buses.seatCount'), 'numeric')}
      {create.isError && <LiveNotice tone="error">{t('buses.saveFailed')}</LiveNotice>}
      <div className="flex gap-2">
        <button type="submit" className="ef-btn filled touch" disabled={!ready || create.isPending}>
          {t('buses.save')}
        </button>
        <button type="button" className="ef-btn plain touch" onClick={done}>
          {t('buses.cancel')}
        </button>
      </div>
    </form>
  )
}
