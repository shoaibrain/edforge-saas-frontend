import { useId, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { CalendarOff, ChartColumn, ChevronRight, Clock, ListChecks, type LucideIcon, Megaphone, Pencil, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn, focusRing } from '../../utils'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { Avatar } from '../Avatar'
import { buttons, card, faint, muted, sectionTitle } from './styles'
import { useLocalNumber } from './number'
import type { StreamPerson } from './types'

/** Composer and Coming up sit on the cards' edge, past the time column, on iPad and desktop. */
const pastTimes = 'md:ms-20'

export interface StreamFrameProps {
  /** The page's composer (staff who can post). */
  composer?: ReactNode
  /** Coming up, from the calendar. */
  comingUp?: ReactNode
  /** Day groups, newest first, the now line in Today. */
  children: ReactNode
  /** "Earlier in Mangsir", or a first-time note. */
  end?: ReactNode
  className?: string
}

/** The stream column: composer, Coming up, then the days. Fills its grid cell (L-6: use the width). */
export function StreamFrame({ composer, comingUp, children, end, className }: StreamFrameProps) {
  return (
    <div className={cn('min-w-0', className)}>
      {composer && <div className={cn('mb-6', pastTimes)}>{composer}</div>}
      {comingUp && <div className={cn('mb-2', pastTimes)}>{comingUp}</div>}
      {children}
      {end}
    </div>
  )
}

export interface ComingUpItem {
  id: string
  /** Day of the month in the school's calendar. */
  day: number
  weekday: string
  title: string
  detail: string
  /** What the date is for: its mark before the title and the tint of its tile. */
  kind?: keyof typeof COMING
  /** Warning when the reader still has to act ("You haven't booked a time yet"). */
  tone?: 'neutral' | 'warning'
  onSelect?: () => void
  href?: string
}

const COMING = {
  exam: { Icon: ListChecks, tile: 'bg-[color-mix(in_srgb,rgb(var(--area-academics))_30%,rgb(var(--background-secondary)))] text-[rgb(var(--area-academics-ink))]', mark: 'text-[rgb(var(--area-academics))]' },
  meeting: { Icon: Users, tile: 'bg-[color-mix(in_srgb,rgb(var(--area-people))_9%,rgb(var(--background-secondary)))] dark:bg-[color-mix(in_srgb,rgb(var(--area-people))_22%,rgb(var(--background-secondary)))] text-[rgb(var(--area-people-ink))]', mark: 'text-[rgb(var(--area-people))]' },
  homework: { Icon: Pencil, tile: 'bg-[rgb(var(--background-tertiary))]', mark: 'text-[rgb(var(--text-secondary))]' },
  // A closure is hatched, as on the calendar (CL-8).
  noSchool: { Icon: CalendarOff, tile: 'bg-[rgb(var(--background-secondary))] bg-[image:repeating-linear-gradient(135deg,rgb(var(--text-secondary)/0.24)_0_1.5px,transparent_1.5px_6px)]', mark: 'text-[rgb(var(--text-secondary))]' },
}

export interface ComingUpProps {
  title: string
  items: ComingUpItem[]
  /** One line for anything past the first three ("Also: no school on …"). */
  footnote?: ReactNode
}

/** Up to three dated rows from the calendar and the class, and one line for the rest. */
export function ComingUp({ title, items, footnote }: ComingUpProps) {
  const n = useLocalNumber()
  return (
    <section aria-label={title}>
      <h2 className={cn(sectionTitle, 'mx-1 mb-2 tracking-normal')}>{title}</h2>
      <div className="overflow-hidden rounded-[12px] bg-[rgb(var(--background-secondary))]">
        {items.slice(0, 3).map((it, i) => {
          const look = it.kind ? COMING[it.kind] : undefined
          const inner = (
            <>
              <span className={cn('flex min-h-11 w-16 shrink-0 flex-col items-center justify-center rounded-[12px]', look?.tile ?? 'bg-[rgb(var(--background-tertiary))]')}>
                <b className="ef-display text-xl leading-5.5 tracking-normal tabular-nums">{n(it.day)}</b>
                <small className={cn('text-2xs leading-3.5 whitespace-nowrap', muted)}>{it.weekday}</small>
              </span>
              <span className="min-w-0 flex-1 text-start">
                <span className="block text-phone-subhead leading-5 font-semibold">
                  {look && <look.Icon className={cn('me-1.5 inline size-[15px] align-[-2px]', look.mark)} aria-hidden="true" />}
                  {it.title}
                </span>
                <span
                  className={cn(
                    'block text-phone-footnote leading-4.5',
                    it.tone === 'warning' ? 'font-medium text-[rgb(var(--state-warning-fg))]' : muted,
                  )}
                >
                  {it.detail}
                </span>
              </span>
              {(it.onSelect || it.href) && <ChevronRight className={cn('size-4.5 shrink-0', faint)} aria-hidden="true" />}
            </>
          )
          const row = cn('flex min-h-14 w-full items-center gap-3 px-4 py-2', i > 0 && 'border-t-[0.5px] border-[rgb(var(--separator))]', focusRing)
          if (!it.href && !it.onSelect) return <div key={it.id} className={row}>{inner}</div>
          return (
            <a
              key={it.id}
              href={it.href ?? '#'}
              onClick={
                it.onSelect &&
                ((e) => {
                  e.preventDefault()
                  it.onSelect!()
                })
              }
              className={cn(row, 'text-inherit no-underline')}
            >
              {inner}
            </a>
          )
        })}
      </div>
      {footnote && <p className={cn('mx-1 mt-2 mb-0 text-xs leading-4', faint)}>{footnote}</p>}
    </section>
  )
}

export interface StreamDayProps {
  /** "Today", "Tuesday". */
  title: string
  /** "Wednesday 1 Poush", "30 Mangsir". */
  date: string
  children: ReactNode
}

/** One school day of events. A day with nothing (Saturday) has no group. */
export function StreamDay({ title, date, children }: StreamDayProps) {
  return (
    <section className="mt-7" aria-label={`${title}, ${date}`}>
      <h2 className={cn('m-0 mb-1.5 ms-1 flex items-baseline gap-2.5 text-[1.3125rem] font-semibold', pastTimes)}>
        <span className="ef-display text-lg leading-6.5 font-semibold tracking-normal">{title}</span>
        <span className={cn('text-phone-subhead leading-5.5 font-normal', muted)}>{date}</span>
      </h2>
      {children}
    </section>
  )
}

/** The red now line inside Today, at the same minute as the bell bar's now mark. */
export function StreamNowLine({ timeLabel, label }: { timeLabel: string; label: string }) {
  return (
    <div
      role="separator"
      aria-label={label}
      className="mt-0.5 mb-1.5 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 md:grid-cols-[64px_minmax(0,1fr)] md:gap-x-4"
    >
      <span className="text-end text-phone-footnote font-semibold tabular-nums text-[rgb(var(--state-danger-fg))]">{timeLabel}</span>
      <span className="relative h-0.5 rounded-[1px] bg-[rgb(var(--state-danger-fg))]">
        <i aria-hidden="true" className="absolute -start-1 -top-0.75 size-2 rounded-full bg-[rgb(var(--state-danger-fg))]" />
      </span>
    </div>
  )
}

export interface StreamEventProps {
  /** Tenant-formatted time. Shown in the time column on iPad and desktop; cards repeat it inline on phone. */
  timeLabel?: string
  /** System lines sit lower in the time column. */
  quiet?: boolean
  /** A new event arriving at the top (posted or saved just now). */
  arriving?: boolean
  children: ReactNode
}

/** One event in a day: the time column and the event in its real shape. */
export function StreamEvent({ timeLabel, quiet, arriving, children }: StreamEventProps) {
  const reduced = useReducedMotion()
  const isPhone = useBreakpoint() === 'phone'
  return (
    <motion.article
      initial={arriving ? (reduced ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }) : false}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={reduced ? { duration: 0.15 } : { type: 'spring', stiffness: 380, damping: 32 }}
      className={cn('py-1.5', !isPhone && 'grid grid-cols-[64px_minmax(0,1fr)] gap-x-4')}
    >
      {!isPhone && (
        <span className={cn('text-end text-phone-footnote leading-4.5 whitespace-nowrap tabular-nums', faint, quiet ? 'pt-3' : 'pt-4.5')}>
          {timeLabel}
        </span>
      )}
      <div className="min-w-0">{children}</div>
    </motion.article>
  )
}

