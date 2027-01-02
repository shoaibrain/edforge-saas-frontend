/**
 * Attendance by faces (RollCall card RC-1..RC-8): one control for every
 * attendance in EdForge, class, staff, the residence night and the bus trip.
 *
 * Seats sit in the order given (roll order) and never move while marking: a
 * mark changes the seat's ring and word, and the tray at the top keeps the
 * list of who is not here. The consumer owns the marks (`roll`) and gets each
 * change through `onMark`; saving, and any offline queue, stay with the
 * consumer (`pending` draws the offline banner: marks save on this phone).
 * Once saved (`saved`), the tray becomes "Add a reason" rows and the save
 * bar goes; a change afterwards is the consumer's to reopen.
 *
 * A tap turns its seat in the same frame (each seat subscribes to its own
 * mark in a small store) and hands the change to `onMark` inside a
 * transition, so the roll, the tray and the counts follow a frame later. The
 * roving tab stop moves on the seats' elements without a render. Nothing in
 * the tap reads layout: the fly measures the seat and the tray place in one
 * frame, then plays the review's own `EdForge.fly`, one Web Animations tween
 * on the compositor. The seat lists sit on their own layer with paint
 * containment, so a tray that grows moves them without painting any seat again.
 */
import {
  memo,
  startTransition,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type TouchEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { useReducedMotion } from 'framer-motion'
import { Check, CircleAlert, CircleCheck, PenLine, WifiOff, X } from 'lucide-react'
import { Trans, useTranslation } from '@edforge/i18n'
import { cn } from '../../utils'
import { Avatar } from '../Avatar'
import { useIsPhone } from '../../hooks/useBreakpoint'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { usePaneLeft } from '../states/SaveBar'
import { ConfirmSheet } from '../page-kit/ConfirmSheet'
import { Segmented } from '../Segmented'
import { Sheet } from '../Sheet'
import {
  countRoll,
  nextOnTap,
  seatNames,
  seatStateOf,
  type AttendanceEventCategoryDescriptor,
  type AttendanceMarkChange,
  type AttendanceRollEntry,
  type AttendanceRollKind,
  type AttendanceSeatState,
} from './roll-call-model'

export interface AttendanceMarkWords {
  /** Under the face: everyday "Absent", safety "Missing". */
  absent: string
  late: string
  /** Read by screen readers for a seat with no word under it. */
  here: string
  uncounted: string
  /** Menu choices. */
  menuHere: string
  menuAbsent: string
  menuLate: string
}

export interface AttendanceOnLeave {
  name: string
  /** "Friday", "Sun 4 PM": the end of the leave, in the reader's words. */
  until?: string
}

export type AttendanceView = 'faces' | 'list'

export interface RollCallProps {
  kind: AttendanceRollKind
  /** In roll order. */
  roll: readonly AttendanceRollEntry[]
  onMark: (change: AttendanceMarkChange) => void
  /** Names the grid for screen readers, e.g. "Grade 7 B". */
  label: string
  /** The one filled button, naming the result: "Save attendance", "Leave this stop". */
  saveLabel: string
  onSave: () => void
  /** A safety roll saved by the principal: the confirm tells them to make the calls, not to call the principal. */
  callsNow?: boolean
  saving?: boolean
  /** The save waits on this device for a connection (FR-2). */
  pending?: boolean
  /**
   * The roll is saved: the tray becomes "Add a reason" rows for whoever is
   * not here, the hint, the Faces / List switch, "Came in" and the save bar
   * go. Seats still mark; the consumer reopens the roll on a change.
   */
  saved?: boolean
  /** One quiet line above the reasons once saved: "Saved at 10:41 AM. …". */
  savedNote?: ReactNode
  /**
   * Reopened after saving (T-4): the banner naming the save it changes, above the roll:
   * "Changing the 10:12 AM save. …". Pass `saveLabel` "Save changes" with it.
   */
  changeNote?: ReactNode
  /** "Add reason" on each saved row; without it the rows only name the mark. */
  onAddReason?: (personId: string) => void
  /** Desktop: a plain Cancel beside Save in the flat bar (touch devices put Cancel in the page bar). */
  onCancel?: () => void
  /** Overrides for the words of each mark. */
  words?: Partial<AttendanceMarkWords>
  /**
   * Lines the teacher reads before marking, above the tray: "Absent yesterday: Naomi Thompson",
   * "Note from Wyatt Campbell's family: …" (T-5). The seat itself carries the short `note`.
   */
  notes?: readonly ReactNode[]
  /** People on approved leave: not on the roll, named in one line under the grid. */
  onLeave?: readonly AttendanceOnLeave[]
  /**
   * The save failed (FR-4): one danger line in the save bar, "Couldn't save attendance. Your marks are
   * kept.", above the full-width button on touch; the button says `retryLabel` and still calls onSave.
   */
  saveFail?: { title: ReactNode; detail?: ReactNode }
  /** The button while `saveFail` is set. @default "Try again" */
  retryLabel?: string
  /** The leave line in the page's own words, in place of "On leave: …": "Sick leave asked until Friday: Zoe Morris". */
  leaveLine?: ReactNode
  /** Keeps the Faces / List choice per person. */
  viewerId?: string
  /** Tenant locale for numbers and times. Default: the reader's language. */
  locale?: string
  /** Tenant time zone for "Late · 10:12 AM". */
  timeZone?: string
  /**
   * Replaces the default hint line above the tray (everyday) or the headcount detail (safety).
   * `false` on an everyday roll draws no hint line.
   */
  hint?: ReactNode
  /** The everyday tray's words where the screen's differ: its heading, the empty line, the word under a name. */
  trayWords?: {
    title?: string
    hint?: string
    word?: (entry: AttendanceRollEntry) => string | undefined
    /** Name each person in the tray in full, where the screen does. */
    fullName?: boolean
  }
  /** Replaces the counts in the everyday save bar. */
  summary?: ReactNode
  /** The everyday save bar; off while there is nothing to save. @default true */
  bar?: boolean
  /** The tick on the desktop Save button. @default true */
  saveIcon?: boolean
  /** Groups seats under headings (rooms, stops), keyed by person. */
  groupOf?: (entry: AttendanceRollEntry) => string | undefined
  /** Desktop: the groups stand side by side, three to a row (a residence's rooms). */
  groupColumns?: boolean
  /** Four smaller seats to a row on a phone, for long grouped rolls (rooms, stops). */
  compact?: boolean
  /** The Faces / List switch (RC-8). @default true */
  viewSwitch?: boolean
  /** The roll is only read: seats and their menu take no marks (a closed classroom). */
  readOnly?: boolean
  /**
   * A seat with no mark (`null`) on an everyday roll reads "Not marked": its own tray group, a count beside
   * the others, and a saved row with no reason to give (a reason would mark them absent).
   */
  showNotMarked?: boolean
  /** Nothing to save yet: the everyday Save is drawn off and does nothing. */
  saveBlocked?: boolean
  /** The empty tray's "Tap the face of anyone who is missing"; off where a tap does not mark someone missing. @default true */
  trayHint?: boolean
  /** Adds "Clear saved mark" to the menu of the seats in `clearable`; the menu then names the person and ticks their mark. */
  onClear?: (personId: string) => void
  clearable?: ReadonlySet<string>
  /** The tray's own marking ("Came in", and tapping a face back to here); off for a day that has passed, where the tray only lists. @default true */
  cameInAction?: boolean
  /** The faces only show the marks (a closed classroom, a saved day that has passed): no button, nothing to press. */
  still?: boolean
  /** The heading over the saved rows, in place of "Add a reason (optional)". */
  savedTitle?: ReactNode
  /** For tests and fixtures. */
  now?: () => Date
  className?: string
}

const VIEW_KEY = 'ef-attendance-view'

function readView(viewerId?: string): AttendanceView {
  try {
    return window.localStorage.getItem(`${VIEW_KEY}:${viewerId ?? 'me'}`) === 'list' ? 'list' : 'faces'
  } catch {
    return 'faces'
  }
}

function cssMs(name: string, fallback: number): number {
  if (typeof window === 'undefined') return fallback
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name))
  return Number.isFinite(v) && v > 0 ? v : fallback
}

