/**
 * A parent writes to the school office about one child (view `messages/write-office`).
 * There is one office conversation for each child, so choosing the child chooses it.
 * A student writes about themselves, where the school takes students' messages.
 */
import { useTranslation } from 'react-i18next'
import {
  Button,
  ConversationComposer,
  ConversationList,
  ConversationListSkeleton,
  ConversationRow,
  ConversationSplit,
  ConversationThreadSkeleton,
  ErrorState,
  Tabs,
  useConversationDevice,
  useOnlineStatus,
} from '@edforge/ui'
import { isCode } from '@edforge/api-client'
import { useStartConversation, type Conversation } from '@edforge/api-client/hooks'
import { formatSchoolTime } from '@edforge/date-utils'
import { useParentChildren, type ChildProfile } from '../../../hooks/useParentChildren'
import { useStudentIdentity } from '../../../hooks/useStudentIdentity'
import { ThreadPane } from './ThreadPane'
import { forget, readUnsent, unsentKey, useUnsent } from './unsent'
import { listTime, type When } from './when'

export interface WriteOfficeProps {
  schoolId: string
  /** The parent's conversations: the office ones are picked out here. */
  conversations: readonly Conversation[]
  /** The child in the address; the first child without one. */
  aboutId: string
  me: string
  when: When
  onChoose: (studentId: string) => void
  onBack: () => void
}

export function WriteOffice({ schoolId, conversations, aboutId, me, when, onChoose, onBack }: WriteOfficeProps) {
  const { t } = useTranslation('messages')
  const phone = useConversationDevice() === 'phone'
  const { children, isLoading, error, refetch } = useParentChildren()

  if (error) return <ErrorState size="card" title={t('childrenFailed')} onRetry={() => void refetch()} />
  if (isLoading) {
    return <ConversationSplit list={<ConversationListSkeleton />} thread={<ConversationThreadSkeleton />} />
  }
  const threadOf = (studentId: string) => conversations.find((c) => c.studentId === studentId && c.members.some((m) => m.party.kind === 'office'))
  // Children with a conversation come first, newest first.
  const lastAt = (c: ChildProfile) => threadOf(c.studentId)?.lastMessageAt ?? ''
  const ordered = [...children].sort((a, b) => lastAt(b).localeCompare(lastAt(a)))
  const child = ordered.find((c) => c.studentId === aboutId) ?? ordered[0]
  if (!child) return <ErrorState size="card" title={t('noChildren')} />

  const nameOf = (c: ChildProfile) => `${c.firstName} ${c.lastName}`
  const open = threadOf(child.studentId)

  const pane = open ? (
    <ThreadPane composerTo={t('officeAbout', { name: child.firstName })} key={open.conversationId} schoolId={schoolId} conversation={open} segment="office" role="Parent" me={me} staff={false} when={when} onBack={onBack} />
  ) : (
    <NewOfficeMessage key={child.studentId} schoolId={schoolId} studentId={child.studentId} child={child.firstName} me={me} onBack={onBack} />
  )

  if (phone) {
    // In the split, so the frame's dock steps aside for the message box.
    return (
      <ConversationSplit
        list={null}
        threadOpen
        threadTitle={t('office')}
        thread={
          <div>
            {ordered.length > 1 && (
              <div className="mb-3">
                <Tabs variant="segmented" tabs={ordered.map((c) => ({ id: c.studentId, label: c.firstName }))} value={child.studentId} onChange={onChoose} aria-label={t('aboutWhich')} />
              </div>
            )}
            {pane}
          </div>
        }
      />
    )
  }

  return (
    <ConversationSplit
      list={
        <ConversationList title={t('about')} label={t('about')} summary={`${t('oneEach')} · ${t('asOf', { time: formatSchoolTime(new Date(), { timeZone: when.timeZone, language: when.language }) })}`}>
          {ordered.map((c) => {
            const talk = threadOf(c.studentId)
            return (
              <ConversationRow
                key={c.studentId}
                title={nameOf(c)}
                at={talk ? listTime(talk.lastMessageAt, when) : ''}
                preview={talk ? talk.lastMessagePreview : t('noneYet')}
                faces={[{ id: c.studentId, name: nameOf(c) }]}
                unread={talk?.unread ?? 0}
                unreadWord={t('new')}
                open={c.studentId === child.studentId}
                label={t('aboutChild', { name: nameOf(c) })}
                onOpen={() => onChoose(c.studentId)}
              />
            )
          })}
        </ConversationList>
      }
      thread={pane}
      threadOpen
      threadTitle={t('office')}
    />
  )
}

