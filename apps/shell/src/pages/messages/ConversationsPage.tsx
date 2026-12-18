/**
 * Staff messages (/messages/conversations; gap 2, flag acadConversations).
 *
 * One idea: a thread you can answer without leaving the list. From 768 px the
 * conversations sit on the left and the open one beside them; on a phone the
 * list is the page and a thread pushes over it. Unread is quiet: a count on
 * the row, the sender's line in semibold. A conversation is staff to staff,
 * direct or a group; the server says who may be messaged.
 */
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { MessageSquare, SquarePen } from 'lucide-react'
import { useFeatureSwitches } from '@edforge/api-client/features'
import type { Conversation } from '@edforge/api-client/school-life'
import { formatSchoolDate, formatSchoolTime, localDigits, schoolDayOf, useSchoolDate, useSchoolSettings } from '@edforge/date-utils'
import { EmptyState, ErrorState, FreshLine, MobilePageFrame, OfflineBanner, Skeleton, cn, focusRing, useIsPhone } from '@edforge/ui'
import { Faces, Transcript } from './Transcript'
import { NewConversation } from './NewConversation'
import { others, titleOf } from './conversation-model'
import { useConversationList, useMe } from './use-conversations'
import { isSwitchedOff } from './use-inbox'
import { card, filled, plain } from './styles'

export default function ConversationsPage() {
  const { t, i18n } = useTranslation('messages')
  const phone = useIsPhone()
  const navigate = useNavigate()
  const params = useParams({ strict: false }) as { conversationId?: string }
  const creating = typeof window !== 'undefined' && window.location.pathname.endsWith('/conversations/new')
  const switches = useFeatureSwitches()
  const on = switches.isOn('acadConversations')
  const { schoolId, party, me, ready } = useMe()
  const { query, items } = useConversationList(schoolId, on && !!party)
  const settings = useSchoolSettings()
  const timeZone = settings?.timezone ?? null

  const off = switches.status !== 'loading' && (!on || (query.isError && isSwitchedOff(query.error)))
  const loading = switches.status === 'loading' || !ready || (on && !!party && query.isPending)
  const openId = params.conversationId ?? null
  const open = items.find((c) => c.conversationId === openId) ?? null
  const unread = items.filter((c) => c.unread > 0)

  const go = (id: string) => void navigate({ to: '/messages/conversations/$conversationId', params: { conversationId: id } })

  const unreadLine = (
    <p className={cn('m-0 text-sm text-[rgb(var(--text-secondary))]', phone ? 'px-1 pb-3' : 'px-4 pt-1 pb-3')}>
      {unread.length > 0 && <>{t('conv.unread', { n: localDigits(unread.reduce((n, c) => n + c.unread, 0), i18n.language) })} · </>}
      <FreshLine asOf={query.dataUpdatedAt} />
    </p>
  )
  const rows = (
    <ol className="m-0 list-none p-0">
      {items.map((c) => (
        <Row key={c.conversationId} c={c} me={me} timeZone={timeZone} current={c.conversationId === openId} onOpen={() => go(c.conversationId)} />
      ))}
    </ol>
  )
  const list = phone ? (
    <div className="flex min-w-0 flex-col">
      {unreadLine}
      <div className={cn(card, 'overflow-hidden')}>{rows}</div>
    </div>
  ) : (
    <div className={cn(card, 'flex min-w-0 flex-col overflow-hidden')}>
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <h2 className="ef-display m-0 text-lg leading-6 font-semibold text-[rgb(var(--text-primary))]">{t('conv.head')}</h2>
        <Link to="/messages/conversations/new" className={plain}>
          <SquarePen aria-hidden="true" className="size-4" />
          {t('conv.new')}
        </Link>
      </div>
      {unreadLine}
      {rows}
    </div>
  )

  const pane = creating ? (
    <div className={card}>{schoolId && <NewConversation schoolId={schoolId} me={me} onStarted={go} />}</div>
  ) : open && schoolId ? (
    <div className={card}>
      <Transcript conversation={open} schoolId={schoolId} me={me} timeZone={timeZone} />
    </div>
  ) : openId && query.isSuccess ? (
    <ErrorState title={t('conv.threadFailed')} onRetry={() => void query.refetch()} />
  ) : (
    <p className="m-0 p-6 text-sm text-[rgb(var(--text-secondary))]">{t('conv.pick')}</p>
  )

  const body = off ? (
    <EmptyState size="page" icon={<MessageSquare />} title={t('conv.off.title')} description={t('conv.off.body')} action={<Link to="/messages" className={plain}>{t('conv.back')}</Link>} />
  ) : ready && !party ? (
    <EmptyState size="page" icon={<MessageSquare />} title={t('conv.empty.title')} description={t('conv.noStaff')} />
  ) : loading ? (
    <Skeleton className="h-96 w-full rounded-[16px]" />
  ) : query.isError ? (
    <ErrorState size="page" title={t('conv.loadFailed')} onRetry={() => void query.refetch()} />
  ) : items.length === 0 && !creating ? (
    <EmptyState
      size="page"
      icon={<MessageSquare />}
      title={t('conv.empty.title')}
      description={t('conv.empty.body')}
      action={<Link to="/messages/conversations/new" className={plain}>{t('conv.new')}</Link>}
    />
  ) : phone ? (
    creating || openId ? pane : list
  ) : (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)] items-start gap-6">
      {list}
      <div className="sticky top-4">{pane}</div>
    </div>
  )

  if (phone) {
    const pushed = creating || !!openId
    return (
      <MobilePageFrame
        chrome="pushed"
        title={creating ? t('conv.start.head') : open ? titleOf(open, me, t('conv.someone')) : t('conv.title')}
        titleDisplay={pushed ? 'hidden' : 'large'}
        back={pushed ? { label: t('conv.title'), href: '/messages/conversations' } : { label: t('inbox.backToday'), href: '/home' }}
        trailing={!pushed && !off ? <Link to="/messages/conversations/new" className={filled}><SquarePen aria-hidden="true" className="size-4" />{t('conv.new')}</Link> : undefined}
      >
        <OfflineBanner className="-mx-4 mb-3" />
        {body}
      </MobilePageFrame>
    )
  }
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-6 pt-6 pb-16 lg:px-8">
      <div className="flex items-center justify-between gap-4">
        <h1 className="ef-display m-0 text-3xl leading-9 font-semibold text-[rgb(var(--text-primary))]">{t('conv.title')}</h1>
        <Link to="/messages" className={plain}>{t('inbox.titleStaff')}</Link>
      </div>
      <OfflineBanner className="rounded-[12px]" />
      {body}
    </div>
  )
}

