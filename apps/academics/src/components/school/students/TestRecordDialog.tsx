/**
 * Mark a student as a test record, or count one again. A test record is left
 * out of the enrolled counts and the official reporting snapshot; nothing else
 * about it changes. Refusals show in place; a record that changed meanwhile
 * reloads.
 */
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button, Field, InlineAlert, Input, Modal, ModalFooter, onVersionConflict } from '@edforge/ui'
import { studentKeys, useSetTestRecord } from '../../../hooks/useStudents'
import { studentRefusal } from '../../../lib/student-refusals'

type Translate = (key: string, values?: Record<string, unknown>) => string

const REASON_MAX = 500

export interface TestRecordDialogProps {
  studentId: string
  name: string
  /** Whether the record is a test record now; the dialog offers the other state. */
  isTestRecord: boolean
  schoolId: string
  t: Translate
  onClose: () => void
}

export function TestRecordDialog({ studentId, name, isTestRecord, schoolId, t, onClose }: TestRecordDialogProps) {
  const queryClient = useQueryClient()
  const setTestRecord = useSetTestRecord()
  const [reason, setReason] = useState('')
  const [refusal, setRefusal] = useState<string | null>(null)
  const marking = !isTestRecord
  const key = (k: string) => `school.students.testRecord.${k}`

  const submit = () => {
    setRefusal(null)
    setTestRecord.mutate(
      { studentId, body: { schoolId, isTestRecord: marking, ...(reason.trim() && { reason: reason.trim() }) } },
      {
        onSuccess: () => {
          toast.success(t(key(marking ? 'marked' : 'unmarked'), { name }))
          onClose()
        },
        onError: (err) => {
          const refused = studentRefusal(err, t)
          if (refused.reload) {
            void onVersionConflict(queryClient, [studentKeys.detail(studentId), studentKeys.lists()], refused.text)
            onClose()
            return
          }
          setRefusal(refused.text)
        },
      },
    )
  }

  return (
    <Modal presentation="auto"
      open
      onClose={() => !setTestRecord.isPending && onClose()}
      title={t(key(marking ? 'markTitle' : 'unmarkTitle'), { name })}
      description={t(key(marking ? 'markBody' : 'unmarkBody'), { name })}
      size="md"
    >
      <div className="flex flex-col gap-3">
        <Field label={t(key('reason'))} optionalText={t('school.students.add.optional')}>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={REASON_MAX} />
        </Field>
        {refusal && <InlineAlert variant="danger">{refusal}</InlineAlert>}
      </div>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={setTestRecord.isPending}>{t(key('cancel'))}</Button>
        <Button onClick={submit} isLoading={setTestRecord.isPending}>{t(key(marking ? 'confirmMark' : 'confirmUnmark'))}</Button>
      </ModalFooter>
    </Modal>
  )
}