const SPRING = [0.34, 1.56, 0.64, 1] as const
const LONG_PRESS_MS = 550

interface MenuState {
  personId: string
  x: number
  y: number
}

export function RollCall({
  kind,
  roll,
  onMark,
  label,
  saveLabel,
  onSave,
  callsNow,
  saving = false,
  pending = false,
  saved = false,
  savedNote,
  changeNote,
  onAddReason,
  onCancel,
  words: wordsProp,
  notes,
  onLeave,
  leaveLine: leaveLineProp,
  saveFail,
  retryLabel,
  viewerId,
  locale,
  timeZone,
  hint,
  trayWords,
  summary: summaryProp,
  bar = true,
  saveIcon = true,
  groupOf,
  compact = false,
  groupColumns = false,
  viewSwitch = true,
  readOnly = false,
  showNotMarked = false,
  saveBlocked = false,
  trayHint = true,
  onClear,
  clearable,
  cameInAction = true,
  still = false,
  savedTitle,
  now = () => new Date(),
  className,
}: RollCallProps) {
  const { t, i18n } = useTranslation('common')
  const lang = locale ?? (i18n.language === 'ne' ? 'ne-NP' : i18n.language || 'en')
  const safety = kind === 'safety'

  const words: AttendanceMarkWords = useMemo(
    () => ({
      absent: safety ? t('attendanceRoll.missing') : t('attendanceRoll.absent'),
      late: t('attendanceRoll.late'),
      here: safety ? t('attendanceRoll.inWord') : t('attendanceRoll.hereWord'),
      uncounted: t('attendanceRoll.notCounted'),
      menuHere: safety ? t('attendanceRoll.in') : t('attendanceRoll.here'),
      menuAbsent: safety ? t('attendanceRoll.missing') : t('attendanceRoll.absent'),
      menuLate: t('attendanceRoll.late'),
      ...wordsProp,
    }),
    [safety, t, wordsProp],
  )

  const num = useMemo(() => new Intl.NumberFormat(lang), [lang])
  const time = useMemo(() => new Intl.DateTimeFormat(lang, { hour: 'numeric', minute: '2-digit', timeZone }), [lang, timeZone])

  const [view, setView] = useState<AttendanceView>(() => readView(viewerId))
  const chooseView = useCallback(
    (next: AttendanceView) => {
      setView(next)
      try {
        window.localStorage.setItem(`${VIEW_KEY}:${viewerId ?? 'me'}`, next)
      } catch {
        /* private mode: the choice lasts for this visit */
      }
    },
    [viewerId],
  )

  const names = useMemo(() => seatNames(roll), [roll])
  // Under a room's or a stop's own heading a first name only has to be unlike its neighbors'.
  const groupNames = useMemo(() => {
    if (!groupOf) return names
    const byGroup = new Map<string | undefined, AttendanceRollEntry[]>()
    for (const e of roll) byGroup.set(groupOf(e), [...(byGroup.get(groupOf(e)) ?? []), e])
    return new Map([...byGroup.values()].flatMap((group) => [...seatNames(group)]))
  }, [roll, names, groupOf])
  const count = useMemo(() => countRoll(roll), [roll])
  const markable = useMemo(() => roll.filter((e) => !e.away), [roll])

  const rollRef = useRef(roll)
  rollRef.current = roll
  const onMarkRef = useRef(onMark)
  onMarkRef.current = onMark
  const nowRef = useRef(now)
  nowRef.current = now

  const seats = useState(createSeatStore)[0]
  const [heard, setHeard] = useState(0)
  useLayoutEffect(() => seats.settle(heard), [seats, heard])

  const flyFrom = useRef(new Map<string, Element>())
  const seatEls = useRef(new Map<string, HTMLElement>())
  const registerSeat = useCallback((personId: string, el: HTMLElement | null) => {
    if (el) seatEls.current.set(personId, el)
    else seatEls.current.delete(personId)
  }, [])

  // The tray above the seats grows as faces enter it. The page scrolls by as much, so the seat
  // just tapped stays under the finger and the next tap lands on the student it was aimed at.
  const anchor = useRef<{ el: HTMLElement; top: number } | null>(null)
  const slack = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const held = anchor.current
    anchor.current = null
    if (held?.el.isConnected && slack.current) holdStill(held.el, held.top, slack.current)
  }, [roll])

  const mark = useCallback(
    (personId: string, next: AttendanceEventCategoryDescriptor | null) => {
      const entry = rollRef.current.find((e) => e.personId === personId)
      if (!entry || entry.away || readOnly) return
      const seat = seatEls.current.get(personId)
      if (seat) anchor.current = { el: seat, top: seat.getBoundingClientRect().top }
      const face = next !== null && next !== 'In Attendance' ? seat?.querySelector('[data-seat-face]') : null
      if (face) flyFrom.current.set(personId, face)
      const change: AttendanceMarkChange = {
        personId,
        attendanceEventCategoryDescriptor: next,
        ...(next === 'Tardy' ? { arrivalTime: entry.arrivalTime ?? nowRef.current().toISOString() } : {}),
      }
      // The seat turns in this frame; the roll, the tray and the counts follow as one transition.
      const issued = seats.show({ ...entry, attendanceEventCategoryDescriptor: next, arrivalTime: change.arrivalTime ?? null })
      startTransition(() => {
        onMarkRef.current(change)
        setHeard(issued)
      })
    },
    [seats, readOnly],
  )

  const tap = useCallback(
    (personId: string) => {
      const entry = rollRef.current.find((e) => e.personId === personId)
      if (entry) mark(personId, nextOnTap(kind, seatStateOf(entry)))
    },
    [kind, mark],
  )

  const choose = useCallback(
    (personId: string, choice: 'here' | 'absent' | 'late') =>
      mark(personId, choice === 'here' ? 'In Attendance' : choice === 'late' ? 'Tardy' : 'Unexcused Absence'),
    [mark],
  )

  const [menu, setMenu] = useState<MenuState | null>(null)
  const openMenu = useCallback((personId: string, x: number, y: number) => !readOnly && setMenu({ personId, x, y }), [readOnly])

  const focus = useState(() => createFocusStore(markable[0]?.personId, seatEls.current))[0]
  useEffect(() => {
    if (!markable.some((e) => e.personId === focus.get())) focus.set(markable[0]?.personId)
  }, [markable, focus])

  const move = useCallback(
    (personId: string, by: number) => {
      const list = rollRef.current.filter((e) => !e.away)
      const i = list.findIndex((e) => e.personId === personId)
      const next = list[Math.min(list.length - 1, Math.max(0, i + by))]
      if (!next) return
      focus.set(next.personId)
      seatEls.current.get(next.personId)?.focus()
    },
    [focus],
  )

  const wordFor = useCallback(
    (entry: AttendanceRollEntry, state: AttendanceSeatState): string => {
      if (state === 'away') return entry.away ?? ''
      if (state === 'absent') return words.absent
      if (state === 'late') {
        const at = entry.arrivalTime ? new Date(entry.arrivalTime) : undefined
        return at && !Number.isNaN(at.getTime()) ? t('attendanceRoll.lateAt', { late: words.late, time: time.format(at) }) : words.late
      }
      if (state === 'uncounted' && showNotMarked) return t('attendanceRoll.notMarked')
      return entry.note ?? ''
    },
    [t, time, words, showNotMarked],
  )

  const seatText = useMemo(() => {
    const cache = new WeakMap<AttendanceRollEntry, { state: AttendanceSeatState; word: string; unsaid: string }>()
    return (entry: AttendanceRollEntry) => {
      let hit = cache.get(entry)
      if (!hit) {
        const state = seatStateOf(entry)
        const word = wordFor(entry, state)
        const unsaid = state === 'uncounted' ? (showNotMarked ? '' : words.uncounted) : state === 'here' ? words.here : ''
        hit = { state, word, unsaid: word && state !== 'here' ? '' : unsaid }
        cache.set(entry, hit)
      }
      return hit
    }
  }, [wordFor, words, showNotMarked])

  const groups = useMemo(() => {
    const out: { key: string; heading?: string; entries: AttendanceRollEntry[] }[] = []
    for (const entry of roll) {
      const heading = groupOf?.(entry)
      const last = out[out.length - 1]
      if (last && last.heading === heading) last.entries.push(entry)
      else out.push({ key: `${heading ?? ''}-${out.length}`, heading, entries: [entry] })
    }
    return out
  }, [roll, groupOf])

  const notHere = useMemo(() => roll.filter((e) => !e.away && seatStateOf(e) !== 'here' && seatStateOf(e) !== 'uncounted'), [roll])
  const uncounted = useMemo(() => roll.filter((e) => !e.away && seatStateOf(e) === 'uncounted'), [roll])

  const [seeWho, setSeeWho] = useState(false)
  const [confirmMissing, setConfirmMissing] = useState(false)
  const blocked = safety && count.uncounted > 0
  const reasonId = useRef(`ef-att-reason-${Math.random().toString(36).slice(2)}`).current

  // Saving takes the button away: the saved rows take the focus, so a keyboard or screen reader keeps its place.
  const savedRef = useRef<HTMLDivElement>(null)
  const savePressed = useRef<'keyboard' | 'pointer' | null>(null)
  useEffect(() => {
    if (!saved || !savePressed.current) return
    const byKeyboard = savePressed.current === 'keyboard'
    savePressed.current = null
    if (!document.activeElement || document.activeElement === document.body) savedRef.current?.focus({ preventScroll: !byKeyboard })
  }, [saved])

  const save = (event?: { detail: number }) => {
    if (blocked || saving || saveBlocked) return
    savePressed.current = event?.detail === 0 ? 'keyboard' : 'pointer'
    if (safety && count.absent > 0) return setConfirmMissing(true)
    onSave()
  }

  const leaveLine = useMemo(
    () =>
      leaveLineProp ??
      (onLeave?.length
        ? t('attendanceRoll.onLeave', {
            names: listFormat(
              lang,
              onLeave.map((p) => (p.until ? t('attendanceRoll.leaveUntil', { name: p.name, until: p.until }) : p.name)),
            ),
          })
        : null),
    [leaveLineProp, onLeave, lang, t],
  )

  const n = (v: number) => num.format(v)
  const undo = useCallback((id: string) => mark(id, 'In Attendance'), [mark])
  const cameIn = useCallback((id: string) => mark(id, 'Tardy'), [mark])
  // A tray button goes away once pressed: from the keyboard, focus moves to that person's face.
  const fromTray = useCallback(
    (change: (id: string) => void) => (id: string, event: { detail: number }) => {
      if (event.detail === 0) seatEls.current.get(id)?.focus()
      change(id)
    },
    [],
  )

  const everydayCount = useMemo(
    () => (
      <Trans
        t={t}
        i18nKey="attendanceRoll.summary"
        values={{ here: num.format(count.here), absent: num.format(count.absent), late: num.format(count.late) }}
        components={{ b: <b className="font-bold" /> }}
      />
    ),
    [t, num, count.here, count.absent, count.late],
  )
  const notMarked = showNotMarked && !safety && count.uncounted > 0 ? uncounted : NONE

  const failLine = saveFail && (
    <span role="alert" className="flex items-start gap-1.5 text-[rgb(var(--state-danger-fg))]">
      <CircleAlert aria-hidden="true" strokeWidth={1.75} className="mt-0.5 h-4.5 w-4.5 flex-none" />
      <span>
        <b>{saveFail.title}</b>
        {saveFail.detail && <> {saveFail.detail}</>}
      </span>
    </span>
  )
  const phone = useIsPhone()
  const coarse = useMediaQuery('(hover: none) and (pointer: coarse)')
  const device = phone ? 'phone' : coarse ? 'ipad' : 'desktop'
  // A safety roll keeps its bar after saving: a head counted later is saved from the same place.
  const footBar = safety || (!saved && bar)
  const barRef = useRef<HTMLDivElement>(null)
  const paneLeft = usePaneLeft(barRef, footBar && device === 'desktop')
  const buttonLabel = saveFail ? (retryLabel ?? t('attendanceRoll.tryAgain')) : saveLabel

  const summary = safety ? (
    count.absent > 0 && !blocked ? (
      <>
        <b className="text-[rgb(var(--text-primary))]">{t('attendanceRoll.missingCount', { n: n(count.absent) })}</b>
        <small>{pending ? t('attendanceRoll.pending') : t('attendanceRoll.savingAsks')}</small>
      </>
    ) : blocked ? (
      <>
        <b className="text-[rgb(var(--text-primary))]">{t('attendanceRoll.stillToCount', { n: n(count.uncounted) })}</b>
        <small id={reasonId}>
          {pending ? (
            t('attendanceRoll.pending')
          ) : (
            <>
              {t('attendanceRoll.saveWaits')}
              {' · '}
              <a
                href="#"
                aria-haspopup="dialog"
                onClick={(event) => {
                  event.preventDefault()
                  setSeeWho(true)
                }}
                className="-my-1 py-1 text-sm font-medium leading-4.5 text-[rgb(var(--tint))] no-underline"
              >
                {t('attendanceRoll.seeWho')}
              </a>
            </>
          )}
        </small>
      </>
    ) : (
      <>
        <b className="text-[rgb(var(--text-primary))]">{t('attendanceRoll.allCounted')}</b>
        <small>{pending ? t('attendanceRoll.pending') : t('attendanceRoll.readyToSave')}</small>
      </>
    )
  ) : (
    summaryProp ?? <>
      <span className="block whitespace-nowrap">
        {everydayCount}
        {notMarked.length > 0 && (
          <>
            {' · '}
            <Trans t={t} i18nKey="attendanceRoll.notMarkedCount" values={{ n: n(notMarked.length) }} components={{ b: <b className="font-bold" /> }} />
          </>
        )}
      </span>
    </>
  )

  const menuEntry = menu ? roll.find((e) => e.personId === menu.personId) : undefined
  const handlers = { still, plainUncounted: showNotMarked, fewUnmarked: uncounted.length < markable.length - uncounted.length, focus, seats, textOf: seatText, register: registerSeat, onTap: tap, onChoose: choose, onMove: move, onFocusSeat: focus.set, onMenu: openMenu }

  return (
    <div className={cn('relative flex flex-col', className)} data-attendance-kind={kind} data-attendance-saved={saved || undefined}>
      {safety ? (
        <div className="mb-3 flex flex-wrap items-end gap-x-3 gap-y-2 lg:-mb-0.5 lg:mt-3.5">
          <p
            className={
              /* allow-arbitrary-spacing: the safety headcount leads at the review's 40px figure (RC-4) */
              'ef-display text-[40px] font-[650] leading-11 tracking-[-0.02em] tabular-nums text-[rgb(var(--text-primary))]'
            }
          >
            {t('attendanceRoll.headcount', { counted: n(count.here + count.late), total: n(count.total) })}
            <span className="mt-1 block font-sans text-phone-body tracking-normal sm:ml-1.5 sm:mt-0 font-medium leading-11 text-[rgb(var(--text-secondary))] sm:inline">
              {hint ?? t('attendanceRoll.counted')}
            </span>
          </p>
          <span className="flex-1" />
          {viewSwitch && !saved && <ViewSwitch view={view} onChange={chooseView} t={t} />}
        </div>
      ) : saved ? (
        <div ref={savedRef} tabIndex={-1} className="rounded-[var(--radius-md)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--tint))]">
          <Reasons entries={showNotMarked && uncounted.length < markable.length - uncounted.length ? roll.filter((e) => !e.away && seatStateOf(e) !== 'here') : notHere} wordFor={wordFor} note={savedNote} title={savedTitle} onAddReason={onAddReason} t={t} />
        </div>
      ) : (
        <>
          {pending && <Banner icon="offline">{t('attendanceRoll.offlineBanner')}</Banner>}
          {changeNote && <Banner icon="change">{changeNote}</Banner>}
          {(hint !== false || viewSwitch) && (
            <div className="mb-3.5 flex flex-wrap items-center gap-3">
              <span className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{hint ?? t('attendanceRoll.everydayHint')}</span>
              <span className="flex-1" />
              {viewSwitch && <ViewSwitch view={view} onChange={chooseView} t={t} />}
            </div>
          )}
          {notes && notes.length > 0 && (
            <div className="flex flex-col gap-1 px-1 pb-3.5">
              {notes.map((line, i) => (
                <p key={i} className="m-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
                  {line}
                </p>
              ))}
            </div>
          )}
          <Tray inert={saving} entries={notHere} notMarked={notMarked} names={names} words={trayWords} wordFor={wordFor} num={num} flyFrom={flyFrom} onUndo={cameInAction ? fromTray(undo) : undefined} onCameIn={cameInAction ? fromTray(cameIn) : undefined} trayHint={trayHint} t={t} />
        </>
      )}

      <div className={groupColumns ? 'flex flex-col gap-1 lg:mt-4 lg:grid lg:grid-cols-3 lg:gap-x-6 lg:gap-y-1' : 'contents'}>
      {groups.map((group) => (
        <section key={group.key} aria-label={group.heading} inert={saving || undefined} aria-busy={saving || undefined}>
          {group.heading && <h2 className={cn('text-phone-subhead', groupColumns && 'leading-[1.45] tracking-normal', 'mb-1.5 mt-4 font-semibold text-[rgb(var(--text-secondary))]')}>{group.heading}</h2>}
          {view === 'faces' ? (
            <ul
              role="list"
              aria-label={label}
              className={cn(
                // Paint containment keeps the seats' painting when the tray above grows and moves them; the 4px
                // of padding (and the margin taking it back) leave room for the edge seats' focus ring.
                '-m-1 grid list-none gap-2 p-1 will-change-transform [contain:layout_paint_style] md:grid-cols-[repeat(auto-fill,minmax(112px,1fr))]',
                compact ? 'grid-cols-4' : 'grid-cols-[repeat(auto-fill,minmax(100px,1fr))]',
                groupColumns && 'lg:grid-cols-4',
              )}
            >
              {group.entries.map((entry) => (
                <Seat key={entry.personId} entry={entry} shownName={groupNames.get(entry.personId) ?? entry.firstName} compact={compact} {...handlers} />
              ))}
            </ul>
          ) : (
            <ul role="list" aria-label={label} className="m-0 flex list-none flex-col overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-0 will-change-transform [contain:layout_paint_style]">
              {group.entries.map((entry) => (
                <Row key={entry.personId} entry={entry} {...handlers} />
              ))}
            </ul>
          )}
        </section>
      ))}
      </div>

      {leaveLine && !saved && <p className="px-1 pt-6.25 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{leaveLine}</p>}

      {footBar && (
          <>
            <div aria-hidden="true" className="ef-savebar-room" />
            {outsidePage(safety || device !== 'desktop', (
              <div
                ref={barRef}
                className="ef-savebar"
                data-device={device}
                style={device === 'desktop' && paneLeft !== null ? { left: paneLeft } : undefined}
              >
                {onCancel && device !== 'desktop' && (
                  <button
                    type="button"
                    className="circ ef-glass-clear-control"
                    onClick={saving ? undefined : onCancel}
                    aria-disabled={saving || undefined}
                    aria-label={device === 'phone' ? t('attendanceRoll.cancel') : undefined}
                  >
                    <X aria-hidden="true" />
                    <span className="nm">{t('attendanceRoll.cancel')}</span>
                  </button>
                )}
                <span
                  aria-live="polite"
                  className={cn(
                    safety || device === 'desktop' || (saveFail && device === 'phone')
                      ? 'sum'
                      : cn(saveFail ? 'text-sm' : 'text-phone-footnote', 'leading-4.5 text-[rgb(var(--text-primary))]'),
                    saveFail && device !== 'ipad' && 'sum-bad',
                    saveFail && device === 'phone' && 'ef-glass',
                  )}
                >
                  {failLine || summary}
                </span>
                {onCancel && device === 'desktop' && (
                  <button type="button" className="ef-btn plain" onClick={saving ? undefined : onCancel} aria-disabled={saving || undefined}>
                    {t('attendanceRoll.cancel')}
                  </button>
                )}
                <button type="button" className={cn('ef-btn filled', (saveBlocked || (safety && blocked)) && 'cursor-not-allowed opacity-50')} onClick={save} aria-describedby={safety && blocked ? reasonId : undefined} aria-busy={saving || undefined} aria-disabled={saving || saveBlocked || (safety && blocked) || undefined}>
                  {saving ? (
                    t('attendanceRoll.saving')
                  ) : (
                    <>
                      {saveIcon && !saveFail && !safety && device === 'desktop' && <Check aria-hidden="true" className="h-4.5 w-4.5" />}
                      {buttonLabel}
                    </>
                  )}
                </button>
              </div>
            ))}
          </>
        )}

      {menu && menuEntry && (
        <MarkMenu
          x={menu.x}
          y={menu.y}
          label={t('attendanceRoll.marksFor', { name: menuEntry.name })}
          words={words}
          current={seatStateOf(menuEntry)}
          heading={onClear ? menuEntry.name : undefined}
          onClear={
            onClear && clearable?.has(menu.personId)
              ? () => {
                  setMenu(null)
                  onClear(menu.personId)
                }
              : undefined
          }
          onChoose={(choice) => {
            choose(menu.personId, choice)
            setMenu(null)
            seatEls.current.get(menu.personId)?.focus()
          }}
          onClose={() => {
            setMenu(null)
            seatEls.current.get(menu.personId)?.focus()
          }}
        />
      )}

      {safety && (
        <Sheet open={seeWho} onClose={() => setSeeWho(false)} title={t('attendanceRoll.stillToCountTitle')}>
          <ul role="list" className="m-0 flex list-none flex-col gap-2 p-0 text-left">
              {uncounted.map((entry) => (
                <li key={entry.personId} className="flex items-center gap-3">
                  <Avatar decorative name={entry.name} personKind={entry.personKind ?? 'student'} personId={entry.personId} photoUrl={entry.photoUrl} schoolPhotoUrl={entry.schoolPhotoUrl} size="md" />
                  <span className="min-w-0 flex-1 text-sm font-medium text-[rgb(var(--text-primary))]">{entry.name}</span>
                  <button type="button" onClick={() => choose(entry.personId, 'here')} className="min-h-9 rounded-[var(--radius-md)] bg-[rgb(var(--background-tertiary))] px-3 text-phone-footnote font-semibold text-[rgb(var(--text-primary))]">
                    {words.menuHere}
                  </button>
                  <button type="button" onClick={() => choose(entry.personId, 'absent')} className="min-h-9 rounded-[var(--radius-md)] px-3 text-phone-footnote font-semibold text-[rgb(var(--state-danger-fg))] hover:bg-[rgb(var(--state-danger-bg))]">
                    {words.menuAbsent}
                  </button>
                </li>
              ))}
            </ul>
        </Sheet>
      )}

      {safety && confirmMissing && (
        <ConfirmSheet
          open
          presentation="auto"
          tone="danger"
          title={t(pending ? 'attendanceRoll.confirmMissingOfflineTitle' : 'attendanceRoll.confirmMissingTitle', { n: n(count.absent) })}
          body={`${t(pending ? 'attendanceRoll.confirmMissingOfflineBody' : 'attendanceRoll.confirmMissingBody', {
            count: count.absent,
            names: listFormat(lang, roll.filter((e) => !e.away && seatStateOf(e) === 'absent').map((e) => e.name)),
          })} ${t(callsNow ? 'attendanceRoll.makeCalls' : 'attendanceRoll.callPrincipal')}`}
          confirmLabel={pending ? t('attendanceRoll.saveOnPhone') : saveLabel}
          busy={saving}
          onConfirm={() => {
            setConfirmMissing(false)
            onSave()
          }}
          onCancel={() => setConfirmMissing(false)}
        />
      )}
      <div ref={slack} aria-hidden="true" />
    </div>
  )
}

