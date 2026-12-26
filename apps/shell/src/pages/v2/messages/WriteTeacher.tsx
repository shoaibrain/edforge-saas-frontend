/**
 * A parent's first message to one of their child's teachers, reached from the
 * child's record. Messages itself draws no New button for a parent, so this
 * page is only ever opened by an address that names the teacher and the child.
 */
import { useEffect } from 'react'
import {
  Button,
  ConversationComposer,
  ConversationSplit,
  ConversationThreadSkeleton,
  EmptyState,
  ErrorState,
  useConversationDevice,
  useOnlineStatus,
} from '@edforge/ui'
import { useRecipients, useStartConversation, type Recipient } from '@edforge/api-client/hooks'
import { useTranslation } from 'react-i18next'
import { forget, readUnsent, unsentKey, useUnsent } from './unsent'

export interface WriteTeacherProps {
  schoolId: string
  staffId: string
  studentId: string
  me: string
  onStarted: (conversationId: string) => void
  onBack: () => void
}

export function WriteTeacher({ schoolId, staffId, studentId, me, onStarted, onBack }: WriteTeacherProps) {
  const { t } = useTranslation('messages')
  const recipients = useRecipients(schoolId, { role: 'Parent' })
  const teacher = recipients.rows.find((r) => r.party.kind === 'staff' && r.party.id === staffId && r.about?.studentId === studentId)
  const { hasMore, loadMore } = recipients
  useEffect(() => {
    if (!teacher && hasMore) loadMore()
  }, [teacher, hasMore, loadMore])

  if (teacher) {
    return <FirstMessage schoolId={schoolId} teacher={teacher} studentId={studentId} me={me} onStarted={onStarted} onBack={onBack} />
  }
  if (recipients.state === 'loading' || (hasMore && !recipients.moreFailed)) {
    return <ConversationSplit list={null} threadOpen threadTitle={t('title')} thread={<ConversationThreadSkeleton />} />
  }
  // A list that could not be read in full cannot say this teacher is not on it.
  if (recipients.state === 'failed' || recipients.moreFailed || recipients.partial) {
    return <ErrorState size="card" title={t('failed')} onRetry={recipients.refetch} />
  }
  return (
    <div>
      <EmptyState size="card" title={t('teacherClosed.title')} description={t('teacherClosed.body')} />
      <Button variant="plain" className="mt-2" onClick={onBack}>
        {t('back')}
      </Button>
    </div>
  )
}

interface TeacherUnsent {
  draft: string
  /** One id for one message: trying again cannot send it twice. */
  clientMessageId: string | null
  status: 'writing' | 'sending' | 'failed'
}

const NOTHING_FOR_TEACHER: TeacherUnsent = { draft: '', clientMessageId: null, status: 'writing' }

function FirstMessage({ schoolId, teacher, studentId, me, onStarted, onBack }: Omit<WriteTeacherProps, 'staffId'> & { teacher: Recipient }) {
  const { t } = useTranslation('messages')
  const phone = useConversationDevice() === 'phone'
  const start = useStartConversation(schoolId, 'Parent')
  const online = useOnlineStatus()
  const key = unsentKey('teacher', schoolId, me, `${teacher.party.id}:${studentId}`)
  const [{ draft, status }, setUnsent] = useUnsent(key, NOTHING_FOR_TEACHER)

  const send = () => {
    if (status === 'sending' || !online || !draft.trim()) return
    const clientMessageId = readUnsent<TeacherUnsent>(key)?.clientMessageId ?? crypto.randomUUID()
    setUnsent((now) => ({ ...now, clientMessageId, status: 'sending' }))
    start.mutateAsync({ kind: 'direct', parties: [teacher.party], studentId, text: draft.trim(), clientMessageId }).then(
      ({ conversation }) => {
        forget(key)
        onStarted(conversation.conversationId)
      },
      () => setUnsent((now) => ({ ...now, status: 'failed' })),
    )
  }

  return (
    <ConversationSplit
      list={null}
      threadOpen
      threadTitle={teacher.name}
      thread={
        <section aria-label={teacher.name} className={phone ? 'pb-28' : 'flex min-h-0 flex-col overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] shadow-raised'}>
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
            <h2 data-clarity-mask="True" className="ef-display m-0 text-lg leading-6.5 font-semibold">{teacher.about ? t('writeTeacherAbout', { name: teacher.name, child: teacher.about.name }) : teacher.name}</h2>
            {!online && (
              <p role="status" className="m-0 text-sm text-[rgb(var(--text-secondary))]">
                {t('offlineSend')}
              </p>
            )}
            {status === 'failed' && (
              <p role="alert" className="m-0 text-sm text-[rgb(var(--text-primary))]">
                {t('notSent')}
                <Button variant="plain" onClick={send}>
                  {t('tryAgain')}
                </Button>
              </p>
            )}
          </div>
          <ConversationComposer
            to={teacher.name}
            sendLabel={t('send')}
            value={draft}
            onChange={(text) => setUnsent(() => ({ draft: text, clientMessageId: null, status: 'writing' }))}
            onSend={send}
            blocked={!online}
            back={{ label: t('back'), onPress: onBack }}
          />
        </section>
      }
    />
  )
}
