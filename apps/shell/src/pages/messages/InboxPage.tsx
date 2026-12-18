/**
 * Messages from the school (/messages; gap 1 "Family messages › Inbox",
 * flag acadSystemMessages).
 *
 * One idea: the school tells you your child's day, one note at a time, in the
 * order it happened. A timeline under the school's day heads; each note sits
 * on its time, and a bus note's dot is the child's face. Unread is quiet: the
 * time and title go semibold, the place carries the count. Opening a note
 * marks it read and unfolds what it points to: a bus note grows the route's
 * stop line with the child's stop marked; a conversation note opens it. On a
 * phone a note opens in place; from 768 px it opens beside the list (N-13).
 * Notes are one-way: there is no reply box.
 *
 * Families (parent, student) reach it as a place; staff see it as "From the
 * school". With the switch off the page says so calmly and links home.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Bell, BellRing, ChevronDown, ChevronRight, MessageSquare } from 'lucide-react'
import { useFeatureSwitches } from '@edforge/api-client/features'
import type { RoleContext } from '@edforge/api-client'
import type { SystemNote } from '@edforge/api-client/school-life'
import { formatSchoolDate, formatSchoolTime, localDigits, useSchoolDate } from '@edforge/date-utils'
import { Avatar, EmptyState, ErrorState, FreshLine, MobilePageFrame, Monogram, OfflineBanner, Skeleton, cn, focusRing, useIsPhone } from '@edforge/ui'
import { useParentChildren, type ChildProfile } from '../../hooks/useParentChildren'
import { useActiveSchool } from '../../lib/shell-context'
import { BusLine } from './BusLine'
import { initials, dayName, groupByDay, isUnread, linkOf, noteKey, opens, studentOf, type NoteDay } from './inbox-model'
import { isSwitchedOff, useInbox, useInboxAudience, type InboxAudience } from './use-inbox'
import { card, filled, plain } from './styles'

type Kids = ReadonlyMap<string, ChildProfile>

export default function InboxPage() {
  const { t } = useTranslation('messages')
  const phone = useIsPhone()
  const { schoolId, audience, role } = useInboxAudience()
  const switches = useFeatureSwitches()
  const on = switches.isOn('acadSystemMessages')
  const { query, notes, markRead } = useInbox(schoolId, role, on)
  const { children } = useParentChildren()
  const kids: Kids = useMemo(() => new Map(children.map((c) => [c.studentId, c])), [children])

  const family = audience !== 'staff'
  const title = family ? t('inbox.title') : t('inbox.titleStaff')
  const off = switches.status !== 'loading' && (!on || (query.isError && isSwitchedOff(query.error)))
  const loading = switches.status === 'loading' || (on && query.isPending)

  const prefsOn = switches.isOn('acadMessagePrefs')
  const bell = prefsOn && !off ? <NotificationsLink /> : null
  const body = off ? (
    <Off />
  ) : loading ? (
    <InboxSkeleton phone={phone} />
  ) : query.isError ? (
    <ErrorState size="page" title={t('inbox.failed')} onRetry={() => void query.refetch()} />
  ) : notes.length === 0 ? (
    <Empty audience={audience} prefs={prefsOn} />
  ) : (
    <Inbox
      notes={notes}
      kids={kids}
      phone={phone}
      schoolId={schoolId!}
      role={role}
      audience={audience}
      asOf={query.dataUpdatedAt}
      markRead={markRead}
      more={query.hasNextPage ? { load: () => void query.fetchNextPage(), busy: query.isFetchingNextPage } : null}
    />
  )

  if (phone) {
    return (
      <MobilePageFrame
        chrome={family ? 'root' : 'pushed'}
        title={title}
        titleDisplay={family ? 'large' : 'hidden'}
        back={family ? undefined : { label: t('inbox.backToday'), href: '/home' }}
      >
        <OfflineBanner className="-mx-4 mb-3" />
        {bell && <div className="mb-3">{bell}</div>}
        {body}
      </MobilePageFrame>
    )
  }
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-6 pt-6 pb-16 lg:px-8">
      <div className="flex items-center justify-between gap-4">
        <h1 className="ef-display m-0 text-3xl leading-9 font-semibold text-[rgb(var(--text-primary))]">{title}</h1>
        {bell}
      </div>
      <OfflineBanner className="rounded-[12px]" />
      {body}
    </div>
  )
}

interface InboxProps {
  notes: SystemNote[]
  kids: Kids
  phone: boolean
  schoolId: string
  role: RoleContext
  audience: InboxAudience
  asOf: number
  markRead: (notes: SystemNote[]) => void
  more: { load: () => void; busy: boolean } | null
}

function Inbox({ notes, kids, phone, schoolId, role, audience, asOf, markRead, more }: InboxProps) {
  const { t, i18n } = useTranslation('messages')
  const { today } = useSchoolDate()
  const days = useMemo(() => groupByDay(notes), [notes])
  const unread = notes.filter(isUnread)
  const [current, setCurrent] = useState<string | null>(null)
  const [justRead, setJustRead] = useState<ReadonlySet<string>>(() => new Set())
  const shown = phone ? current : current ?? noteKey(notes[0])
  const open = notes.find((n) => noteKey(n) === shown) ?? null

  useEffect(() => {
    if (!open || !isUnread(open)) return
    setJustRead((prev) => new Set(prev).add(noteKey(open)))
    markRead([open])
  }, [open, markRead])

  const pick = (note: SystemNote) => setCurrent((prev) => (phone && prev === noteKey(note) ? null : noteKey(note)))
  const oldest = days[days.length - 1]?.day

  const list = (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-sm">
        {unread.length > 0 && (
          <>
            <span className="font-semibold text-[rgb(var(--text-primary))]">{t('inbox.newCount', { n: localDigits(unread.length, i18n.language) })}</span>
            <button type="button" onClick={() => markRead(unread)} className={cn('rounded-md font-medium text-[rgb(var(--tint-ink))] hover:underline', focusRing)}>
              {t('inbox.markRead')}
            </button>
            <span aria-hidden="true" className="text-[rgb(var(--text-tertiary))]">·</span>
          </>
        )}
        <FreshLine asOf={asOf} />
      </div>
      {days.map((day) => (
        <DayBlock key={day.day} day={day} today={today} kids={kids} shown={shown} phone={phone} onPick={pick} audience={audience} renderOpen={(note) => (
          <NoteThing note={note} kids={kids} schoolId={schoolId} role={role} today={today} />
        )} />
      ))}
      {more && oldest && (
        <div className="flex flex-col items-center gap-1 pt-1">
          <button type="button" onClick={more.load} disabled={more.busy} className={plain}>
            <ChevronDown aria-hidden="true" className="size-4" />
            {t('inbox.showBefore', { date: formatSchoolDate(oldest, 'monthDay', { language: i18n.language }) })}
          </button>
        </div>
      )}
    </div>
  )

  if (phone) return list
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] items-start gap-6">
      {list}
      <div className="sticky top-4">{open && <NotePane note={open} kids={kids} schoolId={schoolId} role={role} today={today} justRead={justRead.has(noteKey(open))} />}</div>
    </div>
  )
}

interface DayBlockProps {
  day: NoteDay
  today: string
  kids: Kids
  shown: string | null
  phone: boolean
  audience: InboxAudience
  onPick: (note: SystemNote) => void
  renderOpen: (note: SystemNote) => React.ReactNode
}

function DayBlock({ day, today, kids, shown, phone, onPick, renderOpen }: DayBlockProps) {
  const { t, i18n } = useTranslation('messages')
  const name = dayName(day.day, today)
  const id = `inbox-day-${day.day}`
  const head = name === 'other' ? formatSchoolDate(day.day, 'weekday', { language: i18n.language }) : t(`inbox.${name}`)
  const sub = name === 'other' ? formatSchoolDate(day.day, 'monthDay', { calendar: 'gregorian', language: i18n.language }) : formatSchoolDate(day.day, 'weekday', { language: i18n.language, secondary: true })
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-x-2 px-1">
        <h2 id={id} className="ef-display m-0 text-lg leading-6.5 font-semibold text-[rgb(var(--text-primary))]">{head}</h2>
        <span className="text-sm text-[rgb(var(--text-secondary))]">{sub}</span>
      </div>
      <ol className={cn(card, 'm-0 list-none overflow-hidden p-0')}>
        {day.notes.map((note, i) => {
          const key = noteKey(note)
          const isOpen = shown === key
          return (
            <li key={key} className={cn(phone && isOpen && 'bg-[rgb(var(--background-tertiary)/0.6)]')}>
              <NoteRow note={note} kids={kids} current={isOpen} phone={phone} last={i === day.notes.length - 1} onPick={() => onPick(note)} />
              {phone && isOpen && <div className="flex flex-col gap-3 px-3 pb-3">{renderOpen(note)}</div>}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function NoteDot({ note, kids }: { note: SystemNote; kids: Kids }) {
  const studentId = studentOf(note)
  const kid = studentId ? kids.get(studentId) : undefined
  if (studentId) {
    return <Avatar decorative personKind="student" personId={studentId} name={kid ? `${kid.firstName} ${kid.lastName}` : undefined} size="xs" className="size-6 flex-none" />
  }
  return (
    <span aria-hidden="true" className="grid size-6 flex-none place-items-center">
      <span className="size-2.5 rounded-full border-2 border-[rgb(var(--text-secondary))] bg-[rgb(var(--background-secondary))]" />
    </span>
  )
}

function NoteRow({ note, kids, current, phone, last, onPick }: { note: SystemNote; kids: Kids; current: boolean; phone: boolean; last: boolean; onPick: () => void }) {
  const { i18n } = useTranslation('messages')
  const unread = isUnread(note)
  const Chevron = phone && current ? ChevronDown : ChevronRight
  return (
    <button
      type="button"
      onClick={onPick}
      aria-expanded={phone ? current : undefined}
      aria-current={!phone && current ? 'true' : undefined}
      data-clarity-mask="true"
      className={cn(
        'relative grid w-full grid-cols-[4.75rem_1.5rem_minmax(0,1fr)_1rem] items-start gap-x-2.5 px-3 py-3 text-left',
        !phone && current ? 'bg-[rgb(var(--background-tertiary))]' : 'hover:bg-[rgb(var(--background-tertiary)/0.5)]',
        focusRing,
      )}
    >
      <span className={cn('pt-0.5 text-sm tabular-nums', unread ? 'font-semibold text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-secondary))]')}>
        {formatSchoolTime(note.deliveredAt, { language: i18n.language })}
      </span>
      <span className="relative flex justify-center self-stretch">
        {!last && <span aria-hidden="true" className="absolute top-7 -bottom-4 w-0.5 bg-[rgb(var(--separator))]" />}
        <NoteDot note={note} kids={kids} />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className={cn('text-base leading-5.5 text-[rgb(var(--text-primary))]', unread ? 'font-semibold' : 'font-medium')}>{note.title}</span>
        <span className={cn('text-sm leading-5 text-[rgb(var(--text-secondary))]', !(phone && current) && 'line-clamp-2')}>{note.body}</span>
      </span>
      <span aria-hidden="true" className="pt-1 text-[rgb(var(--text-tertiary))]">
        {(opens(note) || phone) && <Chevron className="size-4" />}
      </span>
    </button>
  )
}

interface ThingProps {
  note: SystemNote
  kids: Kids
  schoolId: string
  role: RoleContext
  today: string
}

/** What a note points to, drawn in the note, and the one filled button that goes there. */
function NoteThing({ note, kids, schoolId, role, today }: ThingProps) {
  const { t } = useTranslation('messages')
  const link = linkOf(note)
  if (link.kind === 'bus') {
    const delivered = formatSchoolDate(note.deliveredAt, 'numeric', { calendar: 'gregorian' })
    const isToday = delivered === formatSchoolDate(today, 'numeric', { calendar: 'gregorian' })
    if (!isToday) return null
    return (
      <div className={cn(card, 'p-4')}>
        <BusLine schoolId={schoolId} studentId={link.studentId} name={kids.get(link.studentId)?.firstName} role={role} at={note.deliveredAt} />
      </div>
    )
  }
  if (link.kind === 'conversation') {
    return (
      <Link to={link.to} className={cn(filled, 'w-full sm:w-auto')}>
        <ArrowRight aria-hidden="true" className="size-4" />
        {t('inbox.openConversation')}
      </Link>
    )
  }
  return null
}

