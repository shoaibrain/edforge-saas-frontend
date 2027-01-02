/**
 * The Conversation layout (locked pending/conversations, messages/segments and
 * messages/supervised; their cv- styles are built here once).
 *
 * A transcript, not left and right bubbles: every message carries its sender's
 * face and name, a reply quotes the line it answers, and read receipts are the
 * readers' own faces under the last message each of them has read. Desktop and
 * iPad: the list beside the open thread (N-13). Phone: the list, and the thread
 * as a pushed page whose message box takes the dock's place, with Back beside
 * it (DK-16); Back returns to the list where it was.
 */
import { createPortal } from 'react-dom'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  Fragment,
} from 'react'
import { useTranslation } from 'react-i18next'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'
import { ChevronLeft, ChevronUp, CircleAlert, Clock, Paperclip, RefreshCw, Reply, Send, SquarePen, Search, X } from 'lucide-react'
import { cn, focusRing, focusRingInset } from '../../../utils'
import { useMediaQuery } from '../../../hooks/useMediaQuery'
import { Avatar } from '../../Avatar'
import { PlainInput, PlainTextarea } from '../../forms'
import { stateButton } from '../../states/state-button'
import { useConversationDevice } from './device'

export interface ConversationFace {
  id: string
  name: string
  photoUrl?: string | null
  schoolPhotoUrl?: string | null
  /** Drawn instead of the avatar: the school's own crest on what the school sends. */
  node?: ReactNode
}

export interface ConversationAction {
  label: string
  onPress: () => void
}

const card = 'rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] shadow-raised dark:shadow-none dark:border-[.5px] dark:border-[rgb(var(--separator))]'
const heading = 'ef-display m-0 text-lg leading-6.5 font-semibold text-[rgb(var(--text-primary))]'
const secondary = 'text-[rgb(var(--text-secondary))]'

function Face({ face, className }: { face: ConversationFace; className?: string }) {
  if (face.node) return <span aria-hidden="true" className={cn('flex items-center justify-center', className)}>{face.node}</span>
  return (
    <Avatar
      decorative
      name={face.name}
      photoUrl={face.photoUrl}
      schoolPhotoUrl={face.schoolPhotoUrl}
      className={className}
      data-clarity-mask="true"
    />
  )
}

/* ---------- the frame ---------- */

export interface ConversationSplitProps {
  /** The segment bar above both panes (Messages' .ef-seg and the Supervised pill). */
  segments?: ReactNode
  list: ReactNode
  /** The open thread, or the empty or loading pane. */
  thread?: ReactNode
  /** Phone: the thread is pushed over the list. Ignored on iPad and desktop, where both show. */
  threadOpen?: boolean
  /** Phone: the pushed thread's name for the shell's bar, which hides the dock while the message box has the foot. */
  threadTitle?: string
  /** Phone: the pushed thread has no message box (read only), so the shell's bar stays, with its Back. */
  keepsDock?: boolean
  className?: string
}

export function ConversationSplit({ segments, list, thread, threadOpen = false, threadTitle = '', keepsDock = false, className }: ConversationSplitProps) {
  const device = useConversationDevice()
  const phone = device === 'phone'
  const listScroll = useRef(0)
  const pushed = phone && threadOpen

  useEffect(() => {
    if (!phone || pushed) return
    const keep = () => {
      listScroll.current = window.scrollY
    }
    window.addEventListener('scroll', keep, { passive: true })
    return () => window.removeEventListener('scroll', keep)
  }, [phone, pushed])

  useLayoutEffect(() => {
    if (!phone) return
    window.scrollTo(0, pushed ? 0 : listScroll.current)
  }, [phone, pushed])

  useLayoutEffect(() => {
    if (!pushed || keepsDock) return
    const handle = publishPhoneChrome({ title: threadTitle, hideTabBar: true })
    return () => handle.release()
  }, [pushed, keepsDock, threadTitle])

  if (phone) {
    return (
      <div className={className} data-conversation="phone">
        <div hidden={pushed}>
          {segments}
          {list}
        </div>
        {pushed && thread}
      </div>
    )
  }

  return (
    <div className={className} data-conversation={device}>
      {segments}
      <div
        className={cn(
          'grid min-h-115 grid-rows-[minmax(0,1fr)]',
          device === 'desktop'
            ? 'grid-cols-[344px_minmax(0,1fr)] gap-5'
            : 'grid-cols-[330px_minmax(0,1fr)] gap-4',
          device === 'desktop'
            ? segments ? 'h-[calc(100dvh-228px)]' : 'h-[calc(100dvh-176px)]'
            : segments ? 'h-[calc(100dvh-307px)]' : 'h-[calc(100dvh-255px)]',
        )}
      >
        {list}
        {thread}
      </div>
    </div>
  )
}

/* ---------- the list ---------- */

export interface ConversationListProps {
  /** "Colleagues", "Families": the segment's name. Not drawn on a phone, where the dock carries New. */
  title: ReactNode
  /** The plain New button beside the title. */
  newAction?: ConversationAction & { shortLabel?: string }
  /** "2 unread in one conversation · As of 10:48 AM". */
  summary?: ReactNode
  /** Big lists: a find field above the rows. */
  find?: { label: string; value: string; onChange: (value: string) => void }
  /** Big lists: "Older conversations" below the rows. */
  more?: ConversationAction
  /** The list's accessible name. */
  label?: string
  children: ReactNode
  className?: string
}

