/** The school's notices, read the way they were written, with one tap to tell the school. */
import { useTranslation } from 'react-i18next'
import { Check, ChevronLeft, ChevronRight, Clock } from 'lucide-react'
import {
  Button,
  ConversationEmpty,
  ConversationList,
  ConversationListGhost,
  ConversationListSkeleton,
  ConversationSplit,
  ConversationThreadSkeleton,
  EmptyState,
  ErrorState,
  NoAccess,
  PAPER,
  SchoolCrest,
  brandFromSchool,
  cn,
  paperColors,
  useConversationDevice,
  type SchoolBrandSource,
} from '@edforge/ui'
import { useSchoolBranding } from '@edforge/identity-services'
import { useDockPlace } from '@edforge/config/dock-place'
import { useAcknowledgeNotice, useNotice, useNotices } from '@edforge/api-client/hooks'
import type { RoleContext } from '@edforge/api-client'
import type { NoticeResponseDto } from '@aibrains/shared-types'
import { formatSchoolDate, formatSchoolTime, schoolDayOf } from '@edforge/date-utils'
import { SchoolLine } from '../../../components/layout/SchoolLine'
import { listTime, type When } from './when'

export interface NoticesViewProps {
  schoolId: string
  school: SchoolBrandSource
  role: RoleContext
  openId: string | undefined
  when: When
  onOpen: (id: string | undefined) => void
}

export function NoticesView({ schoolId, school, role, openId, when, onOpen }: NoticesViewProps) {
  const { t } = useTranslation('messages')
  const phone = useConversationDevice() === 'phone'
  const list = useNotices(schoolId, { view: 'mine', role })
  const rows = [...(list.data?.items ?? [])].sort((a, b) => sentAt(b).localeCompare(sentAt(a)))
  const selected = openId ?? (phone ? undefined : rows[0]?.noticeId)

  // A family's notices are a pushed page on a phone, as the design draws them: Back to Messages in the dock.
  useDockPlace(phone && role !== 'Staff' ? { shape: 'list', kind: 'Conversation', places: false, back: { label: t('title'), href: '/messages' } } : null)

  const title = phone ? (
    <div className="pb-3">
      <h1 className="ef-display m-0 text-3xl leading-9 font-[650]">{t('notice.title')}</h1>
      <SchoolLine />
    </div>
  ) : (
    <h1 className="ef-display m-0 mb-4 text-3xl leading-9 font-[650] touch:text-2xl">{t('notice.title')}</h1>
  )
  const whole = (node: React.ReactNode) => (
    <div>
      {title}
      {node}
    </div>
  )

  if (list.state === 'refused') return <NoAccess page={t('notice.title')} />
  if (list.state === 'off') return whole(<EmptyState size="card" title={t('notice.off.title')} description={t('notice.off.body')} />)
  if (list.state === 'failed' || list.state === 'missing') return whole(<ErrorState size="card" title={t('failed')} onRetry={list.refetch} />)

  const loading = list.state === 'loading'
  const empty = !loading && !openId && rows.length === 0
  const pushed = phone && !!openId

  const listPane = loading ? (
    <ConversationListSkeleton />
  ) : empty ? (
    <ConversationListGhost />
  ) : (
    <ConversationList title={<span className="sr-only">{t('notice.title')}</span>} label={t('notice.title')} summary={t('asOf', { time: formatSchoolTime(new Date(), { timeZone: when.timeZone, language: when.language }) })}>
      <ul className="m-0 flex list-none flex-col p-0">
        {rows.map((n) => (
          <Row key={n.noticeId} notice={n} at={listTime(sentAt(n), when)} current={!phone && n.noticeId === selected} opened={n.noticeId === selected && !phone} onOpen={() => onOpen(n.noticeId)} />
        ))}
      </ul>
    </ConversationList>
  )

  const pane = loading ? (
    <ConversationThreadSkeleton />
  ) : empty ? (
    <ConversationEmpty title={t('notice.empty.title')} body={t('notice.empty.body')} />
  ) : selected ? (
    <NoticePane key={selected} schoolId={schoolId} noticeId={selected} school={school} role={role} when={when} onBack={() => onOpen(undefined)} />
  ) : null

  return (
    <div>
      {!pushed && title}
      {phone && empty ? pane : <ConversationSplit list={listPane} thread={pane} threadOpen={pushed} threadTitle={rows.find((n) => n.noticeId === openId)?.title ?? t('notice.title')} />}
    </div>
  )
}