const TAGS = {
  homework: { Icon: Pencil, mark: 'text-[rgb(var(--area-academics))]' },
  scores: { Icon: ChartColumn, mark: 'text-[rgb(var(--area-academics))]' },
  notice: { Icon: Megaphone, mark: 'text-[rgb(var(--text-secondary))]' },
}

export interface StreamCardProps {
  /** The poster (`Staff`) and what the post is ("Science · homework"). */
  /** Left out for a card the page itself writes, such as the class's week. */
  author?: StreamPerson & { role: string }
  /** Repeated under the name on phone, where there is no time column. */
  timeLabel?: string
  title?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  /** What the post is, told apart before a word is read: the calendar's glyph and colour, with its word. */
  tag?: { kind: keyof typeof TAGS; label: string }
  /** Saved on this device, not sent yet (offline). Shows dashed and says so. */
  waiting?: boolean
  className?: string
}

/** A human post: who posted it, then its own shape. */
export function StreamCard({ author, timeLabel, title, children, footer, tag, waiting, className }: StreamCardProps) {
  const look = tag && TAGS[tag.kind]
  const { t } = useTranslation('common')
  const isPhone = useBreakpoint() === 'phone'
  return (
    <div
      className={cn(
        'rounded-[16px] px-4 py-3.5 md:px-4.5 md:py-4',
        waiting ? 'border border-dashed border-[rgb(var(--separator))] bg-[rgb(var(--background-secondary))]' : card,
        className,
      )}
    >
      {author && (
        <header className="flex items-center gap-2.5">
          <Avatar name={author.name} src={author.avatarSrc} decorative className="size-9" />
          <span className="flex min-w-0 flex-col">
            <span className="text-phone-subhead leading-5 font-semibold">{author.name}</span>
            <span className={cn('text-xs leading-4', muted)}>
              {author.role}
              {isPhone && timeLabel ? (author.role ? ` · ${timeLabel}` : timeLabel) : ''}
            </span>
          </span>
          {tag && look && (
            <span className="ms-auto inline-flex h-6 items-center gap-1.25 self-start rounded-full ps-1.75 pe-2.25 text-xs font-semibold whitespace-nowrap ring-1 ring-inset ring-[rgb(var(--separator))]">
              <look.Icon className={cn('size-3.25', look.mark)} strokeWidth={2.25} aria-hidden="true" />
              {tag.label}
            </span>
          )}
        </header>
      )}
      {title && <h3 className={cn('ef-display mb-0 text-lg leading-6 tracking-normal', author ? 'mt-3' : 'mt-0')}>{title}</h3>}
      {children}
      {waiting ? (
        <StreamFooter>
          <Clock className="size-4" aria-hidden="true" />
          {t('streamKit.stream.waiting')}
        </StreamFooter>
      ) : (
        footer
      )}
    </div>
  )
}

