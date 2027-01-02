/**
 * Supervised (view `messages/supervised`): the principal, vice principal and
 * organization admin read what teachers, families and students write to each
 * other. Read only: nothing is sent and nothing is marked read.
 */
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Eye } from 'lucide-react'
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
  Avatar,
  NoAccess,
  OfflineLine,
  cn,
  useConversationDevice,
} from '@edforge/ui'
import { useConversationMessages, useSupervisedConversations, type Conversation } from '@edforge/api-client/hooks'
import { formatSchoolDate, formatSchoolTime, schoolDayOf } from '@edforge/date-utils'
import { partyKey, transcriptDays } from './conversation-model'
import { useAbout } from './useAbout'
import { dayDate, listTime, type When } from './when'
import type { MessagesPersona } from './segments'

export interface SupervisedProps {
  schoolId: string
  openId?: string
  persona: MessagesPersona
  school: string
  when: When
  online: boolean
  /** The last moment there was a connection, on the school's clock. */
  readAt: string
  onOpen: (conversationId: string) => void
}

/** The staff member first, then the family or student. */
function sides(c: Conversation, someone: string) {
  const name = (m?: Conversation['members'][number]) => m?.label ?? someone
  const staff = c.members.find((m) => m.party.kind === 'staff')
  const other = c.members.find((m) => m !== staff)
  return { staff: name(staff), other: name(other), members: [staff, other].flatMap((m) => (m ? [{ id: partyKey(m.party), name: name(m) }] : [])) }
}

export function Supervised({ schoolId, openId, persona, school, when, online, readAt, onOpen }: SupervisedProps) {
  const { t } = useTranslation('messages')
  const phone = useConversationDevice() === 'phone'
  const list = useSupervisedConversations(schoolId)
  const aboutOf = useAbout(schoolId, persona, list.rows).line
  const [find, setFind] = useState('')
  // The thread beside the list on arrival. Each read is recorded, so it is picked once from the whole
  // list: searching or a new order never opens a conversation nobody chose.
  const [first, setFirst] = useState<{ schoolId: string; id: string }>()
  const top = list.state === 'ready' ? list.rows[0]?.conversationId : undefined
  if (!phone && !openId && top && first?.schoolId !== schoolId) setFirst({ schoolId, id: top })
  const someone = t('someone')
  const offline = online ? undefined : (
    <div className={cn('py-2 [&>p]:m-0', phone ? 'px-1' : 'px-4.5')}>
      <OfflineLine asOf={readAt} offline savesHere={false} note={t('offlineNote')} />
    </div>
  )

  if (list.state === 'loading') return <ConversationSplit list={<ConversationListSkeleton />} thread={<ConversationThreadSkeleton />} />
  if (list.state === 'off') return <EmptyState size="card" title={t('off.talk.title')} description={t('off.talk.body')} />
  if (list.state === 'refused') return <NoAccess page={t('supervised')} />
  if (list.state !== 'ready') return <ErrorState size="card" title={t('supervisedFailed')} onRetry={list.refetch} />
  if (list.rows.length === 0) {
    const none = <ConversationEmpty title={t('supervisedEmpty.title')} body={t('supervisedEmpty.body')} />
    if (phone) return none
    return (
      <ConversationSplit
        list={
          <ConversationList title={t('supervised')} label={t('supervised')}>
            {null}
          </ConversationList>
        }
        thread={none}
      />
    )
  }

  const q = find.trim().toLocaleLowerCase()
  const rows = list.rows.filter((c) => !q || c.members.some((m) => m.label?.toLocaleLowerCase().includes(q)))
  // Beside the list there is always a thread; a phone shows one only once it is chosen.
  const selected = openId ?? (phone ? undefined : first?.schoolId === schoolId ? first.id : undefined)
  const open = list.rows.find((c) => c.conversationId === selected)

  return (
    <>
    {phone && !open && offline}
    <ConversationSplit
      list={
        <ConversationList
          title={t('supervised')}
          label={t('supervised')}
          summary={t('supervisedSummary', { time: readAt })}
          find={list.hasMore || list.rows.length > 20 ? { label: t('findSupervised'), value: find, onChange: setFind } : undefined}
          more={list.hasMore ? { label: t('older'), onPress: list.loadMore } : undefined}
        >
          {list.moreFailed && (
            <p role="alert" className="m-0 px-4.5 py-2 text-sm text-[rgb(var(--state-danger-fg))]">
              {t('supervisedFailed')}
            </p>
          )}
          {rows.map((c) => {
            const s = sides(c, someone)
            return (
              <ConversationRow
                key={c.conversationId}
                title={s.other}
                sub={[t('with', { name: s.staff }), aboutOf(c)].filter(Boolean).join(' · ')}
                at={listTime(c.lastMessageAt, when)}
                preview={c.lastMessagePreview}
                faces={s.members}
                open={c.conversationId === selected}
                label={t('between', { a: s.staff, b: s.other })}
                onOpen={() => onOpen(c.conversationId)}
              />
            )
          })}
        </ConversationList>
      }
      thread={open ? <ReadOnlyThread key={open.conversationId} schoolId={schoolId} conversation={open} about={aboutOf(open)} school={school} when={when} notice={offline} /> : <ConversationEmpty title={t('pick')} body={t('supervisedSummaryShort')} />}
      threadOpen={!!openId && !!open}
      keepsDock
      threadTitle={open ? sides(open, someone).other : t('supervised')}
    />
    </>
  )
}