const sentAt = (n: NoticeResponseDto) => n.publishAt ?? n.createdAt

function Row({ notice, at, current, opened, onOpen }: { notice: NoticeResponseDto; at: string; current: boolean; opened: boolean; onOpen: () => void }) {
  const { t } = useTranslation('messages')
  const unread = !notice.readAt && !opened
  const sub = !notice.requiresAck ? t('notice.fromSchool') : notice.acknowledgedAt ? t('notice.acknowledged') : t('notice.asks')
  return (
    <li className="relative before:absolute before:top-0 before:right-0 before:left-4 before:h-[.5px] before:bg-[rgb(var(--separator))] first:before:hidden">
      <button
        type="button"
        aria-current={current || undefined}
        aria-label={unread ? t('unreadRow', { title: notice.title }) : undefined}
        onClick={onOpen}
        className={cn('flex min-h-14 w-full cursor-pointer items-start gap-2.5 rounded-[var(--radius-md)] border-0 bg-transparent px-4 py-3 text-left text-inherit hover:bg-[rgb(var(--background-tertiary)/0.55)]', current && 'bg-[rgb(var(--background-tertiary))]')}
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-baseline justify-between gap-2">
            <span className={cn('min-w-0', unread ? 'font-semibold' : 'font-medium')}>{notice.title}</span>
            <time className="flex-none text-phone-footnote text-[rgb(var(--text-secondary))]">{at}</time>
          </span>
          <span className="text-sm text-[rgb(var(--text-secondary))]">{sub}</span>
        </span>
        <ChevronRight aria-hidden="true" className="mt-0.5 size-4 flex-none text-[rgb(var(--text-tertiary))]" />
      </button>
    </li>
  )
}

function NoticePane({ schoolId, noticeId, school, role, when, onBack }: { schoolId: string; noticeId: string; school: SchoolBrandSource; role: RoleContext; when: When; onBack: () => void }) {
  const { t } = useTranslation('messages')
  const phone = useConversationDevice() === 'phone'
  const read = useNotice(schoolId, noticeId, { role })
  const back = phone && (
    <Button variant="plain" className="mb-2 self-start" onClick={onBack}>
      <ChevronLeft aria-hidden="true" />
      {t('notice.title')}
    </Button>
  )
  if (read.state === 'loading') return <ConversationThreadSkeleton />
  if (read.state !== 'ready' || !read.data) {
    return (
      <div className="flex flex-col">
        {back}
        <ErrorState size="card" title={read.state === 'failed' ? t('failed') : t('notice.notHere')} onRetry={read.state === 'failed' ? read.refetch : undefined} />
      </div>
    )
  }
  const notice = read.data
  return (
    <section aria-label={notice.title} data-clarity-mask="true" className="flex flex-col">
      {back}
      <Paper schoolId={schoolId} notice={notice} school={school} when={when} />
      <Acknowledge key={notice.noticeId} schoolId={schoolId} notice={notice} role={role} when={when} />
    </section>
  )
}

