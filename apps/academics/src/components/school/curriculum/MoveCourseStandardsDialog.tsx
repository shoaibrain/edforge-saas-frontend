/**
 * Move courses' copied standards onto the catalogue: the server's dry run
 * matches each copied code to one standard (narrowed by framework name when
 * several share it), and the preview lists what moves and what stays as
 * text, per course. The dry run runs on open and is always allowed; moving
 * waits for `acadStandards`, so while it is off the preview ends with a note.
 */
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { readApiError } from '@edforge/api-client/errors'
import { InlineAlert, Modal, PreviewApply, type PreviewLine } from '@edforge/ui'
import { useMoveCourseStandards, useMoveStandardsPreview } from '../../../hooks/useStandards'
import { standardsRefusalText } from '../../../lib/standards-refusals'
import type { CourseStandardsMigrationResult } from '../../../types/wave1'
import type { Translate } from './labels'

export interface MoveCourseStandardsDialogProps {
  schoolId: string
  writes: boolean
  t: Translate
  onClose: () => void
}

export function MoveCourseStandardsDialog({ schoolId, writes, t, onClose }: MoveCourseStandardsDialogProps) {
  const k = (key: string, values?: Record<string, unknown>) => t(`school.curriculum.standards.move.${key}`, values)
  const preview = useMoveStandardsPreview(schoolId)
  const move = useMoveCourseStandards(schoolId)
  const [refusal, setRefusal] = useState<string | null>(null)
  const [previewRefusal, setPreviewRefusal] = useState<string | null>(null)
  const plan = preview.data

  const runPreview = () => {
    setRefusal(null)
    setPreviewRefusal(null)
    preview.mutate(undefined, { onError: (err) => setPreviewRefusal(standardsRefusalText(err, t)) })
  }
  // The preview is the dialog's content, so it asks once on open.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(runPreview, [])

  const runMove = () => {
    setRefusal(null)
    move.mutate(undefined, {
      onSuccess: (result) => {
        toast.success(k('done', { count: result.migrated }))
        onClose()
      },
      onError: (err) => setRefusal(standardsRefusalText(err, t) ?? readApiError(err).message),
    })
  }

  return (
    <Modal open onClose={() => !move.isPending && onClose()} title={k('title')} description={k('body')} size="lg">
      <PreviewApply
        title={k('planTitle')}
        summary={plan ? k('summary', { count: plan.coursesWithCopiedStandards }) : undefined}
        state={preview.isPending || preview.isIdle ? 'loading' : plan ? 'ready' : 'failed'}
        loadingLabel={k('loading')}
        failed={previewRefusal ? { message: previewRefusal } : { message: k('failed'), retryLabel: k('retry'), onRetry: runPreview }}
        lines={plan ? planLines(plan, k) : []}
        empty={k('empty')}
        refusal={refusal ? <InlineAlert variant="danger">{refusal}</InlineAlert> : !writes && plan ? <InlineAlert variant="info">{k('off')}</InlineAlert> : undefined}
        back={{ label: k('close'), onClick: onClose }}
        primary={writes ? { label: k('apply'), onClick: runMove, busy: move.isPending, disabled: !plan?.matched } : undefined}
      />
    </Modal>
  )
}

function planLines(plan: CourseStandardsMigrationResult, k: Translate): PreviewLine[] {
  const lines: PreviewLine[] = []
  if (plan.matched) lines.push({ id: 'matched', tone: 'teal', label: k('matched', { count: plan.matched }) })
  if (plan.notFound) lines.push({ id: 'notFound', tone: 'gold', label: k('notFound', { count: plan.notFound }) })
  if (plan.ambiguous) lines.push({ id: 'ambiguous', tone: 'gold', label: k('ambiguous', { count: plan.ambiguous }) })
  for (const c of plan.courses ?? []) {
    lines.push({
      id: c.courseId,
      tone: c.unmatched.length === 0 ? 'teal' : c.matched.length === 0 ? 'muted' : 'gold',
      label: k('course', { code: c.courseCode, moves: c.matched.length, stays: c.unmatched.length }),
      detail: c.unmatched.length ? k('stays', { codes: c.unmatched.map((u) => u.standardCode).join(', ') }) : undefined,
    })
  }
  return lines
}