function ListNew({ action }: { action: NonNullable<ConversationListProps['newAction']> }) {
  return (
    <button type="button" className={cn(stateButton.plain, 'touch:text-base touch:leading-[1.4]', focusRing)} aria-label={action.label} onClick={action.onPress}>
      <SquarePen aria-hidden="true" />
      {action.shortLabel ?? action.label}
    </button>
  )
}

export function ConversationList({ title, newAction, summary, find, more, label, children, className }: ConversationListProps) {
  const { t } = useTranslation('common')
  const phone = useConversationDevice() === 'phone'
  return (
    <section
      aria-label={label ?? t('conversation.conversations', 'Conversations')}
      className={cn(phone ? 'contents' : cn(card, 'min-h-0 overflow-y-auto pt-1.5 pb-2.5'), className)}
    >
      {!phone && (
        <div className="flex items-center justify-between gap-2 pt-1.5 pr-2.5 pl-4">
          <h2 className={heading}>{title}</h2>
          {newAction && <ListNew action={newAction} />}
        </div>
      )}
      {find && (
        <label
          className={cn(
            'flex items-center gap-2 rounded-[var(--radius-sm)] px-3',
            secondary,
            phone ? 'mb-2.5 h-11 bg-[rgb(var(--background-secondary))]' : 'mx-3 mt-2 mb-1.5 h-9.5 bg-[rgb(var(--background-tertiary))]',
          )}
        >
          <Search aria-hidden="true" className="h-4.5 w-4.5 flex-none" />
          <PlainInput
            type="search"
            aria-label={find.label}
            placeholder={find.label}
            value={find.value}
            onChange={(e) => find.onChange(e.target.value)}
            className="flex-1 text-sm text-[rgb(var(--text-primary))] placeholder:text-[rgb(var(--text-secondary))]"
          />
        </label>
      )}
      {summary && <p className={cn('m-0 text-phone-footnote leading-4.5', secondary, phone ? 'mx-1 mb-2.5' : 'mx-4 mt-0.5 mb-2')}>{summary}</p>}
      <div className={cn(phone && 'mt-1 overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))]')}>{children}</div>
      {more && (
        <button type="button" className={cn(stateButton.plain, focusRing, 'mt-1.5 ml-2')} onClick={more.onPress}>
          {more.label}
        </button>
      )}
    </section>
  )
}

export interface ConversationRowProps {
  title: ReactNode
  /** "10:42 AM", "Yesterday", "Feb 5". */
  at: ReactNode
  /** The last line, with "Daniel: " in front for a group or your own line. Clamped to two lines. */
  preview: ReactNode
  /** A line under the name: who the conversation is with or about. */
  sub?: ReactNode
  /** One face for a direct conversation; the first two others' faces for a group. */
  faces: readonly ConversationFace[]
  /** The frame's word for unread where it draws one ("New") in place of the count. */
  unreadWord?: string
  unread?: number
  open?: boolean
  href?: string
  onOpen?: () => void
  /** The row's name for a screen reader: the title and its unread count. */
  label: string
}