/** Body text of a post. Bold with <b>. */
export function StreamBody({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('mt-2.5 mb-0 text-phone-subhead leading-5.5 text-[rgb(var(--text-primary))] [&_b]:font-semibold', className)}>{children}</p>
}

/** The line under a post: receipts, a privacy note, one action. */
export function StreamFooter({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'mt-3.5 flex flex-wrap items-center gap-x-3.5 gap-y-2 border-t-[0.5px] border-[rgb(var(--separator))] pt-3 text-phone-footnote leading-4.5',
        muted,
        className,
      )}
    >
      {children}
    </div>
  )
}

export interface SeenMeterProps {
  value: number
  max: number
  /** "Seen by 22 of 36 families". Written out and used as the meter's name. */
  label: string
}

/** Seen or acknowledged receipts as a short meter and the sentence. */
export function SeenMeter({ value, max, label }: SeenMeterProps) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-label={label}
        className="relative h-1.5 w-18 overflow-hidden rounded-full bg-[rgb(var(--track))]"
      >
        <i
          aria-hidden="true"
          // allow-presentation-style: the share seen
          style={{ width: `${pct}%` }}
          className="absolute inset-y-0 start-0 rounded-full bg-[rgb(var(--text-secondary))]"
        />
      </span>
      {label}
    </span>
  )
}

