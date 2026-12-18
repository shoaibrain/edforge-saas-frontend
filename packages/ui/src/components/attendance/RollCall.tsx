/**
 * Attendance by faces (RollCall card RC-1..RC-8): one control for every
 * attendance in EdForge, class, staff, the residence night and the bus trip.
 *
 * Seats sit in the order given (roll order) and never move while marking: a
 * mark changes the seat's ring and word, and the tray at the top keeps the
 * list of who is not here. The consumer owns the marks (`roll`) and gets each
 * change through `onMark`; saving, and any offline queue, stay with the
 * consumer (`pending` reads "Saved on this phone · sends when online").
 */
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type TouchEvent,
} from 'react'
import { useAnimate, useReducedMotion } from 'framer-motion'
import { Trans, useTranslation } from '@edforge/i18n'
import { cn } from '../../utils'
import { Avatar } from '../Avatar'
import { ConfirmSheet } from '../page-kit/ConfirmSheet'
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
  saving?: boolean
  /** The save waits on this device for a connection (FR-2). */
  pending?: boolean
  /** Overrides for the words of each mark. */
  words?: Partial<AttendanceMarkWords>
  /** People on approved leave: not on the roll, named in one line under the grid. */
  onLeave?: readonly AttendanceOnLeave[]
  /** Keeps the Faces / List choice per person. */
  viewerId?: string
  /** Tenant locale for numbers and times. Default: the reader's language. */
  locale?: string
  /** Tenant time zone for "Late · 10:12 AM". */
  timeZone?: string
  /** Replaces the default hint line above the tray (everyday) or the headcount detail (safety). */
  hint?: ReactNode
  /** Groups seats under headings (rooms, stops), keyed by person. */
  groupOf?: (entry: AttendanceRollEntry) => string | undefined
  /** Four smaller seats to a row on a phone, for long grouped rolls (rooms, stops). */
  compact?: boolean
  /** The Faces / List switch (RC-8). @default true */
  viewSwitch?: boolean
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
  saving = false,
  pending = false,
  words: wordsProp,
  onLeave,
  viewerId,
  locale,
  timeZone,
  hint,
  groupOf,
  compact = false,
  viewSwitch = true,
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
  const chooseView = (next: AttendanceView) => {
    setView(next)
    try {
      window.localStorage.setItem(`${VIEW_KEY}:${viewerId ?? 'me'}`, next)
    } catch {
      /* private mode: the choice lasts for this visit */
    }
  }

  const names = useMemo(() => seatNames(roll), [roll])
  const count = useMemo(() => countRoll(roll), [roll])
  const markable = useMemo(() => roll.filter((e) => !e.away), [roll])

  const rollRef = useRef(roll)
  rollRef.current = roll
  const onMarkRef = useRef(onMark)
  onMarkRef.current = onMark
  const nowRef = useRef(now)
  nowRef.current = now

  const flyFrom = useRef(new Map<string, DOMRect>())
  const seatEls = useRef(new Map<string, HTMLElement>())
  const registerSeat = useCallback((personId: string, el: HTMLElement | null) => {
    if (el) seatEls.current.set(personId, el)
    else seatEls.current.delete(personId)
  }, [])

  const mark = useCallback(
    (personId: string, next: AttendanceEventCategoryDescriptor | null) => {
      const entry = rollRef.current.find((e) => e.personId === personId)
      if (!entry || entry.away) return
      const face = seatEls.current.get(personId)?.querySelector('[data-seat-face]')
      if (face && next !== null && next !== 'In Attendance') flyFrom.current.set(personId, face.getBoundingClientRect())
      onMarkRef.current({
        personId,
        attendanceEventCategoryDescriptor: next,
        ...(next === 'Tardy' ? { arrivalTime: entry.arrivalTime ?? nowRef.current().toISOString() } : {}),
      })
    },
    [],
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
  const openMenu = useCallback((personId: string, x: number, y: number) => setMenu({ personId, x, y }), [])

  const [focusId, setFocusId] = useState<string | undefined>(() => markable[0]?.personId)
  useEffect(() => {
    if (!markable.some((e) => e.personId === focusId)) setFocusId(markable[0]?.personId)
  }, [markable, focusId])

  const move = useCallback((personId: string, by: number) => {
    const list = rollRef.current.filter((e) => !e.away)
    const i = list.findIndex((e) => e.personId === personId)
    const next = list[Math.min(list.length - 1, Math.max(0, i + by))]
    if (!next) return
    setFocusId(next.personId)
    seatEls.current.get(next.personId)?.focus()
  }, [])

  const wordFor = useCallback(
    (entry: AttendanceRollEntry, state: AttendanceSeatState): string => {
      if (state === 'away') return entry.away ?? ''
      if (state === 'absent') return words.absent
      if (state === 'late') {
        const at = entry.arrivalTime ? new Date(entry.arrivalTime) : undefined
        return at && !Number.isNaN(at.getTime()) ? t('attendanceRoll.lateAt', { late: words.late, time: time.format(at) }) : words.late
      }
      return ''
    },
    [t, time, words],
  )

  const seatLabel = useCallback(
    (entry: AttendanceRollEntry, state: AttendanceSeatState, word: string) =>
      t('attendanceRoll.seatLabel', {
        name: entry.name,
        mark: word || (state === 'uncounted' ? words.uncounted : words.here),
      }),
    [t, words],
  )

  const seatText = useMemo(() => {
    const cache = new WeakMap<AttendanceRollEntry, { state: AttendanceSeatState; word: string; label: string }>()
    return (entry: AttendanceRollEntry) => {
      let hit = cache.get(entry)
      if (!hit) {
        const state = seatStateOf(entry)
        const word = wordFor(entry, state)
        hit = { state, word, label: seatLabel(entry, state, word) }
        cache.set(entry, hit)
      }
      return hit
    }
  }, [wordFor, seatLabel])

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

  const save = () => {
    if (blocked || saving) return
    if (safety && count.absent > 0) return setConfirmMissing(true)
    onSave()
  }

  const leaveLine = onLeave?.length
    ? t('attendanceRoll.onLeave', {
        names: listFormat(
          lang,
          onLeave.map((p) => (p.until ? t('attendanceRoll.leaveUntil', { name: p.name, until: p.until }) : p.name)),
        ),
      })
    : null

  const n = (v: number) => num.format(v)

  const summary = safety ? (
    count.absent > 0 && !blocked ? (
      <>
        <b className="text-[rgb(var(--text-primary))]">{t('attendanceRoll.missingCount', { n: n(count.absent) })}</b>
        <small className="block text-xs">{pending ? t('attendanceRoll.pending') : t('attendanceRoll.savingAsks')}</small>
      </>
    ) : blocked ? (
      <>
        <b className="text-[rgb(var(--text-primary))]">{t('attendanceRoll.stillToCount', { n: n(count.uncounted) })}</b>
        <small id={reasonId} className="block text-xs">
          {pending ? (
            t('attendanceRoll.pending')
          ) : (
            <>
              {t('attendanceRoll.saveWaits')}
              {' · '}
              <button
                type="button"
                onClick={() => setSeeWho(true)}
                className="font-semibold text-[rgb(var(--tint-ink))] underline-offset-2 hover:underline"
              >
                {t('attendanceRoll.seeWho')}
              </button>
            </>
          )}
        </small>
      </>
    ) : (
      <>
        <b className="text-[rgb(var(--text-primary))]">{t('attendanceRoll.allCounted')}</b>
        <small className="block text-xs">{pending ? t('attendanceRoll.pending') : t('attendanceRoll.readyToSave')}</small>
      </>
    )
  ) : (
    <>
      <span>
        <Trans
          t={t}
          i18nKey="attendanceRoll.summary"
          values={{ here: n(count.here), absent: n(count.absent), late: n(count.late) }}
          components={{ b: <b className="font-semibold tabular-nums text-[rgb(var(--text-primary))]" /> }}
        />
      </span>
      {pending && <small className="block text-xs">{t('attendanceRoll.pending')}</small>}
    </>
  )

  const menuEntry = menu ? roll.find((e) => e.personId === menu.personId) : undefined

  return (
    <div className={cn('relative flex flex-col', className)} data-attendance-kind={kind}>
      {safety ? (
        <div className="mb-3 flex flex-wrap items-end gap-x-3 gap-y-2">
          <p
            className={
              /* allow-arbitrary-spacing: the safety headcount leads at the review's 40px figure (RC-4) */
              'ef-display text-[40px] font-[650] leading-11 tabular-nums text-[rgb(var(--text-primary))]'
            }
          >
            {t('attendanceRoll.headcount', { counted: n(count.here + count.late), total: n(count.total) })}
            <span className="mt-1 block font-sans text-phone-body sm:ml-1.5 sm:mt-0 font-medium leading-6 text-[rgb(var(--text-secondary))] sm:inline">
              {hint ?? t('attendanceRoll.counted')}
            </span>
          </p>
          <span className="flex-1" />
          {viewSwitch && <ViewSwitch view={view} onChange={chooseView} t={t} />}
        </div>
      ) : (
        <>
          <div className="mb-3.5 flex flex-wrap items-center gap-3">
            <span className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{hint ?? t('attendanceRoll.everydayHint')}</span>
            <span className="flex-1" />
            {viewSwitch && <ViewSwitch view={view} onChange={chooseView} t={t} />}
          </div>
          <Tray
            entries={notHere}
            names={names}
            wordFor={wordFor}
            count={n(notHere.length)}
            flyFrom={flyFrom}
            onUndo={(id) => mark(id, 'In Attendance')}
            onCameIn={(id) => mark(id, 'Tardy')}
            t={t}
          />
        </>
      )}

      {groups.map((group) => (
        <section key={group.key} aria-label={group.heading}>
          {group.heading && <h2 className="mb-1.5 mt-4 text-phone-subhead font-semibold text-[rgb(var(--text-secondary))]">{group.heading}</h2>}
          {view === 'faces' ? (
            <ul
              role="list"
              aria-label={label}
              className={cn(
                'm-0 grid list-none gap-2 p-0 md:grid-cols-[repeat(auto-fill,minmax(112px,1fr))]',
                compact ? 'grid-cols-4' : 'grid-cols-[repeat(auto-fill,minmax(100px,1fr))]',
              )}
            >
              {group.entries.map((entry) => {
                const { state, word, label: ariaLabel } = seatText(entry)
                return (
                  <Seat
                    key={entry.personId}
                    entry={entry}
                    state={state}
                    shownName={names.get(entry.personId) ?? entry.firstName}
                    compact={compact}
                    word={word}
                    ariaLabel={ariaLabel}
                    focusable={entry.personId === focusId}
                    register={registerSeat}
                    onTap={tap}
                    onChoose={choose}
                    onMove={move}
                    onFocusSeat={setFocusId}
                    onMenu={openMenu}
                  />
                )
              })}
            </ul>
          ) : (
            <ul role="list" aria-label={label} className="m-0 flex list-none flex-col overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-0">
              {group.entries.map((entry) => {
                const { state, word, label: ariaLabel } = seatText(entry)
                return (
                  <Row
                    key={entry.personId}
                    entry={entry}
                    state={state}
                    word={word}
                    ariaLabel={ariaLabel}
                    focusable={entry.personId === focusId}
                    register={registerSeat}
                    onTap={tap}
                    onChoose={choose}
                    onMove={move}
                    onFocusSeat={setFocusId}
                    onMenu={openMenu}
                  />
                )
              })}
            </ul>
          )}
        </section>
      ))}

      {leaveLine && <p className="px-1 pt-3 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{leaveLine}</p>}

      <div aria-hidden="true" className="h-24" />

      <div
        className={cn(
          'sticky bottom-[calc(12px+var(--content-safe-bottom,0px))] z-20 mx-auto flex w-full items-center gap-2.5 rounded-full p-2',
          'border-[0.5px] border-[var(--glass-edge)] bg-[var(--glass-bg)] shadow-[var(--glass-highlight)] backdrop-blur-[var(--glass-blur)] backdrop-saturate-[1.8]',
          'md:max-w-140 lg:max-w-none lg:rounded-[var(--radius-lg)]',
        )}
      >
        <span aria-live="polite" className={cn('min-w-0 flex-1 pl-2.5 leading-4.5 text-[rgb(var(--text-secondary))]', safety ? 'text-sm' : 'text-phone-footnote')}>
          {summary}
        </span>
        <button
          type="button"
          onClick={save}
          aria-disabled={blocked || saving || undefined}
          aria-describedby={blocked ? reasonId : undefined}
          aria-busy={saving || undefined}
          className={cn(
            'inline-flex min-h-12 flex-none items-center justify-center gap-2 whitespace-nowrap rounded-full px-5.5 text-base font-semibold lg:min-h-11 lg:rounded-[var(--radius-md)]',
            'bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))] transition-transform duration-[var(--duration-fast)] ease-[var(--ease-spring)] active:scale-[0.96] motion-reduce:transition-none',
            'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--tint))]',
            (blocked || saving) && 'cursor-not-allowed opacity-50 active:scale-100',
          )}
        >
          {saveLabel}
        </button>
      </div>

      {menu && menuEntry && (
        <MarkMenu
          x={menu.x}
          y={menu.y}
          label={t('attendanceRoll.marksFor', { name: menuEntry.name })}
          words={words}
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
          title={t('attendanceRoll.confirmMissingTitle', { n: n(count.absent) })}
          body={t('attendanceRoll.confirmMissingBody', {
            names: listFormat(lang, roll.filter((e) => !e.away && seatStateOf(e) === 'absent').map((e) => e.name)),
          })}
          confirmLabel={saveLabel}
          busy={saving}
          onConfirm={() => {
            setConfirmMissing(false)
            onSave()
          }}
          onCancel={() => setConfirmMissing(false)}
        />
      )}
    </div>
  )
}

function listFormat(lang: string, items: string[]): string {
  try {
    return new Intl.ListFormat(lang, { style: 'long', type: 'conjunction' }).format(items)
  } catch {
    return items.join(', ')
  }
}

type Translate = ReturnType<typeof useTranslation>['t']

function ViewSwitch({ view, onChange, t }: { view: AttendanceView; onChange: (v: AttendanceView) => void; t: Translate }) {
  return (
    <div role="group" aria-label={t('attendanceRoll.showAs')} className="inline-flex gap-0.5 rounded-[10px] bg-[rgb(var(--background-tertiary))] p-0.5">
      {(['faces', 'list'] as const).map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={view === v}
          onClick={() => onChange(v)}
          className={cn(
            'h-9 min-w-11 rounded-[var(--radius-sm)] px-2.5 text-sm font-semibold transition-colors duration-[var(--duration-fast)] motion-reduce:transition-none',
            view === v
              ? 'bg-[rgb(var(--background-elevated))] text-[rgb(var(--text-primary))] shadow-[var(--shadow-raised)]'
              : 'text-[rgb(var(--text-secondary))]',
          )}
        >
          {v === 'faces' ? t('attendanceRoll.faces') : t('attendanceRoll.list')}
        </button>
      ))}
    </div>
  )
}