export function ConversationRow({ sub, title, at, preview, faces, unreadWord, unread = 0, open = false, href = '#', onOpen, label }: ConversationRowProps) {
  const { t } = useTranslation('common')
  const un = unread > 0
  const pair = faces.length > 1
  const go = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!onOpen || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    onOpen()
  }
  return (
    <a
      href={href}
      onClick={go}
      aria-label={label}
      aria-current={open ? 'true' : undefined}
      data-clarity-mask="true"
      data-open={open || undefined}
      data-item
      className={cn(
        'group/row relative flex min-h-16 items-start gap-3 py-2.5 pr-3.5 pl-4 text-inherit no-underline',
        'before:absolute before:top-0 before:right-0 before:left-17 before:h-[.5px] before:bg-[rgb(var(--separator))] first:before:hidden data-[open]:before:opacity-0 [[data-open]+&]:before:opacity-0',
        open ? 'bg-[rgb(var(--background-tertiary))]' : 'hover:bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_55%,transparent)]',
        focusRingInset,
      )}
    >
      {pair ? (
        <span aria-hidden="true" className="relative h-10 w-10 flex-none">
          <Face face={faces[0]} className={cn('absolute top-0 left-0 h-5.75 w-5.75 text-4xs', open && 'outline-1 -outline-offset-1 outline-[rgb(var(--separator))]')} />
          <Face face={faces[1]} className={cn('absolute right-0 bottom-0 h-5.75 w-5.75 text-4xs', open && 'outline-1 -outline-offset-1 outline-[rgb(var(--separator))]')} />
        </span>
      ) : (
        faces[0] && <Face face={faces[0]} className="h-10 w-10 flex-none" />
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-baseline gap-2">
          <b className={cn('min-w-0 flex-1 truncate text-phone-subhead leading-5.25', un ? 'font-[650]' : 'font-medium')}>{title}</b>
          <time className={cn(/* allow-arbitrary-spacing: the approved screen's times are 12px; text-xs is larger here */ 'text-[12px] leading-4 whitespace-nowrap tabular-nums', secondary)}>{at}</time>
        </span>
        {sub && <span className={cn('truncate text-sm leading-5', un ? 'text-[rgb(var(--text-primary))]' : secondary)}>{sub}</span>}
        <span className="flex items-start gap-2">
          <span className={cn('line-clamp-2 min-w-0 flex-1 text-sm leading-5', un ? 'text-[rgb(var(--text-primary))]' : secondary)}>{preview}</span>
          {un && (
            <span className="text-xs leading-5 font-semibold whitespace-nowrap text-[rgb(var(--text-primary))]">
              {unreadWord ?? t('conversation.unread', { count: unread, defaultValue: '{{count}} unread' })}
            </span>
          )}
        </span>
      </span>
    </a>
  )
}

/* ---------- the thread ---------- */

export interface ConversationMessage {
  id: string
  from: ConversationFace
  /** Your own message: named "You". */
  mine?: boolean
  /** "New": arrived since the reader last looked. */
  isNew?: ReactNode
  /** "9:40 AM". */
  at: ReactNode
  text: ReactNode
  /** The photos and files it carries, under its words. */
  files?: ReactNode
  /** The line this one answers. */
  replyTo?: { name: ReactNode; text: ReactNode }
  /** Your message waiting for the network, or one that didn't send. */
  status?: 'queued' | 'failed'
  /** Those whose last read message this is: their faces sit under it. */
  readBy?: readonly ConversationFace[]
  /** Everyone else has read up to here: "Read by everyone". */
  readByEveryone?: boolean
}

export interface ConversationDay {
  id: string
  /** "Today", "Tuesday". */
  lead: ReactNode
  /** "Wednesday, Feb 10". */
  date: ReactNode
  messages: readonly ConversationMessage[]
}

export interface ConversationThreadProps {
  title: ReactNode
  /** "6 people · Daniel, Ryan, Dominic, Rebecca, Jasmine and you", or a colleague's job. */
  sub?: ReactNode
  /** Whom the line under the title is about: their face leads it. */
  subFace?: ConversationFace
  /** On a phone the thread is its own page: its title is then the page's heading. */
  pageTitle?: boolean
  /** A group's members, first five shown at the head. */
  members?: readonly ConversationFace[]
  /** A direct conversation: the other person's face beside the title. */
  direct?: ConversationFace
  /** A line under the head: the offline line, or Supervised's record line. */
  notice?: ReactNode
  /** "Daniel Okafor started this group on Jan 23. Messages are kept for 400 days." */
  start?: ReactNode
  /** Big threads: the gray button above the oldest day shown. */
  earlier?: ConversationAction
  days: readonly ConversationDay[]
  /** The first message the reader hasn't seen, and the line drawn above it: "New since you last looked". */
  newFrom?: { id: string; label: ReactNode }
  /** Reply on each message; leave out for a read-only thread. */
  onReply?: (message: ConversationMessage) => void
  /** Try again on a message that didn't send. */
  onRetry?: (message: ConversationMessage) => void
  /** The message box, or the read-only line where it would be. Leave out for nothing at all. */
  foot?: ReactNode
  /** Where the thread opens: at the newest message, or at the top once earlier days are loaded. @default 'latest' */
  openAt?: 'latest' | 'top'
  /** Phone: the foot is a line that ends the page, not the message box fixed over it, so no room is kept under the last message. */
  footInFlow?: boolean
  className?: string
}

/** On a phone the page itself scrolls (the shell's main), not the thread. */
function pageScroller(el: HTMLElement): HTMLElement {
  return el.closest<HTMLElement>('#main-content') ?? (document.scrollingElement as HTMLElement | null) ?? document.documentElement
}

export function ConversationThread({
  title,
  sub,
  subFace,
  pageTitle = false,
  members,
  direct,
  notice,
  start,
  earlier,
  days,
  newFrom,
  onReply,
  onRetry,
  foot,
  openAt = 'latest',
  footInFlow = false,
  className,
}: ConversationThreadProps) {
  const { t } = useTranslation('common')
  const phone = useConversationDevice() === 'phone'
  const scroller = useRef<HTMLDivElement>(null)
  const last = days.at(-1)?.messages.at(-1)
  // Receipts say "Read by" on the newest message that was sent: one still sending or failed can't be read.
  const lastSent = days.flatMap((d) => d.messages).filter((m) => !m.status).at(-1)

  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    const target = phone ? pageScroller(el) : el
    target.scrollTop = openAt === 'top' ? 0 : target.scrollHeight
  }, [phone, openAt, last?.id, last?.status])

  // A file's card grows once its link answers: a reader at the newest message stays there.
  useEffect(() => {
    const el = scroller.current
    if (!el || openAt === 'top' || typeof ResizeObserver === 'undefined') return
    const target = phone ? pageScroller(el) : el
    const events: EventTarget = phone ? window : el
    let atEnd = true
    let was = target.scrollTop
    // Only moving up leaves the end: content can grow between a scroll and its event.
    const onScroll = () => {
      if (target.scrollHeight - target.scrollTop - target.clientHeight < 4) atEnd = true
      else if (target.scrollTop < was) atEnd = false
      was = target.scrollTop
    }
    events.addEventListener('scroll', onScroll, { passive: true })
    const grown = new ResizeObserver(() => {
      if (atEnd) target.scrollTop = target.scrollHeight
    })
    // The box that counts the padding too: on a phone the room kept for the message box grows.
    // The thread itself too: it gets shorter when the message box under it gets taller.
    for (const part of phone ? [el] : [el, ...Array.from(el.children)]) grown.observe(part, { box: 'border-box' })
    return () => {
      events.removeEventListener('scroll', onScroll)
      grown.disconnect()
    }
  }, [phone, openAt, last?.id])

  const Title = phone && pageTitle ? 'h1' : 'h2'
  const titleClass = cn(heading, phone && (pageTitle ? 'text-[1.375rem] leading-7 font-[650]' : 'text-2xl leading-7.5'))
  const head = direct ? (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <Face face={direct} className="h-10 w-10 flex-none" />
      <span className="min-w-0">
        <Title className={titleClass}>{title}</Title>
        {sub && (
          <p className={cn('m-0 mt-0.5 flex items-center gap-1.5 text-phone-footnote leading-4.5', secondary)}>
            {subFace && <Face face={subFace} className="h-5 w-5 flex-none text-4xs" />}
            <span className="min-w-0">{sub}</span>
          </p>
        )}
      </span>
    </div>
  ) : (
    <>
      <div className="min-w-0 flex-1">
        <Title className={titleClass}>{title}</Title>
        {sub && <p className={cn('m-0 mt-0.5 text-phone-footnote leading-4.5', secondary)}>{sub}</p>}
      </div>
      {members && members.length > 0 && !phone && (
        <span aria-hidden="true" className="flex flex-none gap-0.75">
          {members.slice(0, 5).map((m) => (
            <Face key={m.id} face={m} className="h-7 w-7 text-3xs shadow-[0_0_0_2px_rgb(var(--background-secondary))]" />
          ))}
        </span>
      )}
    </>
  )

  return (
    <section
      aria-label={typeof title === 'string' ? title : undefined}
      className={cn(
        // A caution makes the fixed box taller on a phone, so the last message needs more room under it.
        phone ? 'relative' : cn(card, 'flex min-h-0 flex-col overflow-hidden'),
        className,
      )}
    >
      <header className={cn('flex items-center gap-3', phone ? 'px-0.5 pt-1.5 pb-3' : 'border-b-[.5px] border-[rgb(var(--separator))] px-4.5 pt-3.5 pb-3')}>
        {head}
      </header>
      {notice && <div className={cn(!phone && 'border-b-[.5px] border-[rgb(var(--separator))] px-4.5 py-2')}>{notice}</div>}
      <div
        ref={scroller}
        tabIndex={0}
        aria-label={t('conversation.messages', 'Messages')}
        className={cn('flex flex-col', phone ? !footInFlow && /* allow-arbitrary-spacing: the message box's own height, and the room the drawing leaves around it */ 'pb-[min(calc(var(--conversation-foot,60px)+90px),max(360px,calc(var(--conversation-foot,60px)+24px)))]' : 'min-h-0 flex-1 overflow-y-auto px-4.5 pt-2 pb-3', focusRingInset)}
      >
        <div className="mt-auto" />
        {earlier && (
          <div className="my-1.5 flex justify-center">
            <button type="button" className={cn(stateButton.filled, 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] hover:brightness-[.97]', focusRing)} onClick={earlier.onPress}>
              <ChevronUp aria-hidden="true" className="!h-4 !w-4" />
              {earlier.label}
            </button>
          </div>
        )}
        {start && !earlier && <p className="mx-auto mt-2.5 mb-1 max-w-[46ch] text-center text-phone-footnote leading-4.5 text-[rgb(var(--text-tertiary))]">{start}</p>}
        {days.map((day) => (
          <div key={day.id}>
            <p className={cn('mt-3.5 mb-2 text-center text-phone-footnote leading-4.5', secondary)}>
              <b className="mr-1 font-semibold text-[rgb(var(--text-primary))]">{day.lead}</b> {day.date}
            </p>
            {day.messages.map((m, i) => (
              <Fragment key={m.id}>
                {newFrom?.id === m.id && (
                  <p className="mt-2.5 mb-1 flex items-center gap-2.5 text-xs leading-4 font-semibold text-[rgb(var(--tint-ink))] before:h-px before:flex-1 before:scale-y-50 before:bg-[rgb(var(--tint))] before:opacity-50 after:h-px after:flex-1 after:scale-y-50 after:bg-[rgb(var(--tint))] after:opacity-50">
                    <span>{newFrom.label}</span>
                  </p>
                )}
                <ConversationLine
                  message={m}
                  continued={i > 0 && newFrom?.id !== m.id && day.messages[i - 1].from.id === m.from.id && !m.replyTo && !day.messages[i - 1].readBy?.length}
                  last={m === lastSent}
                  onReply={onReply}
                  replyShown={pageTitle}
                  onRetry={onRetry}
                />
              </Fragment>
            ))}
          </div>
        ))}
      </div>
      {foot}
    </section>
  )
}

