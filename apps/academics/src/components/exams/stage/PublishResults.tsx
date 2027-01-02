/**
 * Publishes an exam's report cards to families. Offered only to someone who
 * may approve result cards. Cards with no remark, or scores still missing, are
 * asked about first. A held publish is tried again whole, or without the
 * failed students once they are named; whoever stays back can be published
 * later. A final exam is not published from here: its cards also move students
 * to next year and must publish at once, which the server does not do yet.
 */
import { useState } from 'react'
import { CircleAlert, Send } from 'lucide-react'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { Button, ConfirmSheet, InlineAlert } from '@edforge/ui'
import type { PublishOptions, usePublishExam } from '../../../hooks/usePublishExam'
import { useAcademicsI18n } from '../../../lib/i18n'
import { IncompleteRemarksSheet } from '../detail/IncompleteRemarksSheet'

export type PublishAsk = 'publish' | 'without' | 'rest' | 'remarks' | 'marks' | null

/** Who a sheet is about: how many report cards go now, and who stays back, named. */
export interface PublishPeople {
  ids: string[]
  count: number
  names: string[]
}

export function PublishResults({ exam, publish, ask, setAsk, count, grades, stopped, without, rest }: {
  exam: ExamResponseDto
  publish: ReturnType<typeof usePublishExam>
  ask: PublishAsk
  setAsk: (ask: PublishAsk) => void
  count: number
  /** "Grades 6 to 12". */
  grades: string
  /** The server held the last publish. */
  stopped: boolean
  without: PublishPeople
  /** Set when some students were left out of what families have. */
  rest: PublishPeople | null
}) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.confirm.closed_published.${key}`, o)
  const r = (key: string, o?: Record<string, unknown>) => t(`examResults.${key}`, o)
  const [opts, setOpts] = useState<PublishOptions>({})

  const run = (next: PublishOptions) => {
    setOpts(next)
    void publish.run(next).then((result) => {
      if (result.missingRemarks !== undefined) setAsk('remarks')
      else if (result.missingMarks !== undefined) setAsk('marks')
      else if (result.ok || result.held) setAsk(null)
      // "Try again" has no sheet of its own, so the failure is said in the publish sheet.
      else if (!ask) setAsk('publish')
    })
  }
  const close = () => {
    setAsk(null)
    publish.reset()
  }
  const progress = publish.running ? k('progress', { done: publish.done, total: publish.total }) : undefined
  const failed = publish.failed && !publish.held ? k(exam.status === 'published' ? 'partialPublished' : 'partial', { count: publish.total, done: publish.done, total: publish.total }) : undefined
  const words = { count, value: formatNumber(count) }
  const list = (names: string[]) => (names.length < 2 ? names.join('') : r('andList', { first: names.slice(0, -1).join(', '), last: names[names.length - 1] }))
  const named = (key: string, people: PublishPeople) => r(key, { count: people.names.length, names: list(people.names) })
  const cardsOf = (key: string, n: number) => r(key, { count: n, value: formatNumber(n), grades })
  return (
    <>
      <Button
        variant="filled"
        disabled={publish.running && !ask}
        onClick={() => (stopped ? run({ ...opts, excludeStudentIds: [] }) : setAsk(rest ? 'rest' : 'publish'))}
      >
        <Send aria-hidden="true" className="size-4" />
        {stopped ? (publish.running && !ask ? r('publishing') : r('tryAgain')) : rest ? r('publishOther', { value: formatNumber(rest.count) }) : r('publish')}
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
      <ConfirmSheet
        open={ask === 'without'}
        presentation="auto"
        title={r('withoutTitle', { count: without.names.length })}
        body={
          <>
            <p className="mt-0">{cardsOf('withoutBody', without.count)}</p>
            <InlineAlert variant="neutral" icon={<CircleAlert aria-hidden="true" />}>{named('withoutNote', without)}</InlineAlert>
          </>
        }
        confirmLabel={publish.failed && !publish.held ? k('retry') : cardsOf('publishCount', without.count)}
        cancelLabel={r('notYet')}
        busy={publish.running}
        progress={progress}
        error={failed}
        onConfirm={() => run({ ...opts, excludeStudentIds: without.ids })}
        onCancel={close}
      />
      <ConfirmSheet
        open={ask === 'rest'}
        presentation="auto"
        title={rest ? cardsOf('restTitle', rest.count) : ''}
        body={rest ? named('restBody', rest) : ''}
        confirmLabel={publish.failed && !publish.held ? k('retry') : cardsOf('publishCount', rest?.count ?? 0)}
        cancelLabel={r('notYet')}
        busy={publish.running}
        progress={progress}
        error={failed}
        onConfirm={() => run({ ...opts, excludeStudentIds: [] })}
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