const NONE: readonly AttendanceRollEntry[] = []

interface FocusStore {
  get: () => string | undefined
  set: (personId: string | undefined) => void
}

/** The roving tab stop, moved on the two seats' own elements: a focus re-renders nothing. */
function createFocusStore(initial: string | undefined, els: Map<string, HTMLElement>): FocusStore {
  let current = initial
  return {
    get: () => current,
    set: (personId) => {
      if (personId === current) return
      const before = current !== undefined ? els.get(current) : undefined
      current = personId
      if (before) before.tabIndex = -1
      const now = personId !== undefined ? els.get(personId) : undefined
      if (now) now.tabIndex = 0
    },
  }
}

interface SeatStore {
  /** What the seat shows now: the mark just made, before the roll comes back with it. */
  get: (personId: string) => AttendanceRollEntry | undefined
  show: (entry: AttendanceRollEntry) => number
  /** The roll has heard every mark up to `issued`: seats show the roll again. */
  settle: (issued: number) => void
  subscribe: (personId: string, listener: () => void) => () => void
}

/** Marks shown ahead of the roll, one subscription per seat, so a tap re-renders that seat alone in its frame. */
function createSeatStore(): SeatStore {
  const shown = new Map<string, { entry: AttendanceRollEntry; issued: number }>()
  const listeners = new Map<string, Set<() => void>>()
  let issued = 0
  const ping = (personId: string) => listeners.get(personId)?.forEach((listener) => listener())
  return {
    get: (personId) => shown.get(personId)?.entry,
    show: (entry) => {
      issued += 1
      shown.set(entry.personId, { entry, issued })
      ping(entry.personId)
      return issued
    },
    settle: (upTo) => {
      for (const [personId, hit] of shown) {
        if (hit.issued > upTo) continue
        shown.delete(personId)
        ping(personId)
      }
    },
    subscribe: (personId, listener) => {
      let set = listeners.get(personId)
      if (!set) listeners.set(personId, (set = new Set()))
      set.add(listener)
      return () => {
        set.delete(listener)
        if (!set.size) listeners.delete(personId)
      }
    },
  }
}