interface ConversationLineProps {
  message: ConversationMessage
  continued: boolean
  last: boolean
  onReply?: (message: ConversationMessage) => void
  onRetry?: (message: ConversationMessage) => void
  /** On a thread that is its own page, each message's Reply stays in sight on a phone. */
  replyShown?: boolean
}

function ConversationLine({ message: m, continued, last, onReply, onRetry, replyShown }: ConversationLineProps) {
  const { t } = useTranslation('common')
  const touch = useMediaQuery('(pointer: coarse)')
  const device = useConversationDevice()
  const desktop = device === 'desktop'
  // No room to wait for a pointer on a phone: the drawing shows the reply mark on every message.
  const marked = touch || device === 'phone'
  const you = t('conversation.you', 'You')
  const pending = !!m.status
  return (
    <>
      <article
        data-clarity-mask="true"
        data-status={m.status}
        tabIndex={touch && onReply ? 0 : undefined}
        className={cn(
          'group/msg relative -mr-1.5 -ml-1 flex items-start gap-3 rounded-[var(--radius-md)] pr-1.5 pb-1.5 pl-1',
          continued ? 'mt-0.5 pt-0' : 'mt-0.5 pt-1.5',
          !marked && 'hover:bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_45%,transparent)]',
        )}
      >
        {continued ? <span className="w-8 flex-none" /> : <Face face={m.from} className="h-8 w-8 flex-none text-xs" />}
        <div className="min-w-0 flex-1">
          {!continued && (
            <p className="m-0 flex items-baseline gap-2 text-sm leading-5">
              <b className="whitespace-nowrap font-semibold text-[rgb(var(--text-primary))]">{m.mine ? you : m.from.name}</b>
              <time className={cn(/* allow-arbitrary-spacing: the approved screen's times are 12px; text-xs is larger here */ 'text-[12px] tabular-nums', secondary)}>{m.at}</time>
              {m.isNew && <span className="rounded-full bg-[rgb(var(--tint-weak))] px-1.5 text-xs leading-4 font-semibold text-[rgb(var(--tint-ink))]">{m.isNew}</span>}
            </p>
          )}
          {m.replyTo && (
            <p className={cn('my-1 flex max-w-140 items-baseline gap-1.5 rounded-[var(--radius-sm)] bg-[rgb(var(--background-tertiary))] px-2.5 py-1.5 text-phone-footnote leading-4.5', secondary)}>
              <Reply aria-hidden="true" className="h-3.5 w-3.5 flex-none self-center" />
              <b className="flex-none font-semibold text-[rgb(var(--text-primary))]">{m.replyTo.name}</b>
              <span className="min-w-0 truncate">{m.replyTo.text}</span>
            </p>
          )}
          <p className={cn('m-0 mt-px [overflow-wrap:anywhere]', desktop ? 'text-sm leading-5.25' : 'text-phone-subhead leading-5.5', m.status === 'queued' ? secondary : 'text-[rgb(var(--text-primary))]')}>
            {m.text}
          </p>
          {m.files && <div className="mt-2 mb-0.5 flex w-full max-w-90 flex-col gap-2">{m.files}</div>}
          {m.status === 'queued' && (
            <p className={cn('m-0 mt-1 flex items-center gap-1.5 text-phone-footnote leading-4.5', secondary)}>
              <Clock aria-hidden="true" className="h-3.5 w-3.5" />
              {t('conversation.queued', "Sends when you're back online")}
            </p>
          )}
          {m.status === 'failed' && (
            <p role="alert" className="m-0 mt-1 flex items-center gap-1.5 text-phone-footnote leading-4.5 text-[rgb(var(--state-danger-fg))]">
              <CircleAlert aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{t('conversation.failed', "Didn't send.")}</span>
              {onRetry && (
                <button type="button" className={cn(stateButton.plain, focusRing, 'ml-1', touch ? 'min-h-9' : 'min-h-8')} onClick={() => onRetry(m)}>
                  <RefreshCw aria-hidden="true" className="!h-4 !w-4" />
                  {t('conversation.tryAgain', 'Try again')}
                </button>
              )}
            </p>
          )}
        </div>
        {onReply && !pending && (
          <button
            type="button"
            aria-label={m.mine ? t('conversation.replyToYours', 'Reply to your message') : t('conversation.replyTo', { name: m.from.name, defaultValue: 'Reply to {{name}}' })}
            onClick={() => onReply(m)}
            className={cn(
              'inline-flex min-h-8 flex-none cursor-pointer items-center gap-1 rounded-full border-0 bg-transparent text-phone-footnote font-medium text-[rgb(var(--tint))]',
              touch ? cn('px-1.5', !replyShown && 'opacity-0 group-focus-within/msg:opacity-100') : 'px-2 opacity-0 group-hover/msg:opacity-100 focus-visible:opacity-100',
              focusRing,
            )}
          >
            <Reply aria-hidden="true" className="h-4 w-4" />
            <span className={cn(marked && 'sr-only')}>{t('conversation.reply', 'Reply')}</span>
          </button>
        )}
      </article>
      {!pending && (m.readByEveryone || (m.readBy && m.readBy.length > 0)) && (
        <ReadFaces faces={m.readBy ?? []} everyone={!!m.readByEveryone} last={last} />
      )}
    </>
  )
}