function NotePane({ note, kids, schoolId, role, today, justRead }: ThingProps & { justRead: boolean }) {
  const { t, i18n } = useTranslation('messages')
  const { activeSchool } = useActiveSchool()
  const studentId = studentOf(note)
  const kid = studentId ? kids.get(studentId) : undefined
  const schoolName = activeSchool?.name ?? ''
  const when = `${formatSchoolTime(note.deliveredAt, { language: i18n.language })} · ${formatSchoolDate(note.deliveredAt, 'weekday', { language: i18n.language, secondary: true })}`
  return (
    <article aria-labelledby="inbox-note-title" className={cn(card, 'flex flex-col gap-4 p-6')} data-clarity-mask="true">
      <div className="flex items-center gap-3">
        {kid && studentId ? (
          <Avatar decorative personKind="student" personId={studentId} name={`${kid.firstName} ${kid.lastName}`} size="md" className="size-10" />
        ) : (
          <span aria-hidden="true" className="grid size-10 flex-none place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-sm font-semibold text-[rgb(var(--text-secondary))]">
            <Monogram text={initials(schoolName)} />
          </span>
        )}
        <span className="flex min-w-0 flex-col">
          <b className="truncate text-base font-semibold text-[rgb(var(--text-primary))]">{kid ? `${kid.firstName} ${kid.lastName}` : schoolName || t('inbox.titleStaff')}</b>
          <small className="text-sm text-[rgb(var(--text-secondary))]">{t(`category.${note.category}`)}</small>
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <h2 id="inbox-note-title" className="ef-display m-0 text-2xl leading-7 font-semibold text-[rgb(var(--text-primary))]">{note.title}</h2>
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{when}</p>
      </div>
      <p className="m-0 text-base leading-6 whitespace-pre-line text-[rgb(var(--text-primary))]">{note.body}</p>
      <NoteThing note={note} kids={kids} schoolId={schoolId} role={role} today={today} />
      <p className="m-0 text-xs text-[rgb(var(--text-tertiary))]">{justRead ? t('inbox.justRead') : t('inbox.read')}</p>
    </article>
  )
}