function useShownEntry(entry: AttendanceRollEntry, seats: SeatStore): AttendanceRollEntry {
  const { personId } = entry
  const subscribe = useCallback((listener: () => void) => seats.subscribe(personId, listener), [seats, personId])
  return useSyncExternalStore(subscribe, () => seats.get(personId) ?? entry, () => entry)
}

function listFormat(lang: string, items: string[]): string {
  try {
    return new Intl.ListFormat(lang, { style: 'long', type: 'conjunction' }).format(items)
  } catch {
    return items.join(', ')
  }
}

type Translate = ReturnType<typeof useTranslation>['t']

const ViewSwitch = memo(function ViewSwitch({ view, onChange, t }: { view: AttendanceView; onChange: (v: AttendanceView) => void; t: Translate }) {
  return (
    <Segmented
      pressed
      aria-label={t('attendanceRoll.showAs')}
      options={[
        { value: 'faces', label: t('attendanceRoll.faces') },
        { value: 'list', label: t('attendanceRoll.list') },
      ]}
      value={view}
      onChange={onChange}
      // The roll's switch reads 14/22, as the frame draws it.
      className="[&>button]:leading-5.5"
    />
  )
})

interface SeatHandlers {
  still: boolean
  plainUncounted: boolean
  /** One or two unmarked among a marked roll keep their names dark; a blank day greys them. */
  fewUnmarked: boolean
  focus: FocusStore
  seats: SeatStore
  textOf: (entry: AttendanceRollEntry) => { state: AttendanceSeatState; word: string; unsaid: string }
  register: (personId: string, el: HTMLElement | null) => void
  onTap: (personId: string) => void
  onChoose: (personId: string, choice: 'here' | 'absent' | 'late') => void
  onMove: (personId: string, by: number) => void
  onFocusSeat: (personId: string) => void
  onMenu: (personId: string, x: number, y: number) => void
}

