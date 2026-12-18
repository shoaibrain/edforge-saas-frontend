/**
 * One staff conversation: the messages by day, oldest at the top, each with
 * its sender's face; a quoted reply shows what it answers; a member's face
 * under a message says they have read up to it. The box at the foot sends; a
 * send shows at once and a failed one stays with Retry.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CornerUpLeft, Send } from 'lucide-react'
import { formatSchoolDate, formatSchoolTime, useSchoolDate } from '@edforge/date-utils'
import type { Conversation, ConversationMessage } from '@edforge/api-client/school-life'
import { Avatar, ErrorState, Skeleton, cn, focusRing } from '@edforge/ui'
import { dayName } from './inbox-model'
import { myReadSeq, others, partyKey, quoteOf, readMarks, titleOf, transcriptDays, type Person } from './conversation-model'
import { useMarkRead, useOutbox, useTranscript } from './use-conversations'
import { filled } from './styles'

interface TranscriptProps {
  conversation: Conversation
  schoolId: string
  me: string
  timeZone?: string | null
}

export function Transcript({ conversation, schoolId, me, timeZone }: TranscriptProps) {
  const { t, i18n } = useTranslation('messages')
  const { today } = useSchoolDate()
  const { query, messages, reads } = useTranscript(schoolId, conversation.conversationId)
  const { outbox, send, discard } = useOutbox(schoolId, conversation.conversationId)
  const [replyTo, setReplyTo] = useState<ConversationMessage | null>(null)
  const [draft, setDraft] = useState('')
  const end = useRef<HTMLDivElement>(null)

  const someone = t('conv.someone')
  const people = useMemo(() => others(conversation, me, someone), [conversation, me, someone])
  const nameOf = useMemo(() => new Map(conversation.members.map((m) => [partyKey(m.party), m.label?.trim() || someone])), [conversation.members, someone])
  const marks = useMemo(() => readMarks(reads, people, me), [reads, people, me])
  const days = useMemo(() => transcriptDays(messages, timeZone), [messages, timeZone])
  const newest = messages[messages.length - 1]?.seq ?? 0
  const title = titleOf(conversation, me, someone)

  useMarkRead(schoolId, conversation.conversationId, newest, myReadSeq(reads, me), query.isSuccess)
  useEffect(() => {
    setReplyTo(null)
    setDraft('')
  }, [conversation.conversationId])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [newest, outbox.length, conversation.conversationId])

  const submit = () => {
    const text = draft.trim()
    if (!text) return
    send({ clientMessageId: crypto.randomUUID(), text, replyToSeq: replyTo?.seq, failed: false })
    setDraft('')
    setReplyTo(null)
  }
  const bySeq = new Map(messages.map((m) => [m.seq, m]))
  const line =
    conversation.kind === 'group'
      ? t('conv.people', { count: conversation.members.length, names: people.map((x) => x.name.split(/\s+/)[0]).join(', ') })
      : t('conv.direct', { name: people[0]?.name ?? someone })

  return (
    <section aria-label={title} className="flex min-h-0 flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-[rgb(var(--separator))] px-4 py-3">
        <div className="min-w-0">
          <h2 className="ef-display m-0 truncate text-lg leading-6 font-semibold text-[rgb(var(--text-primary))]">{title}</h2>
          <p className="m-0 truncate text-sm text-[rgb(var(--text-secondary))]">{line}</p>
        </div>
        <Faces people={people} />
      </header>

      <div className="flex max-h-[60vh] min-h-64 flex-col gap-1 overflow-y-auto px-4 py-4" tabIndex={0} aria-label={title}>
        <p className="m-0 self-center pb-2 text-center text-sm text-[rgb(var(--text-secondary))]">{t('conv.kept')}</p>
        {query.hasNextPage && (
          <button type="button" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()} className={cn('self-center rounded-md px-3 py-1 text-sm font-medium text-[rgb(var(--tint-ink))] hover:underline', focusRing)}>
            {t('conv.earlier')}
          </button>
        )}
        {query.isPending ? (
          <Skeleton className="h-32 w-full rounded-[12px]" />
        ) : query.isError && messages.length === 0 ? (
          <ErrorState title={t('conv.threadFailed')} onRetry={() => void query.refetch()} />
        ) : (
          days.map((day) => {
            const name = dayName(day.day, today)
            return (
              <div key={day.day} className="flex flex-col gap-3">
                <h3 className="m-0 self-center py-2 text-sm font-semibold text-[rgb(var(--text-secondary))]">
                  {name === 'other' ? formatSchoolDate(day.day, 'weekday', { language: i18n.language }) : t(`inbox.${name}`)}
                  <span className="font-normal"> {formatSchoolDate(day.day, 'monthDay', { calendar: 'gregorian', language: i18n.language })}</span>
                </h3>
                {day.messages.map((m) => {
                  const mine = partyKey(m.sender) === me
                  const quoted = m.replyToSeq ? bySeq.get(m.replyToSeq) : undefined
                  const readers = marks.at.get(m.seq) ?? []
                  return (
                    <article key={m.seq} className="group flex gap-3" aria-label={`${mine ? t('conv.you') : nameOf.get(partyKey(m.sender)) ?? someone}, ${formatSchoolTime(m.sentAt, { language: i18n.language })}`}>
                      <Avatar decorative personKind="staff" personId={m.sender.id} name={nameOf.get(partyKey(m.sender))} size="sm" className="mt-0.5 size-8 flex-none" />
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <div className="flex items-baseline gap-2">
                          <b className="text-base font-semibold text-[rgb(var(--text-primary))]">{mine ? t('conv.you') : nameOf.get(partyKey(m.sender)) ?? someone}</b>
                          <span className="text-sm text-[rgb(var(--text-secondary))]">{formatSchoolTime(m.sentAt, { language: i18n.language })}</span>
                          <button type="button" onClick={() => setReplyTo(m)} aria-label={t('conv.reply')} className={cn('ml-auto rounded-md p-1 text-[rgb(var(--text-secondary))] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 touch:opacity-100', focusRing)}>
                            <CornerUpLeft aria-hidden="true" className="size-4" />
                          </button>
                        </div>
                        {m.replyToSeq && (
                          <p className="m-0 flex items-center gap-2 rounded-[10px] bg-[rgb(var(--background-tertiary))] px-3 py-1.5 text-sm text-[rgb(var(--text-secondary))]">
                            <CornerUpLeft aria-hidden="true" className="size-3.5 flex-none" />
                            <b className="font-semibold">{quoted ? (partyKey(quoted.sender) === me ? t('conv.you') : (nameOf.get(partyKey(quoted.sender)) ?? someone).split(' ')[0]) : ''}</b>
                            <span className="truncate">{quoted ? quoteOf(quoted.text) : ''}</span>
                          </p>
                        )}
                        <p className="m-0 text-base whitespace-pre-line text-[rgb(var(--text-primary))]">{m.text}</p>
                        {(readers.length > 0 || marks.allRead === m.seq) && <ReadLine readers={readers} everyone={marks.allRead === m.seq} />}
                      </div>
                    </article>
                  )
                })}
              </div>
            )
          })
        )}
        {outbox.map((o) => (
          <article key={o.clientMessageId} className="flex gap-3 opacity-80">
            <Avatar decorative personKind="staff" personId={me.split(':')[1]} size="sm" className="mt-0.5 size-8 flex-none" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <b className="text-base font-semibold">{t('conv.you')}</b>
              <p className="m-0 text-base whitespace-pre-line">{o.text}</p>
              {o.failed ? (
                <p role="alert" className="m-0 flex items-center gap-3 text-sm text-[rgb(var(--text-secondary))]">
                  {t('conv.failed')}
                  <button type="button" onClick={() => send(o)} className={cn('font-semibold text-[rgb(var(--tint-ink))] hover:underline', focusRing)}>{t('conv.retry')}</button>
                  <button type="button" onClick={() => discard(o.clientMessageId)} className={cn('hover:underline', focusRing)}>{t('conv.discard')}</button>
                </p>
              ) : (
                <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('conv.sending')}</p>
              )}
            </div>
          </article>
        ))}
        <div ref={end} />
      </div>

      <div className="flex flex-col gap-2 border-t border-[rgb(var(--separator))] p-3">
        {replyTo && (
          <p className="m-0 flex items-center justify-between gap-2 rounded-[10px] bg-[rgb(var(--background-tertiary))] px-3 py-1.5 text-sm text-[rgb(var(--text-secondary))]">
            <span className="truncate">{t('conv.replyingTo', { name: partyKey(replyTo.sender) === me ? t('conv.you') : (nameOf.get(partyKey(replyTo.sender)) ?? someone).split(' ')[0] })}: {quoteOf(replyTo.text)}</span>
            <button type="button" onClick={() => setReplyTo(null)} className={cn('font-medium text-[rgb(var(--tint-ink))]', focusRing)}>{t('conv.cancelReply')}</button>
          </p>
        )}
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <textarea
            aria-label={t('conv.placeholder', { title })}
            placeholder={t('conv.placeholder', { title })}
            value={draft}
            maxLength={4000}
            rows={1}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                submit()
              }
            }}
            className={cn('max-h-32 min-h-11 flex-1 resize-none rounded-[14px] bg-[rgb(var(--background-tertiary))] px-4 py-2.5 text-base text-[rgb(var(--text-primary))]', focusRing)}
          />
          <button type="submit" disabled={!draft.trim()} className={filled}>
            <Send aria-hidden="true" className="size-4" />
            {t('conv.send')}
          </button>
        </form>
      </div>
    </section>
  )
}

export function Faces({ people, max = 5 }: { people: readonly Person[]; max?: number }) {
  return (
    <span aria-hidden="true" className="flex flex-none -space-x-2">
      {people.slice(0, max).map((p) => (
        <Avatar key={partyKey(p.party)} decorative personKind="staff" personId={p.party.id} name={p.name} size="sm" className="size-7 ring-2 ring-[rgb(var(--background-secondary))]" />
      ))}
    </span>
  )
}

function ReadLine({ readers, everyone }: { readers: readonly Person[]; everyone: boolean }) {
  const { t } = useTranslation('messages')
  return (
    <p className="m-0 flex items-center justify-end gap-2 text-sm text-[rgb(var(--text-secondary))]">
      {everyone ? t('conv.readBy') : t('conv.readUpTo')}
      <Faces people={readers} max={4} />
      <span className="sr-only">{readers.map((r) => r.name).join(', ')}</span>
    </p>
  )
}