function Row({ c, me, timeZone, current, onOpen }: { c: Conversation; me: string; timeZone: string | null; current: boolean; onOpen: () => void }) {
  const { t, i18n } = useTranslation('messages')
  const { today } = useSchoolDate()
  const title = titleOf(c, me, t('conv.someone'))
  const people = others(c, me, t('conv.someone'))
  const day = schoolDayOf(c.lastMessageAt, timeZone)
  const when = day === today ? formatSchoolTime(c.lastMessageAt, { language: i18n.language }) : formatSchoolDate(c.lastMessageAt, 'monthDay', { calendar: 'gregorian', language: i18n.language })
  return (
    <li className="border-t border-[rgb(var(--separator))] first:border-t-0">
      <button type="button" onClick={onOpen} aria-current={current ? 'true' : undefined} className={cn('grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 px-4 py-3 text-left', current && 'bg-[rgb(var(--background-tertiary)/0.6)]', focusRing)}>
        <Faces people={people} max={2} />
        <span className="flex min-w-0 flex-col">
          <span className={cn('truncate text-base text-[rgb(var(--text-primary))]', c.unread > 0 ? 'font-semibold' : 'font-medium')}>{title}</span>
          <span className="line-clamp-2 text-sm text-[rgb(var(--text-secondary))]">{c.lastMessagePreview}</span>
        </span>
        <span className="flex flex-col items-end gap-1 text-sm text-[rgb(var(--text-secondary))]">
          {when}
          {c.unread > 0 && <b className="text-[rgb(var(--text-primary))]">{t('conv.unread', { n: localDigits(c.unread, i18n.language) })}</b>}
        </span>
      </button>
    </li>
  )
}