function ReadFaces({ faces, everyone, last }: { faces: readonly ConversationFace[]; everyone: boolean; last: boolean }) {
  const { t } = useTranslation('common')
  const ref = useRef<HTMLDivElement>(null)
  const reduce = useMediaQuery('(prefers-reduced-motion: reduce)')
  useEffect(() => {
    const el = ref.current
    if (!el || reduce || typeof el.animate !== 'function') return
    const root = getComputedStyle(document.documentElement)
    const ms = parseFloat(root.getPropertyValue('--duration-slow')) || 320
    const easing = root.getPropertyValue('--ease-spring').trim() || 'ease-out'
    try {
      el.animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: ms, easing, fill: 'both' })
    } catch {
      /* an easing this browser can't parse: the faces simply appear */
    }
  }, [reduce, faces.length])
  const names = faces.map((f) => f.name).join(', ')
  const label = everyone
    ? t('conversation.readByEveryone', 'Read by everyone')
    : t('conversation.readUpToBy', { names, defaultValue: 'Read up to here by {{names}}' })
  const word = everyone ? label : last ? t('conversation.readBy', 'Read by') : t('conversation.readUpTo', 'Read up to here')
  return (
    <div ref={ref} role="img" aria-label={label} className="mt-0.5 mb-1.5 flex items-center justify-end gap-0.75">
      <span className="mr-1.25 text-xs leading-4 text-[rgb(var(--text-tertiary))]">{word}</span>
      {faces.map((f) => (
        <Face key={f.id} face={f} className="h-5 w-5 text-4xs shadow-[0_0_0_1.5px_rgb(var(--background-secondary))]" />
      ))}
    </div>
  )
}

