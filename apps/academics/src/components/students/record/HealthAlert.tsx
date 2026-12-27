/** "Staff must know" as the nurse writes it (design 2.0, academics/students/record, the alert states). */
import { useId, useState } from 'react'
import { Pencil } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button, Field, InlineAlert, Modal, RecordGroup, RecordRow, Textarea, useIsPhone } from '@edforge/ui'
import { readApiError } from '@edforge/api-client/errors'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { HEALTH_ALERT_MAX, setHealthAlert, type HealthAlertItem } from '../../../services/health-alert.service'
import { useRecordFormat } from './StudentRecord'

export function HealthAlert({ student, alert }: { student: StudentProfileResponseDto; alert: HealthAlertItem | null }) {
  const { k, day } = useRecordFormat()
  const [open, setOpen] = useState(false)
  const written = alert?.source === 'nurse' ? alert : null
  return (
    <>
      <RecordGroup heading={k('staffMustKnow')}>
        <RecordRow
          light
          title={alert?.alert ?? k('noAlert')}
          sub={
            written
              ? [written.updatedByName, written.updatedAt && day(written.updatedAt)].filter(Boolean).join(', ') || undefined
              : alert
                ? k('alertFromAllergies')
                : k('staffSeeNothing', { name: student.firstName })
          }
          job={{ label: k(written ? 'editAlert' : 'writeAlert'), icon: <Pencil aria-hidden="true" />, onPress: () => setOpen(true) }}
        />
      </RecordGroup>
      <p className="mx-4 mb-6 -mt-3 text-phone-footnote leading-4.5 text-text-secondary">{k('alertReaders')}</p>
      {open && <AlertSheet student={student} alert={alert} onClose={() => setOpen(false)} />}
    </>
  )
}

function AlertSheet({ student, alert, onClose }: { student: StudentProfileResponseDto; alert: HealthAlertItem | null; onClose: () => void }) {
  const { k, t } = useRecordFormat()
  const phone = useIsPhone()
  const id = useId()
  const queryClient = useQueryClient()
  const written = alert?.source === 'nurse' ? alert : null
  // The box starts from what staff read now, so a recorded allergy is never dropped unseen.
  const [text, setText] = useState(alert?.alert ?? '')
  const [removing, setRemoving] = useState(false)
  const save = useMutation({
    mutationFn: (line: string) => setHealthAlert(student.studentId, { schoolId: student.schoolId, alert: line, expectedUpdatedAt: written?.updatedAt ?? null }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['students', 'health-alert', student.schoolId, student.studentId] })
      onClose()
    },
    // Someone else's line is read again, so the next save is made against it.
    onError: (error) => {
      if (readApiError(error).status === 409) void queryClient.invalidateQueries({ queryKey: ['students', 'health-alert', student.schoolId, student.studentId] })
    },
  })
  const changed = !!save.error && readApiError(save.error).status === 409
  const failed = save.isError && (
    <InlineAlert variant="danger">
      {k('notSaved')} {changed ? k('newerLine', { line: written?.alert ?? k('noAlert') }) : k('lineAsBefore')}
    </InlineAlert>
  )
  const over = text.length > HEALTH_ALERT_MAX
  const shared = { open: true, presentation: phone ? ('sheet' as const) : ('dialog' as const), size: 'md' as const, showCloseButton: false }

  if (removing) {
    return (
      <Modal {...shared} onClose={onClose} title={k('removeAlert', { name: student.firstName })}>
        <p className="m-0 text-phone-footnote text-text-secondary">{k('removeAlertHint')}</p>
        {failed}
        <div className="mt-3 flex justify-end gap-2">
          <Button variant="gray" onClick={() => setRemoving(false)}>
            {k('keepAlert')}
          </Button>
          <Button variant="danger-text" disabled={save.isPending} onClick={() => save.mutate('')}>
            {k('remove')}
          </Button>
        </div>
      </Modal>
    )
  }
  return (
    <Modal {...shared} onClose={onClose} title={k('whatMustStaffKnow', { name: student.firstName })}>
      <Field label={k('alert')} controlId={id} optionalText="">
        <Textarea id={id} rows={2} aria-describedby={`${id}-hint`} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <p id={`${id}-hint`} className="mb-0 mt-2 text-phone-footnote text-text-secondary">
        {k('alertCount', { count: text.length, max: HEALTH_ALERT_MAX })} {over ? k('shortenAlert') : written ? k('readAsWritten') : alert ? k('replacesAllergies') : ''}
      </p>
      {failed}
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        {written && (
          <Button variant="danger-text" className="mr-auto" onClick={() => setRemoving(true)}>
            {k('remove')}
          </Button>
        )}
        <Button variant="gray" onClick={onClose}>
          {t('takeAttendance.cancel')}
        </Button>
        <Button disabled={over || !text.trim() || save.isPending} onClick={() => save.mutate(text.trim())}>
          {k(changed ? 'saveMine' : save.isError ? 'tryAgain' : 'saveReason')}
        </Button>
      </div>
    </Modal>
  )
}
