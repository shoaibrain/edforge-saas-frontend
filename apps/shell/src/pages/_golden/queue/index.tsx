/**
 * Queue golden page (S1-layouts): the Queue kit as the locked
 * `people/leave/decide-leave` frame draws it, Margaret Whitfield deciding
 * Angelina Turner's leave at Alder Ridge School on Wed Feb 10, 2027. The design
 * gate calibrates the Queue layout on this page. `?state=` picks the frame:
 * default, board, no-cover, readonly, save-error, offline, approved, empty,
 * loading, error.
 */
import { useEffect, useRef, useState } from 'react'
import { useRouterState } from '@tanstack/react-router'
import { CalendarCheck, ChevronDown, Check, Hourglass, Plus, Presentation } from 'lucide-react'
import {
  DecideFine,
  DecideFoot,
  DecideGroup,
  DecideHeading,
  DecideItem,
  DecideNotice,
  DecidePanel,
  DecideTile,
  DecideWho,
  EmptyState,
  ErrorState,
  QueueListSkeleton,
  QueueMonth,
  QueueMonthNav,
  QueueMonthSkeleton,
  QueueRow,
  QueueSection,
  QueueSplit,
  StatusWord,
  showHigToast,
  useQueueDevice,
} from '@edforge/ui'
import { LEAVE, PEOPLE, QUEUE_STATES, WEEKS, board, schoolDays, span, type QueueState } from './leave'

