/**
 * Merge two records of one child: pick the record to keep, see what the
 * server's dry run would move onto it, then merge. The dry run is always
 * allowed; merging itself waits for `acadStudentMerge`, so while it is off
 * the preview ends with a note instead of the Merge button. Refusals show in
 * place; a record that changed meanwhile reloads.
 */
import { useId, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAcadFlag } from '@edforge/abac'
import { Button, Field, InlineAlert, Input, Modal, ModalFooter, PreviewApply, RadioGroup, onVersionConflict, type PreviewLine } from '@edforge/ui'
import { studentKeys, useMergePreview, useMergeStudents } from '../../../hooks/useStudents'
import { mergeKinds } from '../../../lib/school/merge'
import { statusGroup } from '../../../lib/school/students'
import { studentRefusal } from '../../../lib/student-refusals'
import type { DuplicateCandidateStudent, StudentMergeResult } from '../../../types/wave1'
import { gradeName } from '../curriculum/labels'

type Translate = (key: string, values?: Record<string, unknown>) => string

export type MergeStudent = Pick<DuplicateCandidateStudent, 'studentId' | 'firstName' | 'lastName' | 'studentNumber' | 'currentGradeLevel' | 'status'>

const REASON_MAX = 500

export interface MergePreviewDialogProps {
  students: readonly [MergeStudent, MergeStudent]
  /** The record kept unless the person picks the other. */
  keep: string
  schoolId: string
  t: Translate
  onClose: () => void
}

export function MergePreviewDialog({ students, keep: initialKeep, schoolId, t, onClose }: MergePreviewDialogProps) {
  const queryClient = useQueryClient()
  const keepId = useId()
  const canMerge = useAcadFlag('acadStudentMerge')
  const preview = useMergePreview()
  const merge = useMergeStudents()
  const [step, setStep] = useState<'choose' | 'preview'>('choose')
  const [keep, setKeep] = useState(initialKeep)
  const [reason, setReason] = useState('')
  const [refusal, setRefusal] = useState<string | null>(null)
  const [previewRefusal, setPreviewRefusal] = useState<string | null>(null)

  const kept = students.find((s) => s.studentId === keep) ?? students[0]
  const other = students.find((s) => s.studentId !== kept.studentId) ?? students[1]
  const label = (s: MergeStudent) => [`${s.firstName} ${s.lastName}`, s.studentNumber].filter(Boolean).join(' · ')
  const body = { schoolId, duplicateStudentId: other.studentId, ...(reason.trim() && { reason: reason.trim() }) }
  const plan = step === 'preview' ? preview.data : undefined

  const reload = (text: string) => {
    void onVersionConflict(queryClient, [studentKeys.duplicates(schoolId), studentKeys.lists()], text)
    onClose()
  }

  const runPreview = () => {
    setRefusal(null)
    setPreviewRefusal(null)
    setStep('preview')
    preview.mutate(
      { survivorStudentId: kept.studentId, body },
      {
        onError: (err) => {
          const refused = studentRefusal(err, t)
          if (refused.reload) reload(refused.text)
          else if (refused.code) setPreviewRefusal(refused.text)
        },
      },
    )
  }

  const apply = () => {
    setRefusal(null)
    merge.mutate(
      { survivorStudentId: kept.studentId, body },
      {
        onSuccess: () => {
          toast.success(t('school.students.merge.done', { other: label(other), kept: label(kept) }))
          onClose()
        },
        onError: (err) => {
          const refused = studentRefusal(err, t)
          if (refused.reload) reload(refused.text)
          else setRefusal(refused.text)
        },
      },
    )
  }

  return (
    <Modal presentation="auto" open onClose={() => !merge.isPending && onClose()} title={t('school.students.merge.title')} description={t('school.students.merge.body')} size="lg">
      {step === 'choose' ? (
        <>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <span id={keepId} className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('school.students.merge.keep')}</span>
              <RadioGroup
                name="merge-keep"
                aria-labelledby={keepId}
                variant="card"
                value={keep}
                onChange={setKeep}
                options={students.map((s) => ({
                  value: s.studentId,
                  label: label(s),
                  description: `${gradeName(s.currentGradeLevel, t)} · ${t(`school.students.status.${statusGroup(s.status)}`)}`,
                }))}
              />
            </div>
            <Field label={t('school.students.merge.reason')} optionalText={t('school.students.add.optional')}>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={REASON_MAX} />
            </Field>
          </div>
          <ModalFooter>
            <Button variant="outline" onClick={onClose}>{t('school.students.login.cancel')}</Button>
            <Button onClick={runPreview}>{t('school.students.merge.preview')}</Button>
          </ModalFooter>
        </>
      ) : (
        <PreviewApply
          title={t('school.students.merge.planTitle')}
          summary={t('school.students.merge.summary', { from: label(other), to: label(kept) })}
          state={preview.isPending ? 'loading' : plan ? 'ready' : 'failed'}
          loadingLabel={t('school.students.merge.loading')}
          failed={previewRefusal ? { message: previewRefusal } : { message: t('school.students.merge.failed'), retryLabel: t('school.students.merge.retry'), onRetry: runPreview }}
          lines={plan ? planLines(plan, label(kept), label(other), kept.status, t) : []}
          empty={t('school.students.merge.empty')}
          refusal={refusal ? <InlineAlert variant="danger">{refusal}</InlineAlert> : !canMerge && plan ? <InlineAlert variant="info">{t('school.students.merge.off')}</InlineAlert> : undefined}
          confirm={canMerge ? { label: t('school.students.merge.confirm', { other: label(other), kept: label(kept) }) } : undefined}
          back={{ label: t('school.students.merge.back'), onClick: () => setStep('choose') }}
          primary={canMerge ? { label: t('school.students.merge.apply'), onClick: apply, danger: true, busy: merge.isPending } : undefined}
        />
      )}
    </Modal>
  )
}

function planLines(plan: StudentMergeResult, kept: string, other: string, keptStatus: string, t: Translate): PreviewLine[] {
  const lines: PreviewLine[] = mergeKinds(plan.moved).map(({ kind, count }) => ({
    id: kind,
    tone: 'teal',
    label: t('school.students.merge.moves', { what: t(`school.students.merge.kind.${kind}`, { count }), name: kept }),
  }))
  if (plan.guardiansAdded > 0) {
    lines.push({ id: 'guardians', tone: 'gold', label: t('school.students.merge.guardians', { count: plan.guardiansAdded, name: kept }), detail: t('school.students.merge.guardiansNote') })
  }
  const status = t(`school.students.status.${statusGroup(plan.survivorStatus)}`)
  lines.push(
    plan.survivorStatus === keptStatus
      ? { id: 'status', tone: 'teal', label: t('school.students.merge.stays', { name: kept, status }) }
      : { id: 'status', tone: 'gold', label: t('school.students.merge.becomes', { name: kept, status }) },
  )
  lines.push({ id: 'duplicate', tone: 'muted', label: t('school.students.merge.left', { name: other, kept }) })
  return lines
}
