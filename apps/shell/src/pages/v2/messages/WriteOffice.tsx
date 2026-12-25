/**
 * A parent writes to the school office about one child (view `messages/write-office`).
 * There is one office conversation for each child, so choosing the child chooses it.
 * Students cannot write to the office.
 */
import { useRef, useState } from 'react'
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
import { useStartConversation, type Conversation } from '@edforge/api-client/hooks'
import { formatSchoolTime } from '@edforge/date-utils'
import { useParentChildren, type ChildProfile } from '../../../hooks/useParentChildren'
import { ThreadPane } from './ThreadPane'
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
    <ThreadPane key={open.conversationId} schoolId={schoolId} conversation={open} segment="office" role="Parent" me={me} staff={false} when={when} onBack={onBack} />
  ) : (
    <NewOfficeMessage key={child.studentId} schoolId={schoolId} child={child} onBack={onBack} />
  )

  if (phone) {
    return (
      <div>
        {ordered.length > 1 && (
          <div className="mb-3">
            <Tabs variant="segmented" tabs={ordered.map((c) => ({ id: c.studentId, label: c.firstName }))} value={child.studentId} onChange={onChoose} aria-label={t('aboutWhich')} />
          </div>
        )}
        {pane}
      </div>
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

/** The first message about a child: it starts the conversation. */
function NewOfficeMessage({ schoolId, child, onBack }: { schoolId: string; child: ChildProfile; onBack: () => void }) {
  const { t } = useTranslation('messages')
  const phone = useConversationDevice() === 'phone'
  const start = useStartConversation(schoolId, 'Parent')
  const online = useOnlineStatus()
  const [draft, setDraft] = useState('')
  // One id for one message: trying again cannot send it twice.
  const sending = useRef<string | null>(null)

  const send = () => {
    if (start.isPending || !online) return
    sending.current ??= crypto.randomUUID()
    start.mutate(
      { kind: 'direct', parties: [{ kind: 'office', id: schoolId }], studentId: child.studentId, text: draft.trim(), clientMessageId: sending.current },
      {
        onSuccess: () => {
          sending.current = null
          setDraft('')
        },
      },
    )
  }

  return (
    <section aria-label={t('office')} className={phone ? 'pb-28' : 'flex min-h-0 flex-col overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] shadow-raised'}>
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
        <h2 className="ef-display m-0 text-lg leading-6.5 font-semibold">{t('writeAbout', { name: child.firstName })}</h2>
        <p className="m-0 max-w-[44ch] text-sm text-[rgb(var(--text-secondary))]">{t('whoReads')}</p>
        {!online && (
          <p role="status" className="m-0 text-sm text-[rgb(var(--text-secondary))]">
            {t('offlineSend')}
          </p>
        )}
        {start.isError && (
          <p role="alert" className="m-0 text-sm text-[rgb(var(--text-primary))]">
            {t('notSent')}
            <Button variant="plain" onClick={send}>
              {t('tryAgain')}
            </Button>
          </p>
        )}
      </div>
      <ConversationComposer
        to={t('officeAbout', { name: child.firstName })}
        sendLabel={t('sendToOffice')}
        value={draft}
        onChange={(text) => {
          sending.current = null
          setDraft(text)
        }}
        onSend={send}
        blocked={!online}
        back={{ label: t('back'), onPress: onBack }}
      />
    </section>
  )
}