/**
 * Scrolls the box around `el` (else the page) until `el` is back at `top`. A short roll has nothing
 * to scroll, so `slack`, an empty block after it, lends the room and keeps only what is still in use.
 */
function holdStill(el: HTMLElement, top: number, slack: HTMLElement) {
  const moved = el.getBoundingClientRect().top - top
  if (Math.abs(moved) < 1) return
  // Room first: a box that only grows with its content never overflows, so it is not taken for the one that scrolls.
  slack.style.height = `${slack.offsetHeight + window.innerHeight + Math.abs(moved)}px`
  let box = el.parentElement
  while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement
  const view = box ?? document.documentElement
  view.scrollTop += moved
  const spare = view.scrollHeight - view.scrollTop - view.clientHeight
  slack.style.height = `${Math.max(0, slack.offsetHeight - spare)}px`
}

function useSeatEvents(personId: string, disabled: boolean, h: SeatHandlers) {
  const pressTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const longPressed = useRef(false)
  const { register, focus } = h
  const ref = useCallback(
    (el: HTMLElement | null) => {
      if (el) el.tabIndex = focus.get() === personId ? 0 : -1
      register(personId, el)
    },
    [register, focus, personId],
  )
  return {
    ref,
    onFocus: () => h.onFocusSeat(personId),
    onClick: () => {
      if (longPressed.current) {
        longPressed.current = false
        return
      }
      if (!disabled) h.onTap(personId)
    },
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault()
      if (!disabled) h.onMenu(personId, e.clientX, e.clientY)
    },
    onTouchStart: (e: TouchEvent) => {
      const touch = e.touches[0]
      longPressed.current = false
      clearTimeout(pressTimer.current)
      pressTimer.current = setTimeout(() => {
        longPressed.current = true
        if (!disabled) h.onMenu(personId, touch.clientX, touch.clientY)
      }, LONG_PRESS_MS)
    },
    onTouchEnd: () => clearTimeout(pressTimer.current),
    onTouchMove: () => clearTimeout(pressTimer.current),
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      const key = e.key
      if (key === 'F10' && e.shiftKey) {
        e.preventDefault()
        const r = e.currentTarget.getBoundingClientRect()
        if (!disabled) h.onMenu(personId, r.left, r.bottom)
      } else if (key === 'ArrowRight' || key === 'ArrowDown') {
        e.preventDefault()
        h.onMove(personId, 1)
      } else if (key === 'ArrowLeft' || key === 'ArrowUp') {
        e.preventDefault()
        h.onMove(personId, -1)
      } else if (!disabled && (key === 'l' || key === 'L')) {
        h.onChoose(personId, 'late')
      } else if (!disabled && (key === 'h' || key === 'H')) {
        h.onChoose(personId, 'here')
      }
    },
  }
}