function readState(search: Record<string, unknown>): QueueState {
  const s = search.state
  return QUEUE_STATES.includes(s as QueueState) ? (s as QueueState) : 'default'
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const nothing = () => undefined
// touch: is emitted after phone:, so the phone values are chosen in code.
const padFor = (phone: boolean) => (phone ? 'px-4 pt-2' : 'px-8 pt-2 touch:px-6')

export default function QueueGolden() {
  const state = useRouterState({ select: (s) => readState(s.location.search as Record<string, unknown>) })
  const device = useQueueDevice()
  const phone = device === 'phone'
  const pad = padFor(phone)
  const readonly = state === 'readonly'
  const noCover = state === 'no-cover'
  const [open, setOpen] = useState<string | null>(state === 'board' || state === 'approved' ? null : 's05')
  const toasted = useRef(false)
  // Approved: the request just closed, so its row and its days stay lit (frame approved state).
  const lit = state === 'approved' ? 's05' : open

  useEffect(() => {
    if (state !== 'approved' || toasted.current) return
    toasted.current = true
    showHigToast({ message: 'Approved. Angelina and 2 cover teachers are told.', onUndo: nothing })
  }, [state])

  const actions = !readonly && (
    <div className="flex gap-2">
      <button type="button" className="ef-btn plain">Leave types</button>
      <button type="button" className={open === null && state !== 'approved' ? 'ef-btn filled' : 'ef-btn plain'}>
        <Plus aria-hidden="true" />
        Record leave
      </button>
    </div>
  )
  const quiet = state === 'empty' || state === 'loading' || state === 'error'
  const head = (
    <header className="mb-5 flex items-start gap-4">
      <div className="min-w-0 flex-1">
        <h1 className={phone ? 'm-0' : 'm-0 touch:text-2xl'}>Leave</h1>
        {!quiet && <p className={phone ? 'm-0 mt-3.5 text-phone-subhead leading-5.5' : 'm-0 mt-1 text-sm leading-5'}>3 waiting · 3 away today · 9 this month</p>}
      </div>
      {!phone && <div className="mt-3">{actions}</div>}
    </header>
  )

  if (state === 'loading') {
    return (
      <div aria-busy="true" className={pad}>
        {head}
        <QueueSplit list={<QueueListSkeleton />} board={<QueueMonthSkeleton />} />
      </div>
    )
  }
  if (state === 'error') {
    return (
      <div className={pad}>
        {head}
        <ErrorState size="card" title="Couldn’t load leave" description="Nothing has changed. Check your connection and try again." onRetry={nothing} className="max-w-160" />
      </div>
    )
  }
  if (state === 'empty') {
    return (
      <div className={pad}>
        {head}
        <EmptyState
          size="card"
          icon={<CalendarCheck aria-hidden="true" />}
          title="No leave waiting"
          description="When someone asks for leave, it arrives here. You can also record leave someone asked for in person."
          className="max-w-160"
        />
      </div>
    )
  }

  const waiting = LEAVE.filter((l) => l.waiting)
  // The frame draws Angelina's request; the other waiting rows open a shorter one so a tap on them opens, never closes.
  const other = waiting.find((l) => l.who.id === open && l.who.id !== 's05')
  const list = (
    <>
      <QueueSection title="Waiting for you" count={waiting.length} footnote={readonly ? 'The principal decides leave. You can read each request.' : undefined}>
        {waiting.map((l) => {
          const n = schoolDays(l)
          return (
            <QueueRow
              key={l.who.id}
              face={l.who}
              title={l.who.name}
              sub={`${l.type} · ${span(l)} · ${n} ${n === 1 ? 'day' : 'days'}`}
              asked={l.asked}
              selected={lit === l.who.id}
              href={`#${l.who.id}`}
              onSelect={() => setOpen(l.who.id)}
            />
          )
        })}
      </QueueSection>
      {phone ? (
        WEEKS.map((w) => (
          <QueueSection key={w.title} heading="group" title={w.title}>
            {w.items.map((l) => (
              <QueueRow
                key={l.who.id}
                face={l.who}
                title={l.who.name}
                sub={`${span(l)} · ${l.type}`}
                href={`#${l.who.id}`}
                onSelect={() => setOpen(l.who.id)}
                end={
                  l.waiting ? (
                    <StatusWord tone="warning" label="Waiting" glyph={<Hourglass aria-hidden="true" />} />
                  ) : undefined
                }
              />
            ))}
          </QueueSection>
        ))
      ) : (
        <QueueSection heading="group" title="Away today">
          {LEAVE.slice(0, 3).map((l) => (
            <QueueRow key={l.who.id} small face={l.who} title={l.who.name} sub={l.type} href={`#${l.who.id}`} />
          ))}
        </QueueSection>
      )}
    </>
  )

  const boardView = (
    <>
      <QueueMonthNav
        title="February 2027"
        previous={{ label: 'January', onPress: nothing }}
        next={{ label: 'March', onPress: nothing }}
        today={{ label: 'Today', onPress: nothing }}
        end={
          !phone && (
            <button type="button" aria-haspopup="listbox" className="inline-flex min-h-9 items-center gap-1 rounded-full border-0 bg-[rgb(var(--background-secondary))] px-3.5 text-sm font-medium text-[rgb(var(--text-primary))]">
              Everyone
              <ChevronDown aria-hidden="true" className="h-4 w-4" />
            </button>
          )
        }
      />
      <QueueMonth
        label="February 2027"
        weekdays={WEEKDAYS}
        days={board(lit)}
        footnote="Outlined names are asking and not yet decided. Weekends and holidays are closed."
      />
    </>
  )

  const cover: [string, string, string | null, string][] = [
    ['6 A · English', 'Fri, Feb 12 · periods 2, 4', noCover ? null : 'Allison Porter', 'free both periods'],
    ['6 A · English', 'Tue, Feb 16 · period 3', noCover ? null : 'Kyle Lindgren', 'free, teaches 7 A after'],
  ]

  const foot = readonly ? (
    <DecideFoot summary={<>Waiting for <b>Margaret Whitfield</b>, the principal, to decide.</>} />
  ) : (
    <DecideFoot
      offline={state === 'offline' ? 'No internet · saves on this phone, sends when online' : undefined}
      summary={
        noCover ? (
          <><b>2 periods have no cover.</b> You can approve now and find cover later; Today will remind you on Friday.</>
        ) : (
          <>Approving tells Angelina and the 2 cover teachers. <b>Her 6 A timetable updates.</b></>
        )
      }
      decline={{ label: 'Turn down', onPress: nothing }}
      approve={{ label: 'Approve 2 days', icon: <Check aria-hidden="true" />, onPress: () => setOpen(null) }}
    />
  )

  return (
    <div className={pad}>
      {head}
      <QueueSplit list={list} board={boardView} />
      {other && (
        <DecidePanel
          open
          onClose={() => setOpen(null)}
          title="Leave request"
          label={`Leave request from ${other.who.name}`}
          closeLabel="Close"
          foot={readonly ? foot : <DecideFoot summary={<>Approving tells {other.who.name.split(' ')[0]}.</>} decline={{ label: 'Turn down', onPress: nothing }} approve={{ label: `Approve ${schoolDays(other)} ${schoolDays(other) === 1 ? 'day' : 'days'}`, icon: <Check aria-hidden="true" />, onPress: () => setOpen(null) }} />}
        >
          <DecideWho face={other.who} name={other.who.name} meta={`Teacher · ${other.asked?.toLowerCase() ?? ''}`} />
          <div className="px-4 pt-1">
            <div className="ef-display text-lg leading-6.5 font-semibold">{other.type} leave, {schoolDays(other)} school {schoolDays(other) === 1 ? 'day' : 'days'}</div>
            <div className="mt-0.5 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]">{span(other)}</div>
          </div>
        </DecidePanel>
      )}
      <DecidePanel
        open={open === 's05'}
        onClose={() => setOpen(null)}
        title="Leave request"
        label="Leave request from Angelina Turner"
        closeLabel="Close"
        foot={foot}
      >
        {state === 'save-error' && <DecideNotice>Couldn’t approve just now. Nothing changed: Angelina still sees it as waiting. Try again.</DecideNotice>}
        <DecideWho face={PEOPLE.angelina} name="Angelina Turner" meta="Teacher · English · asked 2 days ago" />
        <div className="px-4 pt-1" data-clarity-mask="true">
          <div className="ef-display text-lg leading-6.5 font-semibold">Personal leave, 2 school days</div>
          <div className="mt-0.5 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]">Friday, Feb 12 and Tuesday, Feb 16</div>
          <div className="mt-2.5 text-sm text-[rgb(var(--text-secondary))]">“My sister’s wedding in Boulder. I travel on Friday morning.”</div>
        </div>
        <DecideFine>The reason is seen by the school’s leaders and Angelina only.</DecideFine>
        <DecideHeading>Her leave this year</DecideHeading>
        <DecideGroup padded>
          <div className="flex justify-between gap-3 text-sm leading-5.5">
            <span>3 days taken · 1 in December, 2 in January</span>
            <span className="text-[rgb(var(--text-secondary))] tabular-nums">5 with this</span>
          </div>
        </DecideGroup>
        <DecideHeading>Her classes</DecideHeading>
        <DecideGroup>
          {cover.map(([cls, when, who, why]) => (
            <DecideItem
              key={when}
              lead={
                <DecideTile>
                  <Presentation aria-hidden="true" />
                </DecideTile>
              }
              title={cls}
              lines={[
                when,
                who ? (
                  <span className="text-[rgb(var(--text-primary))]">
                    <Check aria-hidden="true" className="me-1 inline h-4 w-4 align-[-3px]" />
                    Cover: {who} <span className="text-[rgb(var(--text-tertiary))]">· {why}</span>
                  </span>
                ) : (
                  'No one is free that period'
                ),
              ]}
              action={readonly ? undefined : { label: who ? 'Change' : 'Pick cover', name: `${who ? 'Change cover for' : 'Pick cover for'} ${when}`, onPress: nothing }}
            />
          ))}
        </DecideGroup>
        <DecideHeading>Also away those days</DecideHeading>
        <DecideGroup>
          <QueueRow small face={PEOPLE.ryan} title="Ryan Doyle" sub="Training till Feb 12" />
        </DecideGroup>
      </DecidePanel>
    </div>
  )
}