const firstName = (name: string) => name.split(' ')[0]!

type Page = Pick<NonNullable<ReturnType<typeof useConversationMessages>['data']>, 'items' | 'nextBefore'>
const linesOf = (p: Page) => `${p.items[0]?.seq}-${p.items[p.items.length - 1]?.seq}`
const merge = (a: Page['items'], b: Page['items']) => [...a.filter((m) => !b.some((x) => x.seq === m.seq)), ...b].sort((x, y) => x.seq - y.seq)

function ReadOnlyThread({ schoolId, conversation, about, school, when, notice }: { schoolId: string; conversation: Conversation; about?: string; school: string; when: When; notice?: ReactNode }) {
  const { t } = useTranslation('messages')
  const phone = useConversationDevice() === 'phone'
  const [before, setBefore] = useState<number>()
  const latest = useConversationMessages(schoolId, conversation.conversationId, { supervised: true })
  const older = useConversationMessages(schoolId, conversation.conversationId, { supervised: true, before, canRead: before !== undefined })
  // Every line shown stays: the latest window moves as messages arrive, so what it and the earlier
  // pages have brought is held here, with the cursor for what comes before the oldest of it.
  const [held, setHeld] = useState<Page>()
  // By the lines a page holds, not the object: the same lines answered again change nothing.
  const [taken, setTaken] = useState<{ latest?: string; older?: string }>({})
  const latestKey = latest.data && linesOf(latest.data)
  const olderKey = older.data && linesOf(older.data)
  if (latest.data && latestKey !== taken.latest) {
    setTaken((x) => ({ ...x, latest: latestKey }))
    // No line in common means more arrived than one window holds. Start again from the window, so the
    // earlier button pages back through the gap.
    const joins = held && latest.data.items.some((m) => held.items.some((x) => x.seq === m.seq))
    if (!joins) setBefore(undefined)
    setHeld(joins ? { items: merge(held.items, latest.data.items), nextBefore: held.nextBefore } : { items: latest.data.items, nextBefore: latest.data.nextBefore })
  } else if (before !== undefined && held && older.data && olderKey !== taken.older) {
    setTaken((x) => ({ ...x, older: olderKey }))
    setHeld({ items: merge(held.items, older.data.items), nextBefore: older.data.nextBefore })
  }
  const someone = t('someone')
  const s = sides(conversation, someone)

  if (latest.state === 'loading') return <ConversationThreadSkeleton />
  if (latest.state === 'refused') return <NoAccess page={t('supervised')} />
  if (latest.state !== 'ready') return <ErrorState size="card" title={t('threadFailed')} onRetry={latest.refetch} />

  const nameOf = (key: string) => conversation.members.find((m) => partyKey(m.party) === key)?.label ?? someone
  const items = held?.items ?? latest.data!.items
  const nextBefore = held ? held.nextBefore : latest.data!.nextBefore
  const first = items[0]
  const dateOf = (day: string) => formatSchoolDate(day, 'monthDay', { language: when.language, timeZone: when.timeZone })
  return (
    <ConversationThread
      title={t('between', { a: s.staff, b: s.other })}
      sub={about}
      pageTitle
      footInFlow
      // Both faces beside the names, the teacher's first: whose conversation it is, before a word of it.
      direct={{
        id: conversation.conversationId,
        name: s.staff,
        node: (
          <span className="relative block h-10 w-10">
            {s.members.map((m, i) => (
              <Avatar key={m.id} decorative name={m.name} data-clarity-mask="true" className={cn('absolute h-5.75 w-5.75 text-4xs', i ? 'right-0 bottom-0' : 'top-0 left-0')} />
            ))}
          </span>
        ),
      }}
      notice={
        <>
          <p className="m-0 flex items-start gap-2 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
            <Eye aria-hidden="true" className="h-4.5 w-4.5 flex-none" />
            <span>{t('recorded', { school })}</span>
          </p>
          {notice}
          {before !== undefined && older.state === 'failed' && (
            <p role="alert" className="m-0 pt-2 text-sm text-[rgb(var(--state-danger-fg))]">
              {t('threadFailed')}
            </p>
          )}
        </>
      }
      earlier={nextBefore ? { label: t('earlier'), onPress: () => (before === nextBefore ? older.refetch() : setBefore(nextBefore)) } : undefined}
      start={first && !nextBefore ? t('startedOn', { name: nameOf(partyKey(first.sender)), date: dateOf(schoolDayOf(first.sentAt, when.timeZone) ?? first.sentAt) }) : undefined}
      days={transcriptDays(items, when.timeZone).map((d) => ({
        id: d.day,
        lead: d.day === when.today ? t('today') : formatSchoolDate(d.day, 'weekday', { language: when.language, timeZone: when.timeZone }).split(',')[0],
        date: dayDate(d.day, when),
        messages: d.messages.map((m) => ({
          id: String(m.seq),
          from: { id: partyKey(m.sender), name: nameOf(partyKey(m.sender)) },
          at: formatSchoolTime(m.sentAt, { timeZone: when.timeZone, language: when.language }),
          text: m.text,
        })),
      }))}
      foot={
        <p className={cn('m-0 px-4.5 py-3 text-center text-sm text-[rgb(var(--text-secondary))]', !phone && 'border-t-[.5px] border-[rgb(var(--separator))]')}>
          {t('supervisedFoot', { a: firstName(s.staff), b: firstName(s.other) })}
        </p>
      }
    />
  )
}