/**
 * The seat's name for screen readers (WCAG 2.5.3): it starts with the name the
 * seat shows and goes on to the full name and the mark, "Bibek Thapa, here".
 * One hidden line says it, so every engine reads the same words; the visible
 * name and word stay silent beside it.
 */
function spoken(name: string, word: string, unsaid: string): string {
  return [name, unsaid, word].filter(Boolean).join(', ')
}

const RING: Record<AttendanceSeatState, string> = {
  here: '',
  away: '',
  uncounted: '',
  absent: 'shadow-[inset_0_0_0_2px_rgb(var(--state-danger-mark))]',
  late: 'shadow-[inset_0_0_0_2px_rgb(var(--state-warning-mark))]',
}

const FACE: Record<AttendanceSeatState, string> = {
  here: '',
  away: '',
  late: '',
  absent: 'opacity-50 grayscale',
  uncounted: 'opacity-[0.42] grayscale-[0.7] outline-dashed outline-[1.5px] outline-offset-[3px] outline-[rgb(var(--text-tertiary))]',
}

const QUIET_WORD = 'text-[rgb(var(--text-secondary))]'

const WORD_TONE: Record<AttendanceSeatState, string> = {
  here: '',
  uncounted: '',
  away: 'text-[rgb(var(--text-secondary))]',
  absent: 'text-[rgb(var(--state-danger-fg))]',
  late: 'text-[rgb(var(--state-warning-fg))]',
}

interface SeatProps extends SeatHandlers {
  entry: AttendanceRollEntry
  compact: boolean
  shownName: string
}

const Seat = memo(function Seat({ entry: given, shownName, compact, ...handlers }: SeatProps) {
  const entry = useShownEntry(given, handlers.seats)
  const { state, word, unsaid } = handlers.textOf(entry)
  const disabled = state === 'away'
  const events = useSeatEvents(entry.personId, disabled, handlers)
  const Tag = handlers.still ? 'div' : 'button'
  return (
    <li>
      <Tag
        {...(handlers.still ? {} : { type: 'button' as const, ...events, 'aria-disabled': disabled || undefined })}
        data-mark={state}
        className={cn(
          'group flex w-full flex-col items-center gap-1.5 rounded-[var(--radius-md)] px-1 pb-2.5 pt-2 text-center text-phone-footnote font-medium leading-4.5 [overflow-wrap:anywhere]',
          'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--tint))]',
          disabled ? 'cursor-default text-[rgb(var(--text-secondary))]' : !handlers.still && 'cursor-pointer hover:bg-[rgb(var(--background-tertiary))]',
          state === 'uncounted' && !handlers.fewUnmarked ? 'text-[rgb(var(--text-secondary))]' : !disabled && 'text-[rgb(var(--text-primary))]',
        )}
      >
        <span data-seat-face className="relative grid place-items-center rounded-full">
          <span aria-hidden="true" className={cn('pointer-events-none absolute -inset-1 rounded-full', RING[state])} />
          <Avatar
            decorative
            name={entry.name}
            personKind={entry.personKind ?? 'student'}
            personId={entry.personId}
            photoUrl={entry.photoUrl}
            schoolPhotoUrl={entry.schoolPhotoUrl}
            className={cn(
              compact ? 'h-15 w-15 text-xl md:h-18 md:w-18 md:text-phone-title2' : 'h-16 w-16 text-phone-title3 md:h-18 md:w-18 md:text-phone-title2',
              'scale-100 transition-[opacity,filter,scale] duration-[var(--duration-fast)] ease-[var(--ease-spring)] group-active:scale-[0.96] motion-reduce:transition-none',
              FACE[state],
            )}
          />
        </span>
        <span className="sr-only">{spoken(shownName === entry.name || entry.name.startsWith(shownName) ? entry.name : `${shownName}, ${entry.name}`, word, unsaid)}</span>
        <span aria-hidden="true">{shownName}</span>
        <span aria-hidden="true" className={cn('min-h-4 text-xs font-semibold leading-4', state === 'uncounted' && handlers.plainUncounted ? QUIET_WORD : WORD_TONE[state])}>
          {word}
        </span>
      </Tag>
    </li>
  )
})

interface RowProps extends SeatHandlers {
  entry: AttendanceRollEntry
}

const Row = memo(function Row({ entry: given, ...handlers }: RowProps) {
  const entry = useShownEntry(given, handlers.seats)
  const { state, word, unsaid } = handlers.textOf(entry)
  const disabled = state === 'away'
  const events = useSeatEvents(entry.personId, disabled, handlers)
  const Tag = handlers.still ? 'div' : 'button'
  return (
    <li className="border-b-[0.5px] border-[rgb(var(--separator))] last:border-b-0">
      <Tag
        {...(handlers.still ? {} : { type: 'button' as const, ...events, 'aria-disabled': disabled || undefined })}
        data-mark={state}
        className={cn(
          'flex min-h-15 w-full items-center gap-3 px-4 text-left',
          'focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[rgb(var(--tint))]',
          state === 'here' || state === 'uncounted' || disabled ? 'bg-transparent' : 'bg-[rgb(var(--background-tertiary))]',
        )}
      >
        {entry.rollNumber !== undefined && (
          <span aria-hidden="true" className="w-5.5 text-right text-phone-footnote tabular-nums text-[rgb(var(--text-secondary))]">
            {entry.rollNumber}
          </span>
        )}
        <span data-seat-face className="contents">
          <Avatar
            decorative
            name={entry.name}
            personKind={entry.personKind ?? 'student'}
            personId={entry.personId}
            photoUrl={entry.photoUrl}
            schoolPhotoUrl={entry.schoolPhotoUrl}
            className={cn('h-10 w-10 text-sm', FACE[state])}
          />
        </span>
        <span className="sr-only">{spoken(entry.name, word, unsaid)}</span>
        <span aria-hidden="true" className="min-w-0 flex-1 text-phone-subhead text-[rgb(var(--text-primary))]">
          {entry.name}
        </span>
        <span aria-hidden="true" className={cn('text-phone-footnote font-semibold', state === 'uncounted' && handlers.plainUncounted ? QUIET_WORD : WORD_TONE[state])}>
          {word}
        </span>
      </Tag>
    </li>
  )
})

