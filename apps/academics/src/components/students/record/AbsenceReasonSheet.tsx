/** Why one day was missed (design 2.0, academics/students/record, state add-reason). */
import { useState } from 'react'
import { Button, Modal, RadioGroup, useIsPhone } from '@edforge/ui'
import { ABSENT_REASONS } from '../../attendance/take-attendance/ReasonSheet'
import { useRecordFormat } from './StudentRecord'

export function AbsenceReasonSheet({ name, day, saving, onSave, onClose }: { name: string; day: string; saving: boolean; onSave: (reason: string) => void; onClose: () => void }) {
  const { k, t } = useRecordFormat()
  const phone = useIsPhone()
  const [reason, setReason] = useState<string>(ABSENT_REASONS[0])
  return (
    <Modal open onClose={onClose} title={k('whyAbsent', { name, date: day })} presentation={phone ? 'sheet' : 'dialog'} size="md" showCloseButton={false}>
      <RadioGroup aria-label={t('takeAttendance.reason.label')} options={ABSENT_REASONS.map((value) => ({ value, label: k(`reasons.${value}`) }))} value={reason} onChange={setReason} />
      <p className="mb-0 mt-3 text-phone-footnote text-text-secondary">{k('familySeesReason', { name })}</p>
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="gray" onClick={onClose}>
          {t('takeAttendance.cancel')}
        </Button>
        <Button disabled={saving} onClick={() => onSave(reason)}>
          {k('saveReason')}
        </Button>
      </div>
    </Modal>
  )
}