interface SeatHandlers {
  focusable: boolean
  register: (personId: string, el: HTMLElement | null) => void
  onTap: (personId: string) => void
  onChoose: (personId: string, choice: 'here' | 'absent' | 'late') => void
  onMove: (personId: string, by: number) => void
  onFocusSeat: (personId: string) => void
  onMenu: (personId: string, x: number, y: number) => void
}

function useSeatEvents(personId: string, disabled: boolean, h: SeatHandlers) {
  const pressTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const longPressed = useRef(false)
  const ref = useCallback((el: HTMLElement | null) => h.register(personId, el), [h, personId])
  return {
    ref,
    tabIndex: h.focusable ? 0 : -1,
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
  state: AttendanceSeatState
  shownName: string
  word: string
  ariaLabel: string
}

const Seat = memo(function Seat({ entry, state, shownName, word, ariaLabel, compact, ...handlers }: SeatProps) {
  const disabled = state === 'away'
  const events = useSeatEvents(entry.personId, disabled, handlers)
  return (
    <li>
      <button
        type="button"
        {...events}
        aria-label={ariaLabel}
        aria-disabled={disabled || undefined}
        data-mark={state}
        className={cn(
          'group flex w-full flex-col items-center gap-1.5 rounded-[var(--radius-md)] px-1 pb-2.5 pt-2 text-center text-phone-footnote font-medium leading-4.5 [overflow-wrap:anywhere]',
          'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--tint))]',
          disabled ? 'cursor-default text-[rgb(var(--text-secondary))]' : 'cursor-pointer hover:bg-[rgb(var(--background-tertiary))]',
          state === 'uncounted' ? 'text-[rgb(var(--text-secondary))]' : !disabled && 'text-[rgb(var(--text-primary))]',
        )}
      >
        <span data-seat-face className="relative grid place-items-center rounded-full">
          {RING[state] && <span aria-hidden="true" className={cn('pointer-events-none absolute -inset-1 rounded-full', RING[state])} />}
          <Avatar
            decorative
            name={entry.name}
            personKind={entry.personKind ?? 'student'}
            personId={entry.personId}
            photoUrl={entry.photoUrl}
            schoolPhotoUrl={entry.schoolPhotoUrl}
            className={cn(
              compact ? 'h-15 w-15 text-xl md:h-18 md:w-18 md:text-phone-title3' : 'h-16 w-16 text-phone-title3 md:h-18 md:w-18',
              'transition-[opacity,filter,transform] duration-[var(--duration-fast)] ease-[var(--ease-spring)] group-active:scale-[0.96] motion-reduce:transition-none',
              FACE[state],
            )}
          />
        </span>
        <span>{shownName}</span>
        <span className={cn('min-h-4 text-xs font-semibold leading-4', WORD_TONE[state])}>{word}</span>
      </button>
    </li>
  )
})

interface RowProps extends SeatHandlers {
  entry: AttendanceRollEntry
  state: AttendanceSeatState
  word: string
  ariaLabel: string
}

const Row = memo(function Row({ entry, state, word, ariaLabel, ...handlers }: RowProps) {
  const disabled = state === 'away'
  const events = useSeatEvents(entry.personId, disabled, handlers)
  return (
    <li className="border-b-[0.5px] border-[rgb(var(--separator))] last:border-b-0">
      <button
        type="button"
        {...events}
        aria-label={ariaLabel}
        aria-disabled={disabled || undefined}
        data-mark={state}
        className={cn(
          'flex min-h-15 w-full items-center gap-3 px-4 text-left',
          'focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[rgb(var(--tint))]',
          state === 'here' || state === 'uncounted' || disabled ? 'bg-transparent' : 'bg-[rgb(var(--background-tertiary))]',
        )}
      >
        {entry.rollNumber !== undefined && (
          <span className="w-5.5 text-right text-phone-footnote tabular-nums text-[rgb(var(--text-secondary))]">{entry.rollNumber}</span>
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
        <span className="min-w-0 flex-1 text-phone-subhead text-[rgb(var(--text-primary))]">{entry.name}</span>
        <span className={cn('text-phone-footnote font-semibold', WORD_TONE[state])}>{word}</span>
      </button>
    </li>
  )
})

interface TrayProps {
  entries: readonly AttendanceRollEntry[]
  names: Map<string, string>
  wordFor: (entry: AttendanceRollEntry, state: AttendanceSeatState) => string
  count: string
  flyFrom: React.MutableRefObject<Map<string, DOMRect>>
  onUndo: (personId: string) => void
  onCameIn: (personId: string) => void
  t: Translate
}

function Tray({ entries, names, wordFor, count, flyFrom, onUndo, onCameIn, t }: TrayProps) {
  return (
    <section aria-labelledby="ef-att-tray" className="mb-3 border-b-[0.5px] border-[rgb(var(--separator))]">
      <div className="flex items-baseline gap-2 px-1">
        <h2 id="ef-att-tray" className="ef-display m-0 text-lg font-semibold leading-6.5 text-[rgb(var(--text-primary))]">
          {t('attendanceRoll.notHere')}
        </h2>
        <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">{entries.length ? count : t('attendanceRoll.nobodyYet')}</span>
      </div>
      <div className="flex min-h-11 flex-wrap items-start gap-x-4 gap-y-3 px-1 pb-3.5 pt-2">
        {entries.length === 0 && <p className="m-0 text-phone-footnote text-[rgb(var(--text-secondary))]">{t('attendanceRoll.trayHint')}</p>}
        {entries.map((entry) => {
          const state = seatStateOf(entry)
          return (
            <TrayItem
              key={entry.personId}
              entry={entry}
              shownName={names.get(entry.personId) ?? entry.firstName}
              word={wordFor(entry, state)}
              late={state === 'late'}
              flyFrom={flyFrom}
              onUndo={onUndo}
              onCameIn={onCameIn}
              t={t}
            />
          )
        })}
      </div>
    </section>
  )
}

function TrayItem({
  entry,
  shownName,
  word,
  late,
  flyFrom,
  onUndo,
  onCameIn,
  t,
}: {
  entry: AttendanceRollEntry
  shownName: string
  word: string
  late: boolean
  flyFrom: React.MutableRefObject<Map<string, DOMRect>>
  onUndo: (personId: string) => void
  onCameIn: (personId: string) => void
  t: Translate
}) {
  const [scope, animate] = useAnimate<HTMLSpanElement>()
  const reduced = useReducedMotion()

  useLayoutEffect(() => {
    const from = flyFrom.current.get(entry.personId)
    flyFrom.current.delete(entry.personId)
    if (!from || reduced || !scope.current) return
    const to = scope.current.getBoundingClientRect()
    if (!to.width) return
    void animate(
      scope.current,
      {
        transform: [`translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`, 'none'],
        opacity: [0.6, 1],
      },
      { duration: cssMs('--duration-slow', 320) / 1000, ease: SPRING },
    )
  }, [animate, entry.personId, flyFrom, reduced, scope])

  return (
    <div className="flex items-center gap-2 text-sm leading-5">
      <button
        type="button"
        onClick={() => onUndo(entry.personId)}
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
      <div className="text-[rgb(var(--text-primary))]">
        {shownName}
        <small className="block text-xs leading-4 tabular-nums text-[rgb(var(--text-secondary))]">{word}</small>
      </div>
      {!late && (
        <button
          type="button"
          onClick={() => onCameIn(entry.personId)}
          className="min-h-8 rounded-[var(--radius-md)] bg-[rgb(var(--background-tertiary))] px-3 text-phone-footnote font-semibold text-[rgb(var(--text-primary))] transition-transform duration-[var(--duration-fast)] ease-[var(--ease-spring)] active:scale-[0.96] motion-reduce:transition-none"
        >
          {t('attendanceRoll.cameIn')}
        </button>
      )}
    </div>
  )
}

function MarkMenu({
  x,
  y,
  label,
  words,
  onChoose,
  onClose,
}: {
  x: number
  y: number
  label: string
  words: AttendanceMarkWords
  onChoose: (choice: 'here' | 'absent' | 'late') => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [onClose])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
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

  const left = typeof window === 'undefined' ? x : Math.min(x, window.innerWidth - 176)
  const top = typeof window === 'undefined' ? y : Math.min(y, window.innerHeight - 160)
  return (
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      onKeyDown={onKeyDown}
      // allow-presentation-style: the menu opens where the press or the seat is
      style={{ left, top }}
      className="fixed z-50 flex min-w-40 flex-col rounded-[var(--radius-lg)] bg-[rgb(var(--background-elevated))] p-1.5 shadow-[var(--shadow-float)]"
    >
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
          role="menuitem"
          onClick={() => onChoose(choice)}
          className="flex min-h-10 items-center rounded-[var(--radius-md)] px-3 text-left text-sm font-semibold text-[rgb(var(--tint-ink))] hover:bg-[rgb(var(--tint-soft))] focus-visible:bg-[rgb(var(--tint-soft))] focus-visible:outline-none"
        >
          {text}
        </button>
      ))}
    </div>
  )
}