export interface StreamSystemEventProps {
  icon: LucideIcon
  /** "Attendance · <b>34 of 36</b> here". */
  head: ReactNode
  detail?: ReactNode
  /** Phone only: the time after the head. */
  timeLabel?: string
  /**
   * line: a system event with its shape below (today's register).
   * strip: an earlier day, quiet, on a soft strip with a compact shape beside it.
   */
  variant?: 'line' | 'strip'
  /** The strip's compact shape (iPad and desktop), e.g. `<AttendanceRegister size="compact" />`. */
  aside?: ReactNode
  children?: ReactNode
}

/** A system event (attendance taken): a line, lighter than a person's post on purpose. */
export function StreamSystemEvent({ icon: Icon, head, detail, timeLabel, variant = 'line', aside, children }: StreamSystemEventProps) {
  const isPhone = useBreakpoint() === 'phone'
  const strip = variant === 'strip'
  const body = (
    <div className={cn('flex items-start gap-3', strip ? 'min-w-48 flex-1 px-1 py-1.5' : 'px-1 py-3')}>
      <span
        className={cn(
          'grid shrink-0 place-items-center rounded-full',
          muted,
          strip ? 'ms-1 size-6' : 'size-8 bg-[rgb(var(--background-tertiary))]',
        )}
      >
        <Icon className="size-4.5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <div className={cn('[&_b]:font-semibold', strip ? cn('pt-0.5 text-sm leading-5', muted, '[&_b]:text-[rgb(var(--text-primary))]') : 'pt-1.25 text-phone-subhead leading-5.5')}>
          {head}
          {isPhone && timeLabel && <span className={cn('text-xs', faint)}> · {timeLabel}</span>}
        </div>
        {detail && <div className={cn(strip ? 'text-sm leading-4.5' : 'text-phone-footnote leading-4.5', muted)}>{detail}</div>}
        {children}
      </div>
    </div>
  )
  if (!strip) return body
  return (
    <div className="flex flex-wrap items-center gap-x-4 rounded-[12px] bg-[rgb(var(--background-secondary)/0.55)] py-0.5 ps-1 pe-4">
      {body}
      {!isPhone && aside && <div className="shrink-0 py-1">{aside}</div>}
    </div>
  )
}

export interface StreamAttachmentProps {
  title: string
  /** "PDF · 1 page · 84 KB". */
  detail: string
  href?: string
  onOpen?: () => void
}

/** A file on a post, drawn as a page. */
export function StreamAttachment({ title, detail, href, onOpen }: StreamAttachmentProps) {
  const inner = (
    <>
      <span
        aria-hidden="true"
        className="flex h-11.5 w-9 shrink-0 flex-col gap-1 rounded-[3px] bg-[var(--paper-sheet)] px-1.5 py-1.75 shadow-[0_0_0_0.5px_rgb(var(--text-primary)/0.2)]"
      >
        <i className="h-0.5 rounded-[1px] bg-[rgb(var(--text-primary)/0.35)]" />
        <i className="h-0.5 w-[70%] rounded-[1px] bg-[rgb(var(--text-primary)/0.35)]" />
        <i className="h-0.5 rounded-[1px] bg-[rgb(var(--text-primary)/0.35)]" />
        <b className="mx-auto mt-0.5 size-3.5 rounded-full ring-[1.5px] ring-[rgb(var(--text-primary)/0.45)] ring-inset" />
      </span>
      <span className="flex min-w-0 flex-col text-start">
        <span className="text-phone-footnote leading-4.5 font-semibold">{title}</span>
        <span className={cn('text-xs leading-4', muted)}>{detail}</span>
      </span>
    </>
  )
  const cls = cn('mt-3 flex max-w-85 items-center gap-3 rounded-[12px] bg-[rgb(var(--background-tertiary))] px-3 py-2.5 text-inherit no-underline', focusRing)
  if (href) return <a href={href} className={cls}>{inner}</a>
  return (
    <button type="button" onClick={onOpen} className={cn(cls, 'w-full border-0')}>
      {inner}
    </button>
  )
}

