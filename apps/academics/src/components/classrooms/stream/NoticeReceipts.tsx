/**
 * Under a notice, for staff: how many of its families have seen it (or
 * acknowledged it, when it asks), and one reminder to the rest. Counted by
 * student, so two parents of one child are one family. Nothing shows unless the
 * server lets this person read it.
 */

import { toast } from 'sonner'
import { useNoticeReaders, useRemindNotice } from '@edforge/api-client/hooks'
import { useFeature } from '@edforge/api-client/features'
import { useTranslation } from '@edforge/i18n'
import { Button, SeenMeter, StreamFooter } from '@edforge/ui'
import type { NoticeReadersDto } from '@aibrains/shared-types'

type Person = NoticeReadersDto['notRead'][number]

const families = (people: Person[]) => new Set(people.filter((p) => p.kind === 'guardian').flatMap((p) => p.students?.map((s) => s.studentId) ?? [])).size

export function NoticeReceipts({ schoolId, noticeId }: { schoolId: string; noticeId: string }) {
  const { t } = useTranslation('portal')
  const readersOn = useFeature('acadNoticeReaders')
  const againForUnacknowledged = useFeature('acadFormRemind')
  const readers = useNoticeReaders(schoolId, noticeId, { canRead: readersOn })
  const remind = useRemindNotice(schoolId)
  const data = readers.state === 'ready' ? readers.data : undefined
  if (!data) return null
  const total = families([...data.read, ...data.notRead])
  if (total === 0) return null
  const seen = families(data.read)
  const done = data.requiresAck ? families(data.read.filter((r) => r.acknowledgedAt)) : seen
  // The server reminds those who have not read it; those who read without acknowledging only with its per-person reminder.
  const waiting = total - (againForUnacknowledged ? done : seen)

  const send = () =>
    remind.mutate(noticeId, {
      onSuccess: ({ status }) => {
        if (status === 'sent') toast.success(t('classroom.receipts.sent'))
        else toast.info(t(`classroom.receipts.${status}`))
      },
      onError: () => toast.error(t('classroom.receipts.failed')),
    })

  return (
    <StreamFooter>
      <SeenMeter value={done} max={total} label={t(data.requiresAck ? 'classroom.receipts.acknowledged' : 'classroom.receipts.seen', { done, count: total })} />
      {data.remindedToday ? (
        <span>{t('classroom.receipts.remindedToday')}</span>
      ) : (
        waiting > 0 && (
          <Button variant="plain" size="sm" onClick={send} disabled={remind.isPending}>
            {t('classroom.receipts.remind', { count: waiting })}
          </Button>
        )
      )}
    </StreamFooter>
  )
}