interface TrayProps {
  entries: readonly AttendanceRollEntry[]
  /** People with no mark, listed apart from those not here. */
  notMarked: readonly AttendanceRollEntry[]
  names: Map<string, string>
  wordFor: (entry: AttendanceRollEntry, state: AttendanceSeatState) => string
  num: Intl.NumberFormat
  flyFrom: React.MutableRefObject<Map<string, Element>>
  onUndo?: (personId: string, event: { detail: number }) => void
  onCameIn?: (personId: string, event: { detail: number }) => void
  /** While saving, the tray stops taking taps like the seats (T-1). */
  inert?: boolean
  t: Translate
  trayHint: boolean
  words?: RollCallProps['trayWords']
}

/** "Not marked" names its students only once this many or fewer are left; until then the count says it. */
const NOT_MARKED_NAMES = 8

function Tray({ entries, notMarked, inert, ...part }: TrayProps) {
  const { t } = part
  const allLate = entries.length > 0 && entries.every((e) => seatStateOf(e) === 'late')
  const split = notMarked.length > 0
  const notHere = <TrayPart id="ef-att-tray" title={part.words?.title ?? (allLate && !split ? t('attendanceRoll.cameInLate') : t('attendanceRoll.notHere'))} entries={entries} {...part} />
  return (
    <section
      aria-labelledby="ef-att-tray"
      inert={inert || undefined}
      className={cn('mb-3 border-b-[0.5px] border-[rgb(var(--separator))]', split && 'flex flex-wrap items-start gap-6')}
    >
      {split ? (
        <>
          {/* With no hint to give (a past day with nothing saved), an empty "Not here" is left out. */}
          {(entries.length > 0 || part.trayHint) && <div>{notHere}</div>}
          <div>
            <TrayPart id="ef-att-tray-unmarked" title={t('attendanceRoll.notMarked')} entries={notMarked} namesUpTo={NOT_MARKED_NAMES} {...part} />
          </div>
        </>
      ) : (
        notHere
      )}
    </section>
  )
}

