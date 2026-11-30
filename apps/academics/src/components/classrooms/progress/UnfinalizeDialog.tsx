/**
 * Unfinalize a classroom's term from the Marks card: says what reopens, asks
 * for the reason the audit keeps, then reopens every finalized grade in the
 * term. Grades that changed meanwhile are named; refusals show in place.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { Button, Field, InlineAlert, Modal, ModalFooter, Textarea } from '@edforge/ui'
import { useBulkUnfinalizeGrades } from '../../../hooks/useGrades'
import { gradeRefusal } from '../../../lib/grade-refusals'

type Translate = (key: string, values?: Record<string, unknown>) => string

const REASON_MAX = 500

export interface UnfinalizeDialogProps {
  sectionId: string
  schoolId: string
  termId: string
  termName: string
  classroomName: string
  /** Finalized grades in the term, students who left included. */
  finalized: number
  nameOf: (studentId: string) => string
  onClose: () => void
  t: Translate
}

export function UnfinalizeDialog({ sectionId, schoolId, termId, termName, classroomName, finalized, nameOf, onClose, t }: UnfinalizeDialogProps) {
  const unfinalize = useBulkUnfinalizeGrades()
  const [reason, setReason] = useState('')
  const [tried, setTried] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  const missing = tried && !reason.trim()

  const submit = () => {
    setTried(true)
    setRefusal(null)
    if (!reason.trim()) return
    unfinalize.mutate(
      { sectionId, termId, schoolId, reason: reason.trim() },
      {
        onSuccess: (res) => {
          if (res.errors.length > 0) {
            toast.warning(t('classrooms.progress.unfinalize.some', { count: res.unfinalized, term: termName }), {
              description: t('classrooms.progress.unfinalize.failed', { names: res.errors.map((e) => nameOf(e.studentId)).join(', ') }),
            })
          } else {
            toast.success(t('classrooms.progress.unfinalize.done', { count: res.unfinalized, term: termName }))
          }
          onClose()
        },
        onError: (err) => setRefusal(gradeRefusal(err, t, nameOf).text),
      },
    )
  }

  return (
    <Modal presentation="auto"
      open
      onClose={() => !unfinalize.isPending && onClose()}
      title={t('classrooms.progress.unfinalize.title', { term: termName })}
      description={t('classrooms.progress.unfinalize.body', { count: finalized, classroom: classroomName })}
      size="md"
    >
      <div className="flex flex-col gap-3">
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-[rgb(var(--text-primary))]">
          <li>{t('classrooms.progress.unfinalize.what1')}</li>
          <li>{t('classrooms.progress.unfinalize.what2')}</li>
          <li>{t('classrooms.progress.unfinalize.what3')}</li>
        </ul>
        <Field
          label={t('classrooms.progress.unfinalize.reason')}
          required
          helperText={t('classrooms.progress.unfinalize.reasonHelp')}
          error={missing ? t('classrooms.progress.unfinalize.reasonRequired') : undefined}
        >
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={REASON_MAX} rows={3} invalid={missing} showCharacterCount />
        </Field>
        {refusal && <InlineAlert variant="danger">{refusal}</InlineAlert>}
      </div>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={unfinalize.isPending}>{t('classrooms.actions.cancel')}</Button>
        <Button variant="danger" onClick={submit} isLoading={unfinalize.isPending}>{t('classrooms.progress.unfinalize.go', { term: termName })}</Button>
      </ModalFooter>
    </Modal>
  )
}
