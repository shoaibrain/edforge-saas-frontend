/**
 * Publishes an exam's report cards to families. Offered only to someone who
 * may approve result cards. Cards with no remark, or scores still missing, are
 * asked about first. A final exam is not published from here: its cards also
 * move students to next year and must publish at once, which the server does
 * not do yet.
 */
import { useState } from 'react'
import { Send } from 'lucide-react'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { Button, ConfirmSheet } from '@edforge/ui'
import { publishRefusal, usePublishExam, type PublishOptions } from '../../../hooks/usePublishExam'
import { useAcademicsI18n } from '../../../lib/i18n'
import { IncompleteRemarksSheet } from '../detail/IncompleteRemarksSheet'

export function PublishResults({ exam, count }: { exam: ExamResponseDto; count: number }) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.confirm.closed_published.${key}`, o)
  const publish = usePublishExam(exam)
  const [ask, setAsk] = useState<'publish' | 'remarks' | 'marks' | null>(null)
  const [opts, setOpts] = useState<PublishOptions>({})

  if (publishRefusal(exam)) return null
  const run = (next: PublishOptions) => {
    setOpts(next)
    void publish.run(next).then((r) => {
      if (r.missingRemarks !== undefined) setAsk('remarks')
      else if (r.missingMarks !== undefined) setAsk('marks')
      else if (r.ok) setAsk(null)
    })
  }
  const close = () => {
    setAsk(null)
    publish.reset()
  }
  const progress = publish.running ? k('progress', { done: publish.done, total: publish.total }) : undefined
  const failed = publish.failed ? k('partial', { done: publish.done, total: publish.total }) : undefined
  const words = { count, value: formatNumber(count) }
  return (
    <>
      <Button variant="filled" onClick={() => setAsk('publish')}>
        <Send aria-hidden="true" className="size-4" />
        {t('examResults.publish')}
      </Button>
      <ConfirmSheet
        open={ask === 'publish'}
        title={k('title')}
        body={k('body', words)}
        confirmLabel={publish.failed ? k('retry') : k('cta', words)}
        cancelLabel={t('examModule.confirm.cancel')}
        busy={publish.running}
        progress={progress}
        error={failed}
        onConfirm={() => run(opts)}
        onCancel={close}
      />
      <IncompleteRemarksSheet count={ask === 'remarks' ? publish.missingRemarks : null} busy={publish.running} progress={progress} error={failed} onConfirm={() => run({ ...opts, acknowledgeIncompleteRemarks: true })} onCancel={close} />
      <ConfirmSheet
        open={ask === 'marks'}
        tone="danger"
        title={t('examModule.confirm.missingMarks.title')}
        body={t('examModule.confirm.missingMarks.body', { left: formatNumber(publish.missingMarks ?? 0) })}
        confirmLabel={t('examModule.confirm.missingMarks.ctaPublish')}
        cancelLabel={t('examModule.confirm.cancel')}
        busy={publish.running}
        error={failed}
        onConfirm={() => run({ ...opts, acknowledgeMissingMarks: true })}
        onCancel={close}
      />
    </>
  )
}
