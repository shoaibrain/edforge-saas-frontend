/**
 * Supervised (view `messages/supervised`): the principal, vice principal and
 * organization admin read what teachers, families and students write to each
 * other. Read only: nothing is sent and nothing is marked read.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ConversationEmpty,
  ConversationList,
  ConversationListSkeleton,
  ConversationRow,
  ConversationSplit,
  ConversationThread,
  ConversationThreadSkeleton,
  EmptyState,
  ErrorState,
} from '@edforge/ui'
import { useConversationMessages, useSupervisedConversations, type Conversation } from '@edforge/api-client/hooks'
import { formatSchoolDate, formatSchoolTime } from '@edforge/date-utils'
import { partyKey, transcriptDays } from './conversation-model'
import { listTime, type When } from './when'

export interface SupervisedProps {
  schoolId: string
  openId?: string
  when: When
  onOpen: (conversationId: string) => void
}

/** The staff member first, then the family or student. */
function sides(c: Conversation, someone: string) {
  const name = (m?: Conversation['members'][number]) => m?.label ?? someone
  const staff = c.members.find((m) => m.party.kind === 'staff')
  const other = c.members.find((m) => m !== staff)
  return { staff: name(staff), other: name(other), members: [staff, other].flatMap((m) => (m ? [{ id: partyKey(m.party), name: name(m) }] : [])) }
}

export function Supervised({ schoolId, openId, when, onOpen }: SupervisedProps) {
  const { t } = useTranslation('messages')
  const list = useSupervisedConversations(schoolId)
  const [find, setFind] = useState('')
  const someone = t('someone')

  if (list.state === 'loading') return <ConversationSplit list={<ConversationListSkeleton />} thread={<ConversationThreadSkeleton />} />
  if (list.state === 'off') return <EmptyState size="card" title={t('off.talk.title')} description={t('off.talk.body')} />
  if (list.state !== 'ready') return <ErrorState size="card" title={t('failed')} onRetry={list.refetch} />
  if (list.rows.length === 0) return <ConversationEmpty title={t('supervisedEmpty.title')} body={t('supervisedEmpty.body')} />

  const q = find.trim().toLocaleLowerCase()
  const rows = list.rows.filter((c) => !q || c.members.some((m) => m.label?.toLocaleLowerCase().includes(q)))
  const open = list.rows.find((c) => c.conversationId === openId)

  return (
    <ConversationSplit
      list={
        <ConversationList
          title={t('supervised')}
          label={t('supervised')}
          summary={t('supervisedSummary', { time: formatSchoolTime(new Date(), { timeZone: when.timeZone, language: when.language }) })}
          find={list.hasMore || list.rows.length > 20 ? { label: t('findSupervised'), value: find, onChange: setFind } : undefined}
          more={list.hasMore ? { label: t('older'), onPress: list.loadMore } : undefined}
        >
          {rows.map((c) => {
            const s = sides(c, someone)
            return (
              <ConversationRow
                key={c.conversationId}
                title={s.other}
                sub={t('with', { name: s.staff })}
                at={listTime(c.lastMessageAt, when)}
                preview={c.lastMessagePreview}
                faces={s.members}
                open={c.conversationId === openId}
                label={t('between', { a: s.staff, b: s.other })}
                onOpen={() => onOpen(c.conversationId)}
              />
            )
          })}
        </ConversationList>
      }
      thread={open ? <ReadOnlyThread key={open.conversationId} schoolId={schoolId} conversation={open} when={when} /> : <ConversationEmpty title={t('pick')} body={t('supervisedSummaryShort')} />}
      threadOpen={!!open}
      threadTitle={open ? sides(open, someone).other : t('supervised')}
    />
  )
}

function ReadOnlyThread({ schoolId, conversation, when }: { schoolId: string; conversation: Conversation; when: When }) {
  const { t } = useTranslation('messages')
  const read = useConversationMessages(schoolId, conversation.conversationId, { supervised: true })
  const someone = t('someone')
  const s = sides(conversation, someone)

  if (read.state === 'loading') return <ConversationThreadSkeleton />
  if (read.state !== 'ready') return <ErrorState size="card" title={t('threadFailed')} onRetry={read.refetch} />

  const nameOf = (key: string) => conversation.members.find((m) => partyKey(m.party) === key)?.label ?? someone
  return (
    <ConversationThread
      title={t('between', { a: s.staff, b: s.other })}
      members={s.members}
      notice={<p className="m-0 px-4.5 py-2 text-sm text-[rgb(var(--text-secondary))]">{t('recorded')}</p>}
      days={transcriptDays(read.data!.items, when.timeZone).map((d) => ({
        id: d.day,
        lead: d.day === when.today ? t('today') : formatSchoolDate(d.day, 'weekday', { language: when.language, timeZone: when.timeZone }).split(',')[0],
        date: formatSchoolDate(d.day, 'monthDay', { language: when.language, timeZone: when.timeZone }),
        messages: d.messages.map((m) => ({
          id: String(m.seq),
          from: { id: partyKey(m.sender), name: nameOf(partyKey(m.sender)) },
          at: formatSchoolTime(m.sentAt, { timeZone: when.timeZone, language: when.language }),
          text: m.text,
        })),
      }))}
      foot={
        <p className="m-0 border-t-[.5px] border-[rgb(var(--separator))] px-4.5 py-3 text-sm text-[rgb(var(--text-secondary))]">
          {t('supervisedFoot', { a: s.staff, b: s.other })}
        </p>
      }
    />
  )
}