/** A student's first message to the office; the server offers the office only where the school allows it. */
export function StudentWriteOffice({ schoolId, me, onBack }: { schoolId: string; me: string; onBack: () => void }) {
  const { t } = useTranslation('messages')
  const { studentId, error, refetch } = useStudentIdentity()
  if (error) return <ErrorState size="card" title={t('failed')} onRetry={() => void refetch()} />
  if (!studentId) return <ConversationThreadSkeleton />
  return <NewOfficeMessage schoolId={schoolId} studentId={studentId} me={me} onBack={onBack} />
}

interface OfficeUnsent {
  draft: string
  /** One id for one message: trying again cannot send it twice. */
  clientMessageId: string | null
  status: 'writing' | 'sending' | 'failed' | 'off'
}

const NOTHING_FOR_OFFICE: OfficeUnsent = { draft: '', clientMessageId: null, status: 'writing' }

/** The first message to the office: it starts the conversation. A parent's is about a child, a student's about themselves. */
function NewOfficeMessage({ schoolId, studentId, child, me, onBack }: { schoolId: string; studentId: string; child?: string; me: string; onBack: () => void }) {
  const { t } = useTranslation('messages')
  const phone = useConversationDevice() === 'phone'
  const start = useStartConversation(schoolId, child ? 'Parent' : 'Student')
  const online = useOnlineStatus()
  const key = unsentKey('office', schoolId, me, studentId)
  const [{ draft, status }, setUnsent] = useUnsent(key, NOTHING_FOR_OFFICE)

  const send = () => {
    if (status === 'sending' || status === 'off' || !online || !draft.trim()) return
    const clientMessageId = readUnsent<OfficeUnsent>(key)?.clientMessageId ?? crypto.randomUUID()
    setUnsent((now) => ({ ...now, clientMessageId, status: 'sending' }))
    start.mutateAsync({ kind: 'direct', parties: [{ kind: 'office', id: schoolId }], studentId, text: draft.trim(), clientMessageId }).then(
      () => forget(key),
      (e) => setUnsent((now) => ({ ...now, status: isCode(e, 'STUDENT_OFFICE_MESSAGES_OFF') ? 'off' : 'failed' })),
    )
  }

  return (
    <section aria-label={t('office')} className={phone ? 'pb-28' : 'flex min-h-0 flex-col overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] shadow-raised'}>
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
        <h2 className="ef-display m-0 text-lg leading-6.5 font-semibold">{child ? t('writeAbout', { name: child }) : t('writeOffice')}</h2>
        <p className="m-0 max-w-[44ch] text-sm text-[rgb(var(--text-secondary))]">{t(child ? 'whoReads' : 'whoReadsStudent')}</p>
        {!online && (
          <p role="status" className="m-0 text-sm text-[rgb(var(--text-secondary))]">
            {t('offlineSend')}
          </p>
        )}
        {status === 'off' && (
          <p role="alert" className="m-0 text-sm text-[rgb(var(--text-primary))]">
            {t('studentOfficeOff')}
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
        to={child ? t('officeAbout', { name: child }) : t('office')}
        sendLabel={t('sendToOffice')}
        value={draft}
        onChange={(text) => setUnsent(() => ({ draft: text, clientMessageId: null, status: 'writing' }))}
        onSend={send}
        blocked={!online || status === 'off'}
        back={{ label: t('back'), onPress: onBack }}
      />
    </section>
  )
}