/** The school's circular: its own crest and colour, never an app card. */
function Paper({ schoolId, notice, school, when }: { schoolId: string; notice: NoticeResponseDto; school: SchoolBrandSource; when: When }) {
  const { t } = useTranslation('messages')
  const branding = useSchoolBranding(schoolId).data?.branding ?? undefined
  const brand = brandFromSchool({ ...school, branding }, PAPER.ink)
  const colors = paperColors(brand)
  const name = brand.name.en ?? brand.name.ne ?? school.name
  const vars = { '--sp-brand': colors.fill, '--sp-on': colors.onFill, '--sp-ink': colors.ink, '--sp-rule': colors.rule, '--sp-paper': PAPER.paper, background: PAPER.paper, color: PAPER.ink } as React.CSSProperties
  const day = schoolDayOf(sentAt(notice), when.timeZone) ?? sentAt(notice).slice(0, 10)
  return (
    <article style={vars} className="overflow-hidden rounded-[var(--radius-md)] shadow-raised">
      <div className="sp-head">
        <SchoolCrest brand={brand} colors={colors} size={30} label={t('notice.crest', { school: name })} />
        <div className="sp-sch">
          <b>{name}</b>
          {brand.motto && <small>{brand.motto.en ?? brand.motto.ne}</small>}
        </div>
      </div>
      <div className="px-5 pt-4 pb-3.5">
        <p className="m-0 flex flex-wrap items-baseline gap-2 text-xs opacity-70">
          <b className="font-semibold">{t('notice.kind')}</b>
          <span>{formatSchoolDate(day, 'long', { language: when.language, timeZone: when.timeZone })}</span>
        </p>
        <h2 className="ef-display my-2 text-2xl leading-7.5 font-[650]">{notice.title}</h2>
        <p className="m-0 text-base leading-6 whitespace-pre-line">{notice.body}</p>
        <p className="m-0 mt-3.5 text-xs opacity-70">
          {t(`notice.for.${notice.audience}`, { school: name })}
          {notice.requiresAck ? ` · ${t('notice.pleaseAcknowledge')}` : ''}
        </p>
      </div>
      {brand.address && (
        <div className="sp-foot">
          <span>{t('notice.kind')}</span>
          <span>{brand.address.en ?? brand.address.ne}</span>
        </div>
      )}
    </article>
  )
}

function Acknowledge({ schoolId, notice, role, when }: { schoolId: string; notice: NoticeResponseDto; role: RoleContext; when: When }) {
  const { t } = useTranslation('messages')
  const phone = useConversationDevice() === 'phone'
  const ack = useAcknowledgeNotice(schoolId, role)
  if (!notice.requiresAck) return <p className="m-0 mt-4 text-sm text-[rgb(var(--text-secondary))]">{t('notice.noAck')}</p>
  const doneAt = notice.acknowledgedAt ?? ack.data?.acknowledgedAt
  if (doneAt) {
    return (
      <p role="status" className="m-0 mt-4 flex items-center gap-2.5 rounded-[var(--radius-md)] bg-[rgb(var(--state-success-bg))] px-3.5 py-3 text-[rgb(var(--state-success-fg))]">
        <Check aria-hidden="true" className="size-5 flex-none" />
        <span>{t('notice.done', { time: formatSchoolTime(doneAt, { timeZone: when.timeZone, language: when.language }) })}</span>
      </p>
    )
  }
  if (ack.isPaused) {
    return (
      <p role="status" className="m-0 mt-4 flex items-center gap-2.5 rounded-[var(--radius-md)] bg-[rgb(var(--background-tertiary))] px-3.5 py-3">
        <Clock aria-hidden="true" className="size-4 flex-none" />
        <span>{t('notice.waiting')}</span>
      </p>
    )
  }
  return (
    <div className="mt-4 flex flex-col gap-2.5">
      <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t(`notice.ask.${role}`)}</p>
      <Button className={cn('min-h-12', !phone && 'self-start')} isLoading={ack.isPending} onClick={() => ack.mutate(notice.noticeId)}>
        <Check aria-hidden="true" />
        {t('notice.tell')}
      </Button>
      {ack.isError && (
        <p role="alert" className="m-0 text-sm">
          {t('notice.ackFailed')}
        </p>
      )}
    </div>
  )
}