/**
 * One comment under a post. With `answer` the line is a button that opens the
 * answering field; at rest it looks the same.
 */
export function StreamComment({ author, timeLabel, answer, children }: { author: StreamPerson; timeLabel?: string; answer?: { description: string; open: boolean; onPress: (line: HTMLButtonElement) => void }; children: ReactNode }) {
  const hint = useId()
  const name = useId()
  const line = 'flex items-start gap-2.5 text-sm leading-5 text-[rgb(var(--text-primary))]'
  const inner = (
    <>
      <Avatar name={author.name} src={author.avatarSrc} decorative className="size-7 shrink-0 text-xs" />
      <span>
        <b className="font-semibold">{author.name}</b> {children}
        {timeLabel && <span className={cn('text-xs', faint)}> · {timeLabel}</span>}
      </span>
    </>
  )
  if (!answer) return <div className={line}>{inner}</div>
  // The button lies over the line and takes its name from it, so the words stay set as a comment.
  return (
    <div className="relative">
      <div id={name} className={line}>{inner}</div>
      <button
        type="button"
        aria-labelledby={name}
        aria-describedby={hint}
        aria-expanded={answer.open}
        onClick={(e) => answer.onPress(e.currentTarget)}
        className={cn('absolute inset-0 w-full cursor-pointer rounded-[8px] border-0 bg-transparent p-0', focusRing)}
      />
      <span id={hint} hidden>{answer.description}</span>
    </div>
  )
}

/** "Earlier in Mangsir": loads the month before. */
export function StreamMore({ label, onSelect, busy }: { label: string; onSelect: () => void; busy?: boolean }) {
  return (
    <div className="mt-6 mb-2 flex justify-center">
      <button type="button" onClick={onSelect} disabled={busy} aria-busy={busy || undefined} className={buttons.gray}>
        {label}
      </button>
    </div>
  )
}

/** The first-time line under an empty stream: what will appear here. */
export function StreamFirstNote({ children }: { children: ReactNode }) {
  return <p className={cn('mt-4.5 mb-0 ms-1 max-w-130 text-xs leading-4', faint, pastTimes)}>{children}</p>
}

export interface StreamComposerProps {
  author: StreamPerson
  /** "Tell 7 B and their families something…". */
  prompt: string
  onCompose: (kind?: string) => void
  /** The usual posts as job pills (iPad and desktop). */
  jobs?: { kind: string; label: string; icon: LucideIcon }[]
  /** The open editor, owned by the page. */
  children?: ReactNode
  /** Nothing can be posted now, as offline. */
  disabled?: boolean
}

/** The composer's closed shape: a field that opens the page's editor, and the usual posts. */
export function StreamComposer({ author, prompt, onCompose, jobs, disabled, children }: StreamComposerProps) {
  const isPhone = useBreakpoint() === 'phone'
  const { t } = useTranslation('common')
  return (
    <section aria-label={prompt} className={cn(card, 'px-4 py-3.5')}>
      <div className="flex items-center gap-3">
        <Avatar size="sm" name={author.name} src={author.avatarSrc} decorative />
        <button
          type="button"
          disabled={disabled}
          onClick={() => onCompose()}
          className={cn(
            'min-h-11 flex-1 cursor-text rounded-full border-0 bg-[rgb(var(--background-tertiary))] px-4 text-start text-phone-subhead leading-5 disabled:cursor-default disabled:opacity-45',
            muted,
            focusRing,
          )}
        >
          {prompt}
        </button>
      </div>
      {children}
      {!isPhone && jobs && jobs.length > 0 && (
        <nav className="ms-12 mt-3 flex flex-wrap gap-2" aria-label={t('streamKit.stream.usualPosts')}>
          {jobs.map(({ kind, label, icon: Icon }) => (
            <button key={kind} type="button" disabled={disabled} onClick={() => onCompose(kind)} className={cn(buttons.job, 'disabled:opacity-45')}>
              <Icon className="size-5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>
      )}
    </section>
  )
}
