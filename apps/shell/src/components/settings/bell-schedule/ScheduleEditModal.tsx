import { useState } from 'react'
import { Button, DateInput, Field, Input, Modal, ModalFooter, Select } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { BellScheduleResponseDto, ScheduleDayType, UpdateBellScheduleDto } from '@aibrains/shared-types'

const DAY_TYPES: ScheduleDayType[] = ['regular', 'early_release', 'late_start', 'assembly', 'testing', 'half_day', 'special']

/** Mount it per edit (`key`) so the form starts from the schedule. */
interface ScheduleEditModalProps {
  schedule: BellScheduleResponseDto
  calendarSystem: string
  isPending: boolean
  onClose: () => void
  /** Only the changed fields; an empty object when nothing changed. */
  onSave: (changes: UpdateBellScheduleDto) => void
}

export function ScheduleEditModal({ schedule, calendarSystem, isPending, onClose, onSave }: ScheduleEditModalProps) {
  const { t } = useTranslation('settings')
  const [name, setName] = useState(schedule.bellScheduleName)
  const [dayType, setDayType] = useState<ScheduleDayType>(schedule.dayType)
  const [effectiveDate, setEffectiveDate] = useState(schedule.effectiveDate.slice(0, 10))

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    const changes: UpdateBellScheduleDto = {}
    if (name.trim() !== schedule.bellScheduleName) changes.bellScheduleName = name.trim()
    if (dayType !== schedule.dayType) changes.dayType = dayType
    if (effectiveDate !== schedule.effectiveDate.slice(0, 10)) changes.effectiveDate = effectiveDate
    onSave(changes)
  }

  return (
    <Modal open onClose={onClose} title={t('schoolBellSchedule.scheduleForm.editTitle')} description={t('schoolBellSchedule.scheduleForm.editDescription')}>
      <form onSubmit={save} className="space-y-4">
        <Field label={t('schoolBellSchedule.scheduleForm.scheduleName')} required>
          <Input value={name} onChange={e => setName(e.target.value)} maxLength={60} />
        </Field>
        <Select
          label={t('schoolBellSchedule.scheduleForm.dayType')}
          value={dayType}
          onChange={v => { if (v) setDayType(v as ScheduleDayType) }}
          options={DAY_TYPES.map(value => ({ value, label: t(`schoolBellSchedule.dayTypes.${value}.label`) }))}
        />
        <DateInput
          label={t('schoolBellSchedule.scheduleForm.effectiveDate')}
          value={effectiveDate}
          onChange={setEffectiveDate}
          calendarSystem={calendarSystem}
          className="w-full"
        />
        <ModalFooter>
          <Button type="button" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" isLoading={isPending} disabled={!name.trim() || !effectiveDate}>{t('common.saveChanges')}</Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