function NotificationsLink() {
  const { t } = useTranslation('messages')
  return (
    <Link to="/messages/notifications" className={plain}>
      <BellRing aria-hidden="true" className="size-4" />
      {t('notify.entry')}
    </Link>
  )
}

function Empty({ audience, prefs }: { audience: InboxAudience; prefs: boolean }) {
  const { t } = useTranslation('messages')
  return (
    <EmptyState
      size="page"
      icon={<Bell />}
      title={t('inbox.empty.title')}
      description={t(`inbox.empty.${audience}`)}
      action={
        prefs ? (
          <Link to="/messages/notifications" className={filled}>
            {t('notify.choose')}
          </Link>
        ) : undefined
      }
    />
  )
}

function Off() {
  const { t } = useTranslation('messages')
  return (
    <EmptyState
      size="page"
      icon={<MessageSquare />}
      title={t('inbox.off.title')}
      description={t('inbox.off.body')}
      action={
        <Link to="/home" className={plain}>
          {t('inbox.backToday')}
        </Link>
      }
    />
  )
}

function InboxSkeleton({ phone }: { phone: boolean }) {
  const rows = (
    <div aria-hidden="true" className="flex flex-col gap-3">
      <Skeleton className="h-6 w-28" />
      <div className={cn(card, 'flex flex-col gap-4 p-4')}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-start gap-3">
            <Skeleton className="h-4 w-14" />
            <Skeleton className="size-6 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3.5 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
  if (phone) return rows
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] items-start gap-6">
      {rows}
      <div aria-hidden="true" className={cn(card, 'flex flex-col gap-3 p-6')}>
        <Skeleton className="size-10 rounded-full" />
        <Skeleton className="h-7 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-28 w-full" />
      </div>
    </div>
  )
}