/* ---------- the message box ---------- */

export interface ConversationComposerProps {
  /** Who it goes to: the placeholder reads "Message Grade 11 teachers". */
  to: string
  value: string
  onChange: (value: string) => void
  /** The button's word where "Send" is not enough ("Send to the office"). */
  sendLabel?: string
  onSend: () => void
  /** It can't be sent now (no connection): Send is off and what is typed stays. */
  blocked?: boolean
  /** A line to read before typing, above the box. */
  caution?: ReactNode
  /** Under the caution: whose name what you type goes out in. */
  voice?: { face: ConversationFace; text: ReactNode }
  /** The box's words where "Message {to}" is not what happens ("Reply as the school office"). */
  placeholder?: string
  /** "Replying to Daniel · Booked. The office…", with a way to stop. */
  replying?: { name: ReactNode; text: ReactNode; onStop: () => void }
  /** Phone: Back beside the box, which takes the dock's place. */
  back?: ConversationAction
  /** The paperclip: photos and PDFs to send with the message. */
  attach?: { label: string; accept: string; disabled?: boolean; onFiles: (files: File[]) => void }
  /** The files being attached, above the box, and why Send is waiting. */
  tray?: ReactNode
  /** A file isn't ready yet: Send is off. */
  held?: boolean
  className?: string
}

