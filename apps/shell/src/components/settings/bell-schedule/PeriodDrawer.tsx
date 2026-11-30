import { useState } from 'react'
import { Button, Checkbox, Drawer, DrawerFooter, Field, Input, Select } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { ClassPeriodType } from '@aibrains/shared-types'
import { PERIOD_TYPES, minutesOf, type PeriodFormValues } from './period-form'

/** Mount it per edit (`key`) so the form starts from `initial`. */
interface PeriodDrawerProps {
  title: string
  description: string
  initial: PeriodFormValues
  isPending: boolean
  onClose: () => void
  onSave: (values: PeriodFormValues) => void
  /** Standalone class periods take a period set; bell schedule slots don't. */
  showPeriodSet?: boolean
}

export function PeriodDrawer({ title, description, initial, isPending, onClose, onSave, showPeriodSet = false }: PeriodDrawerProps) {
  const { t } = useTranslation('settings')
  const [form, setForm] = useState(initial)

  const timesValid = !!form.startTime && !!form.endTime && minutesOf(form.endTime) > minutesOf(form.startTime)
  const canSave = form.classPeriodName.trim().length > 0 && timesValid

  return (
    <Drawer open onClose={onClose} title={title} description={description} size="sm">
      <div className="p-6 space-y-4">
        <Field label={t('schoolBellSchedule.periodForm.periodName')} required>
          <Input
            value={form.classPeriodName}
            onChange={e => setForm(f => ({ ...f, classPeriodName: e.target.value }))}
            placeholder={t('schoolBellSchedule.periodForm.periodNamePlaceholder')}
            maxLength={60}
          />
        </Field>
        {showPeriodSet && (
          <Field label={t('schoolBellSchedule.periodForm.periodSet')} helperText={t('schoolBellSchedule.periodForm.periodSetHint')}>
            <Input
              value={form.periodSet}
              onChange={e => setForm(f => ({ ...f, periodSet: e.target.value }))}
              placeholder={t('schoolBellSchedule.periodForm.periodSetPlaceholder')}
              maxLength={30}
            />
          </Field>
        )}
        <div className="grid grid-cols-2 phone:grid-cols-1 gap-3">
          <Field label={t('schoolBellSchedule.periodForm.startTime')} required>
            <Input type="time" value={form.startTime} onChange={e => setForm(f => ({ ...f, startTime: e.target.value }))} />
          </Field>
          <Field
            label={t('schoolBellSchedule.periodForm.endTime')}
            required
            error={form.startTime && form.endTime && !timesValid ? t('schoolBellSchedule.validation.endAfterStart') : undefined}
          >
            <Input type="time" value={form.endTime} onChange={e => setForm(f => ({ ...f, endTime: e.target.value }))} />
          </Field>
        </div>
        <Select
          label={t('schoolBellSchedule.periodForm.periodType')}
          value={form.periodType}
          onChange={v => {
            if (!v) return
            const periodType = v as ClassPeriodType
            setForm(f => ({ ...f, periodType, isAcademic: periodType === 'instructional' }))
          }}
          options={PERIOD_TYPES.map(value => ({ value, label: t(`schoolBellSchedule.periodTypes.${value}.label`) }))}
        />
        <Checkbox
          id="period-academic"
          label={t('schoolBellSchedule.periodForm.academic')}
          checked={form.isAcademic}
          onChange={e => setForm(f => ({ ...f, isAcademic: e.target.checked }))}
        />
      </div>
      <DrawerFooter>
        <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button onClick={() => onSave(form)} isLoading={isPending} disabled={!canSave}>{t('common.save')}</Button>
      </DrawerFooter>
    </Drawer>
  )
}