function TrayPart({
  id,
  title,
  entries,
  names,
  wordFor,
  num,
  flyFrom,
  onUndo,
  onCameIn,
  trayHint,
  words,
  t,
  namesUpTo,
}: Omit<TrayProps, 'notMarked' | 'inert'> & { id: string; title: string; namesUpTo?: number }) {
  const named = namesUpTo === undefined || entries.length <= namesUpTo
  return (
    <>
      <div className="flex items-baseline gap-2 px-1">
        <h2 id={id} className="ef-display m-0 text-lg font-semibold leading-6.5 text-[rgb(var(--text-primary))]">
          {title}
        </h2>
        <span data-tray-count="" className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
          {entries.length ? num.format(entries.length) : t('attendanceRoll.nobodyYet')}
        </span>
      </div>
      {named && <div className="flex min-h-11 flex-wrap items-start gap-x-4 gap-y-3 px-1 pb-3.5 pt-2">
        {entries.length === 0 && trayHint && <p className="m-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{words?.hint ?? t('attendanceRoll.trayHint')}</p>}
        {entries.map((entry) => {
          const state = seatStateOf(entry)
          return (
            <TrayItem
              key={entry.personId}
              entry={entry}
              shownName={words?.fullName ? entry.name : (names.get(entry.personId) ?? entry.firstName)}
              word={words?.word?.(entry) ?? wordFor(entry, state)}
              flyFrom={flyFrom}
              onUndo={onUndo}
              onCameIn={state === 'absent' ? onCameIn : undefined}
              row={words?.fullName}
              t={t}
            />
          )
        })}
      </div>}
    </>
  )
}

const TrayItem = memo(function TrayItem({
  entry,
  shownName,
  word,
  flyFrom,
  onUndo,
  onCameIn,
  row,
  t,
}: {
  row?: boolean
  entry: AttendanceRollEntry
  shownName: string
  word: string
  flyFrom: React.MutableRefObject<Map<string, Element>>
  onUndo?: (personId: string, event: { detail: number }) => void
  onCameIn?: (personId: string, event: { detail: number }) => void
  t: Translate
}) {
  const scope = useRef<HTMLSpanElement>(null)
  const reduced = useReducedMotion()

  useLayoutEffect(() => {
    const seat = flyFrom.current.get(entry.personId)
    flyFrom.current.delete(entry.personId)
    const el = scope.current
    if (!seat || reduced || !el || typeof el.animate !== 'function') return
    // Hidden until the next frame measures the seat and where it landed in one layout, so none is
    // forced in the tap or the commit; then the review's EdForge.fly: one compositor tween of transform and opacity.
    el.style.opacity = '0'
    let flight: Animation | undefined
    const frame = requestAnimationFrame(() => {
      el.style.opacity = ''
      const to = el.getBoundingClientRect()
      const from = seat.getBoundingClientRect()
      if (!to.width || !from.width) return
      flight = el.animate(
        [
          { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`, opacity: 0.6 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: cssMs('--duration-slow', 320), easing: `cubic-bezier(${SPRING.join(', ')})` },
      )
    })
    return () => {
      cancelAnimationFrame(frame)
      flight?.cancel()
      el.style.opacity = ''
    }
  }, [entry.personId, flyFrom, reduced])

  return (
    <div className="flex items-center gap-2 text-sm leading-5">
      {onUndo ? (
        <button
          type="button"
          // Staff attendance draws a face here as a row of school data; Take attendance counts its words (design parity G-10).
          data-item={row ? '' : undefined}
          onClick={(event) => onUndo(entry.personId, event)}
          aria-label={t('attendanceRoll.markHereNamed', { name: entry.name })}
          className="rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--tint))]"
        >
          <span ref={scope} className="block origin-top-left">
            <Avatar
              decorative
              name={entry.name}
              personKind={entry.personKind ?? 'student'}
              personId={entry.personId}
              photoUrl={entry.photoUrl}
              schoolPhotoUrl={entry.schoolPhotoUrl}
              className="h-10 w-10 text-sm"
            />
          </span>
        </button>
      ) : (
        <span ref={scope} className="block origin-top-left">
          <Avatar
            decorative
            name={entry.name}
            personKind={entry.personKind ?? 'student'}
            personId={entry.personId}
            photoUrl={entry.photoUrl}
            schoolPhotoUrl={entry.schoolPhotoUrl}
            className="h-10 w-10 text-sm"
          />
        </span>
      )}
      <div className="text-[rgb(var(--text-primary))]">
        {shownName}
        <small className="block text-xs leading-4 tabular-nums text-[rgb(var(--text-secondary))]">{word}</small>
      </div>
      {onCameIn && (
        <button
          type="button"
          onClick={(event) => onCameIn(entry.personId, event)}
          className="min-h-8 rounded-[var(--radius-md)] bg-[rgb(var(--background-tertiary))] px-3 text-phone-footnote font-semibold text-[rgb(var(--text-primary))] transition-transform duration-[var(--duration-fast)] ease-[var(--ease-spring)] active:scale-[0.96] motion-reduce:transition-none"
        >
          {t('attendanceRoll.cameIn')}
        </button>
      )}
    </div>
  )
})

/** The kit's quiet neutral banner: the saved note (R-13) and the change note (T-4). */
function Banner({ icon, children }: { icon: 'saved' | 'change' | 'offline'; children: ReactNode }) {
  const Icon = icon === 'saved' ? CircleCheck : icon === 'offline' ? WifiOff : PenLine
  return (
    <div className="mb-4 flex items-start gap-3 rounded-[12px] bg-[rgb(var(--background-tertiary))] px-3.5 py-3 text-sm leading-5 text-[rgb(var(--text-primary))]">
      <Icon aria-hidden="true" className="mt-px h-4.5 w-4.5 flex-none text-[rgb(var(--text-secondary))]" />
      <span className="min-w-0 flex-1">{children}</span>
    </div>
  )
}

/** Saved (R-13): who is not here, each with "Add reason"; the quiet note above says what happens next. */
function Reasons({
  entries,
  wordFor,
  note,
  title,
  onAddReason,
  t,
}: {
  entries: readonly AttendanceRollEntry[]
  wordFor: (entry: AttendanceRollEntry, state: AttendanceSeatState) => string
  note?: ReactNode
  title?: ReactNode
  onAddReason?: (personId: string) => void
  t: Translate
}) {
  return (
    <>
      {note && <Banner icon="saved">{note}</Banner>}
      {entries.length > 0 && (
        <section aria-labelledby="ef-att-reasons" className="mb-6 flex flex-col gap-2">
          <h2 id="ef-att-reasons" className="ef-display m-0 px-1 text-lg font-semibold leading-6.5 text-[rgb(var(--text-primary))]">
            {title ?? t('attendanceRoll.addReasonTitle')}
          </h2>
          <div role="list" aria-labelledby="ef-att-reasons" className="flex flex-col overflow-hidden rounded-[12px] bg-[rgb(var(--background-secondary))]">
            {entries.map((entry) => (
              <div key={entry.personId} role="listitem" className="flex min-h-14 items-center gap-3 border-t-[0.5px] border-[rgb(var(--separator))] px-4 py-2 first:border-t-0">
                <Avatar
                  decorative
                  name={entry.name}
                  personKind={entry.personKind ?? 'student'}
                  personId={entry.personId}
                  photoUrl={entry.photoUrl}
                  schoolPhotoUrl={entry.schoolPhotoUrl}
                  className="h-10 w-10 text-sm"
                />
                <span id={`ef-att-reason-${entry.personId}`} className="min-w-0 flex-1">
                  <span className="block text-phone-subhead font-semibold leading-5 text-[rgb(var(--text-primary))]">{entry.name}</span>
                  <span className="block text-phone-footnote leading-4.5 tabular-nums text-[rgb(var(--text-secondary))]">
                    {entry.reason ? `${wordFor(entry, seatStateOf(entry))} · ${entry.reason}` : wordFor(entry, seatStateOf(entry))}
                  </span>
                </span>
                {onAddReason && seatStateOf(entry) !== 'uncounted' && (
                  <button
                    type="button"
                    onClick={() => onAddReason(entry.personId)}
                    aria-describedby={`ef-att-reason-${entry.personId}`}
                    className={cn(
                      'inline-flex min-h-9 flex-none items-center gap-2 rounded-full bg-[rgb(var(--background-tertiary))] pl-3 pr-3.5 text-sm font-medium leading-5.5 text-[rgb(var(--text-primary))]',
                      'transition-colors duration-[var(--duration-fast)] hover:bg-[rgb(var(--tint-soft))] hover:text-[rgb(var(--tint-ink))] motion-reduce:transition-none',
                      'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--tint))]',
                    )}
                  >
                    <PenLine aria-hidden="true" className="h-5 w-5" />
                    {entry.reason ? t('attendanceRoll.changeReason') : t('attendanceRoll.addReason')}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  )
}

/** On touch the bar is the task dock, a sibling of the page rather than part of it. */
/** The kit draws its bar beside the page, not in it: always on touch, and for a safety roll on a desktop too. */
function outsidePage(outside: boolean, bar: ReactNode): ReactNode {
  return outside ? createPortal(bar, document.body) : bar
}

function MarkMenu({
  x,
  y,
  label,
  words,
  current,
  heading,
  onClear,
  onChoose,
  onClose,
}: {
  x: number
  y: number
  label: string
  words: AttendanceMarkWords
  /** The seat's mark, ticked when the menu carries a heading. */
  current: AttendanceSeatState
  heading?: string
  onClear?: () => void
  onChoose: (choice: 'here' | 'absent' | 'late') => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const { t } = useTranslation('common')
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[role^="menuitem"]')?.focus()
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [onClose])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])
    const i = items.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault()
      onClose()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      items[(i + 1) % items.length]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      items[(i - 1 + items.length) % items.length]?.focus()
    }
  }

  const left = typeof window === 'undefined' ? x : Math.min(x, window.innerWidth - 216)
  const top = typeof window === 'undefined' ? y : Math.min(y, window.innerHeight - (heading ? 232 : 160))
  // On the body, as a menu over the page is: the roll's own box must not hold or clip it.
  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      onKeyDown={onKeyDown}
      // allow-presentation-style: the menu opens where the press or the seat is
      style={{ left, top }}
      className="fixed z-50 flex min-w-52 flex-col rounded-[var(--radius-lg)] bg-[rgb(var(--background-elevated))] p-1.5 shadow-[var(--shadow-float)]"
    >
      {heading && <div className="px-3 py-1.5 text-phone-footnote leading-[1.4] text-[rgb(var(--text-secondary))]">{heading}</div>}
      {(
        [
          ['here', words.menuHere],
          ['absent', words.menuAbsent],
          ['late', words.menuLate],
        ] as const
      ).map(([choice, text]) => (
        <button
          key={choice}
          type="button"
          role={heading ? 'menuitemradio' : 'menuitem'}
          aria-checked={heading ? current === choice : undefined}
          onClick={() => onChoose(choice)}
          className={MENU_ITEM}
        >
          {heading && <span className="inline-flex w-4.5">{current === choice && <Check aria-hidden="true" className="h-4 w-4" />}</span>}
          {text}
        </button>
      ))}
      {onClear && (
        <>
          <div role="separator" className="my-1 border-t-[0.5px] border-[rgb(var(--separator))]" />
          <button type="button" role="menuitem" onClick={onClear} className={cn(MENU_ITEM, 'text-[rgb(var(--state-danger-fg))] hover:bg-[rgb(var(--state-danger-bg))] focus-visible:bg-[rgb(var(--state-danger-bg))]')}>
            <span className="inline-flex w-4.5">
              <X aria-hidden="true" className="h-4 w-4" />
            </span>
            {t('attendanceRoll.clearMark')}
          </button>
        </>
      )}
    </div>,
    document.body,
  )
}

const MENU_ITEM =
  'flex min-h-10 items-center gap-2 rounded-[var(--radius-md)] px-3 text-left text-sm leading-[1.55] font-semibold text-[rgb(var(--tint))] touch:min-h-11 touch:text-base touch:leading-[1.4] [&_svg]:h-4.5 [&_svg]:w-4.5 hover:bg-[rgb(var(--tint-soft))] focus-visible:bg-[rgb(var(--tint-soft))] focus-visible:outline-none'