export function ConversationComposer({ sendLabel, voice, placeholder, to, value, onChange, onSend, blocked, caution, replying, back, attach, tray, held, className }: ConversationComposerProps) {
  const { t } = useTranslation('common')
  const asks = placeholder ?? t('conversation.messageTo', { to, defaultValue: 'Message {{to}}' })
  const device = useConversationDevice()
  const phone = device === 'phone'
  const touch = device !== 'desktop'
  const field = useRef<HTMLTextAreaElement>(null)
  const ready = !blocked && !held && value.trim().length > 0
  const picker = useRef<HTMLInputElement>(null)

  useLayoutEffect(() => {
    const el = field.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }, [value])

  // On a phone the box floats over the page, so the thread keeps that much room under its last message.
  const foot = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = foot.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const root = document.documentElement.style
    const measured = new ResizeObserver(() => root.setProperty('--conversation-foot', `${el.offsetHeight}px`))
    measured.observe(el)
    return () => {
      measured.disconnect()
      root.removeProperty('--conversation-foot')
    }
  }, [phone])

  const send = () => {
    if (ready) onSend()
  }
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (touch || e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
    e.preventDefault()
    send()
  }

  const box = (
    <div
      data-composer=""
      className={cn(
        'flex flex-col gap-2',
        phone
          ? 'rounded-[28px] border-x-[.5px] border-b-[.5px] border-[var(--glass-edge)] bg-[rgb(var(--background-secondary))] p-2 shadow-float'
          : 'border-t-[.5px] border-[rgb(var(--separator))] bg-[rgb(var(--background-secondary))] px-3 pt-2.5 pb-3',
      )}
    >
      {caution && (
        <p data-composer-caution="" className={cn('m-0 flex items-start gap-2 text-sm leading-5 text-[rgb(var(--text-primary))]', phone ? 'px-2.5 pt-1' : 'px-1.5')}>
          <CircleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 flex-none text-[rgb(var(--state-warning-fg))]" />
          <span>{caution}</span>
        </p>
      )}
      {voice && (
        <p className={cn('m-0 flex items-center gap-2 text-phone-footnote leading-4.5', secondary, phone ? 'px-2.5 pt-1' : 'px-1.5')}>
          <Face face={voice.face} className="h-4.5 w-4.5 flex-none [&>*]:!h-4.5 [&>*]:!w-4.5" />
          <span>{voice.text}</span>
        </p>
      )}
      {replying && (
        <div className={cn('flex items-center gap-2 text-phone-footnote leading-4.5', secondary, phone ? 'pt-0.5 pr-1 pl-2.5' : 'pr-1 pl-1.5')}>
          <Reply aria-hidden="true" className="h-3.5 w-3.5 flex-none" />
          <span className="min-w-0 flex-1 truncate">
            {t('conversation.replyingTo', 'Replying to')} <b className="font-semibold text-[rgb(var(--text-primary))]">{replying.name}</b> · {replying.text}
          </span>
          <button
            type="button"
            aria-label={t('conversation.stopReplying', 'Stop replying')}
            onClick={replying.onStop}
            className={cn('grid h-8 w-8 flex-none place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]', focusRing)}
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      )}
      {tray}
      <div className="flex items-end gap-2">
        {attach && (
          <>
            <button
              type="button"
              aria-label={attach.label}
              aria-disabled={attach.disabled || undefined}
              onClick={() => !attach.disabled && picker.current?.click()}
              className={cn('grid flex-none cursor-pointer place-items-center rounded-full border-0 bg-transparent text-[rgb(var(--tint))] aria-disabled:cursor-default aria-disabled:text-[rgb(var(--text-tertiary))]', device === 'desktop' ? 'h-10 w-10' : 'h-11 w-11', focusRing)}
            >
              <Paperclip aria-hidden="true" className="h-5 w-5" />
            </button>
            <input
              // allow-native-form-control: a hidden file picker the paperclip opens; no kit control takes files
              ref={picker}
              type="file"
              multiple
              accept={attach.accept}
              tabIndex={-1}
              aria-hidden="true"
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? [])
                e.target.value = ''
                if (files.length) attach.onFiles(files)
              }}
            />
          </>
        )}
        {/* The drawn placeholder: one line with an ellipsis, over the field that still names itself. */}
        <span className="relative flex min-w-0 flex-1">
          <PlainTextarea
            ref={field}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKey}
            aria-label={asks}
            placeholder={asks}
            className={cn(
              'min-w-0 flex-1 rounded-[22px] px-3.5 text-[rgb(var(--text-primary))] placeholder:overflow-hidden placeholder:whitespace-nowrap placeholder:text-transparent [caret-color:rgb(var(--tint))]',
              desktopField(device),
              phone ? 'bg-transparent' : 'bg-[rgb(var(--background-tertiary))]',
              focusRing,
            )}
          />
          {value === '' && (
            <span aria-hidden="true" className={cn('pointer-events-none absolute inset-x-3.5 top-1/2 -translate-y-1/2 truncate text-[rgb(var(--text-secondary))]', device === 'desktop' ? 'text-sm leading-5.5' : 'text-phone-subhead leading-5.5')}>
              {asks}
            </span>
          )}
        </span>
        <button
          type="button"
          aria-disabled={!ready || undefined}
          onClick={send}
          className={cn(stateButton.filled, 'flex-none rounded-full px-4.5', device === 'desktop' ? 'min-h-10' : 'touch min-h-11', focusRing)}
        >
          <Send aria-hidden="true" />
          {sendLabel ?? t('conversation.send', 'Send')}
        </button>
      </div>
    </div>
  )

  if (!phone) return <div className={className}>{box}</div>
  // Outside the page's <main>, where the drawing has it: the box takes the dock's place.
  return createPortal(
    <div ref={foot} className={cn('fixed inset-x-2 bottom-5.5 z-[12] flex items-end gap-2', className)} data-task-foot="conversation">
      {back && (
        <button
          type="button"
          // The drawing's Back is the dock's leading button.
          data-dock=""
          aria-label={back.label}
          onClick={back.onPress}
          className={cn('ef-glass-clear-control ef-press !border-0 inline-flex h-13.5 w-13.5 flex-none items-center justify-center rounded-full', focusRingInset)}
        >
          <ChevronLeft aria-hidden="true" className="h-5.5 w-5.5 text-[rgb(var(--tint))]" />
        </button>
      )}
      <div className="min-w-0 flex-1">{box}</div>
    </div>,
    document.body,
  )
}

function desktopField(device: 'phone' | 'ipad' | 'desktop'): string {
  return device === 'desktop' ? 'min-h-10 py-2.25 text-sm leading-5.5' : 'min-h-11 py-2.75 text-phone-subhead leading-5.5'
}

/* ---------- loading and empty panes ---------- */

export function ConversationListSkeleton({ rows, title }: { rows?: number; title?: string }) {
  const { t } = useTranslation('common')
  const phone = useConversationDevice() === 'phone'
  const n = rows ?? (phone ? 8 : 7)
  return (
    <ConversationListFrame title={title ?? t('conversation.conversations', 'Conversations')} busy>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} aria-hidden="true" className="relative flex min-h-16 items-start gap-3 py-2.5 pr-3.5 pl-4 before:absolute before:top-0 before:right-0 before:left-17 before:h-[.5px] before:bg-[rgb(var(--separator))] first:before:hidden">
          <span data-skeleton="" className="h-10 w-10 flex-none rounded-full bg-[rgb(var(--background-tertiary))]" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span data-skeleton="" className="block h-3.5 rounded-[6px] bg-[rgb(var(--background-tertiary))]" style={{ width: `${40 + ((i * 13) % 30)}%` }} />
            <span data-skeleton="" className="mt-2 block h-3 rounded-[6px] bg-[rgb(var(--background-tertiary))]" style={{ width: `${60 + ((i * 7) % 25)}%` }} />
          </span>
        </div>
      ))}
    </ConversationListFrame>
  )
}

/** The list's empty shape: three dashed rows, the way the conversations will sit. */
export function ConversationListGhost({ title, newAction }: { title?: string; newAction?: ConversationListProps['newAction'] }) {
  const { t } = useTranslation('common')
  return (
    <ConversationListFrame title={title ?? t('conversation.conversations', 'Conversations')} newAction={newAction}>
      {[52, 40, 60].map((w, i) => (
        <div key={w} aria-hidden="true" className="relative flex min-h-16 items-start gap-3 py-2.5 pr-3.5 pl-4 opacity-70 before:absolute before:top-0 before:right-0 before:left-17 before:h-[.5px] before:bg-[rgb(var(--separator))] first:before:hidden">
          <span className="box-border h-10 w-10 flex-none rounded-full border-[1.5px] border-dashed border-[rgb(var(--border-primary))]" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="block h-3 rounded-[6px] bg-[rgb(var(--background-tertiary))]" style={{ width: `${w}%` }} />
            <span className="mt-2 block h-2.5 rounded-[6px] bg-[rgb(var(--background-tertiary))]" style={{ width: `${[78, 64, 70][i]}%` }} />
          </span>
        </div>
      ))}
    </ConversationListFrame>
  )
}

function ConversationListFrame({ title, newAction, busy, children }: { title: string; newAction?: ConversationListProps['newAction']; busy?: boolean; children: ReactNode }) {
  const phone = useConversationDevice() === 'phone'
  return (
    <section
      aria-label={title}
      aria-busy={busy || undefined}
      className={cn(phone ? 'contents' : cn(card, 'min-h-0 overflow-y-auto pt-1.5 pb-2.5'))}
    >
      {!phone && (
        <div className="flex items-center justify-between gap-2 pt-1.5 pr-2.5 pl-4">
          <h2 className={heading}>{title}</h2>
          {newAction && <ListNew action={newAction} />}
        </div>
      )}
      <div className={cn(phone && 'mt-1 overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))]')}>{children}</div>
    </section>
  )
}

export function ConversationThreadSkeleton() {
  const { t } = useTranslation('common')
  return (
    <section aria-busy="true" aria-label={t('conversation.messages', 'Messages')} className={cn(card, 'flex min-h-0 flex-col overflow-hidden')}>
      <div className="border-b-[.5px] border-[rgb(var(--separator))] px-4.5 pt-3.5 pb-3">
        <span aria-hidden="true" className="block h-5 w-[28%] rounded-[6px] bg-[rgb(var(--background-tertiary))]" />
      </div>
      <div className="flex flex-1 flex-col justify-end px-4.5 pt-2 pb-3">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} aria-hidden="true" className="flex items-start gap-3 py-1.5">
            <span className="h-8 w-8 flex-none rounded-full bg-[rgb(var(--background-tertiary))]" />
            <span className="flex-1">
              <span className="block h-3 w-[22%] rounded-[6px] bg-[rgb(var(--background-tertiary))]" />
              <span className="mt-2 block h-3.5 rounded-[6px] bg-[rgb(var(--background-tertiary))]" style={{ width: `${50 + ((i * 17) % 40)}%` }} />
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}

export interface ConversationEmptyProps {
  title: ReactNode
  body: ReactNode
  /** People one tap away, each with a short line under the name ("Science"). */
  near?: readonly { face: ConversationFace; line: ReactNode; label: string; onPress: () => void }[]
  action?: ConversationAction
}

export function ConversationEmpty({ title, body, near, action }: ConversationEmptyProps) {
  const phone = useConversationDevice() === 'phone'
  const inner = (
    <div className={cn('mx-auto flex max-w-130 flex-col items-center gap-2.5 text-center', phone ? 'px-1 py-6' : 'px-6 py-8')}>
      <h2 className="ef-display m-0 text-2xl leading-7.5 font-[650]">{title}</h2>
      <p className={cn('m-0 max-w-[44ch] text-phone-subhead leading-5.5', secondary)}>{body}</p>
      {near && near.length > 0 && (
        <ul className={cn('m-0 mt-2.5 mb-2 grid w-full list-none gap-1 p-0', phone ? 'grid-cols-3' : 'grid-cols-5')}>
          {near.map((n) => (
            <li key={n.face.id}>
              <button
                type="button"
                aria-label={n.label}
                onClick={n.onPress}
                data-clarity-mask="true"
                className={cn('flex w-full cursor-pointer flex-col items-center gap-0.5 rounded-[var(--radius-md)] border-0 bg-transparent px-0.5 py-2 text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]', focusRing)}
              >
                <Face face={n.face} className="h-12 w-12" />
                <span className="mt-1 text-phone-footnote leading-4.5 font-medium">{n.face.name.split(' ')[0]}</span>
                <small className={cn('max-w-full text-xs leading-4 [overflow-wrap:anywhere]', secondary)}>{n.line}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      {action && (
        <button type="button" className={cn(stateButton.filled, focusRing)} onClick={action.onPress}>
          <SquarePen aria-hidden="true" />
          {action.label}
        </button>
      )}
    </div>
  )
  if (phone) return inner
  return <section className={cn(card, 'flex min-h-0 flex-col justify-center overflow-hidden')}>{inner}</section>
}
