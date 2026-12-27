/**
 * The Live layout (people/transport/driver-trip, people/transport/parent-bus):
 * one thing that is moving, said in one big line, with the stops it passes
 * as a line of named dots rather than a map.
 *
 * - `LiveSign`: the driver's dark sign, like a navigation app: the next stop
 *   as one huge word, its distance and time, the two stops after it in grey.
 * - `LiveActions`: the two large buttons a moving driver may still press.
 * - `LiveHeadline`: the minutes to your stop as the big word, the line under
 *   it, how fresh it is; greyed when the signal is lost.
 * - `LiveStops`: the stop line: passed stops filled, the bus between two
 *   stops, your stop ringed, the rest hollow.
 * - `LiveCrew`, `LiveDay`, `LiveLockScreen`, `LiveTrack`, `LiveSwitch`,
 *   `LiveSection`, `LiveCard`, `LiveSplit` and the loading frame.
 *
 * Desktop and iPad put the main column beside the side column (7fr 5fr); a
 * phone stacks them, and a driver's phone shows the sign alone.
 */
import { useId, type ReactNode } from 'react'
import { AlertCircle, Bus, ChevronRight, Lock, WifiOff } from 'lucide-react'
import { cn, focusRing, focusRingInset } from '../../../utils'
import { useIsPhone } from '../../../hooks/useBreakpoint'
import { Avatar } from '../../Avatar'
import { stateButton } from '../../states/state-button'

export interface LiveFace {
  id: string
  name: string
  photoUrl?: string | null
  schoolPhotoUrl?: string | null
}

const secondary = 'text-[rgb(var(--text-secondary))]'

function Face({ face, className }: { face: LiveFace; className?: string }) {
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

export interface LiveSplitProps {
  main: ReactNode
  side?: ReactNode
  /** A driver's phone shows the sign alone: leave the side out there. @default true */
  sideOnPhone?: boolean
  className?: string
}

export function LiveSplit({ main, side, sideOnPhone = true, className }: LiveSplitProps) {
  const phone = useIsPhone()
  if (phone) {
    return (
      <div className={className}>
        {main}
        {sideOnPhone && side}
      </div>
    )
  }
  return (
    <div className={cn('grid grid-cols-[7fr_5fr] items-start gap-6', className)}>
      <div className="min-w-0">{main}</div>
      <div className="min-w-0">{side}</div>
    </div>
  )
}

export interface LiveSectionProps {
  title: ReactNode
  /** Quiet words at the end of the heading ("12 min late"). */
  end?: ReactNode
  /** The quiet line under the section ("Times are learned from your last ten trips…"). */
  footnote?: ReactNode
  children: ReactNode
  className?: string
}

export function LiveSection({ title, end, footnote, children, className }: LiveSectionProps) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={cn('mb-6', className)}>
      <div className="mx-1 mb-2 flex items-baseline gap-2">
        <h2 id={id} className="ef-display m-0 flex-1 text-lg leading-6.5 font-semibold">
          {title}
        </h2>
        {end && <span className={cn('text-sm', secondary)}>{end}</span>}
      </div>
      {children}
      {footnote && <p className="m-0 mx-4 mt-1.5 text-xs leading-4 text-[rgb(var(--text-tertiary))]">{footnote}</p>}
    </section>
  )
}

/** The white card a parent's headline and stop line sit in on iPad and desktop. */
export function LiveCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] px-6 pt-5 pb-3', className)}>{children}</div>
}

/* ---------- a line over the page ---------- */

/** The quiet banner over the sign: the signal went, location isn't sending, or a stand-in's note. */
export function LiveNotice({ children, tone = 'offline', icon, className }: { children: ReactNode; tone?: 'offline' | 'error' | 'note'; icon?: ReactNode; className?: string }) {
  const glyph = icon ?? (tone === 'error' ? <AlertCircle aria-hidden="true" /> : <WifiOff aria-hidden="true" />)
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'mb-4 flex items-center gap-2.5 rounded-[var(--radius-md)] bg-[rgb(var(--background-tertiary))] px-3.5 py-2.5 text-sm leading-5 text-[rgb(var(--text-primary))] [&_svg]:h-5 [&_svg]:w-5 [&_svg]:flex-none',
        className,
      )}
    >
      <span className={secondary}>{glyph}</span>
      <span>{children}</span>
    </div>
  )
}

/* ---------- the driver's sign ---------- */

export interface LiveSignProps {
  /** "Next stop", "Stopped · Walter is boarding". */
  kicker?: ReactNode
  /** The one huge word: "Mill Creek plaza". */
  title: ReactNode
  /** "1.3 mi · about 8:24 AM". */
  meta?: ReactNode
  /** The stops after it, in grey: "Then Cedar, 8:33 AM". */
  then?: readonly ReactNode[]
  /** The line at the foot: why touch is off, or that the bus is stopped. */
  note?: { text: ReactNode; icon?: ReactNode }
  /** A stand-in's photo of the stop, under the meta. */
  picture?: { src: string; alt: string }
  /** A stand-in's landmark line, under the photo. */
  children?: ReactNode
  className?: string
}

/** The dark sign: always dark (`ef-look-dark`), read at dawn at a glance. */
export function LiveSign({ kicker, title, meta, then, note, picture, children, className }: LiveSignProps) {
  return (
    <div
      aria-live="polite"
      className={cn('ef-look-dark rounded-[var(--radius-lg)] bg-[rgb(var(--background-primary))] px-5 py-6 text-[rgb(var(--text-primary))]', className)}
    >
      {kicker && <div className={cn('text-phone-subhead leading-5.5', secondary)}>{kicker}</div>}
      {/* allow-arbitrary-spacing: the drive sign's 44px stop name (driver-trip sign); the type scale has no 44 */}
      <div className="mt-1 mb-1.5 text-[2.75rem] leading-12.5 font-bold tracking-[-.015em]">{title}</div>
      {meta && <div className="text-phone-title3 leading-7 tabular-nums">{meta}</div>}
      {picture && (
        <img src={picture.src} alt={picture.alt} className="mt-3.5 block h-37.5 w-full rounded-[var(--radius-md)] bg-[rgb(var(--background-tertiary))] object-cover" />
      )}
      {children}
      {then && then.length > 0 && (
        <div className={cn('mt-4.5 border-t border-[rgb(var(--separator))] pt-3.5 text-phone-body leading-7', secondary)}>
          {then.map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>
      )}
      {note && (
        <div className={cn('mt-4.5 flex items-center gap-2 text-phone-subhead leading-5.5', secondary)}>
          <span className="flex-none [&_svg]:h-4.5 [&_svg]:w-4.5">{note.icon ?? <Lock aria-hidden="true" />}</span>
          {note.text}
        </div>
      )}
    </div>
  )
}

/** A big button: it does `onPress`, or calls `href` (a `tel:` link) and runs `onPress` with the call. */
export interface LiveAction {
  label: string
  icon?: ReactNode
  onPress?: () => void
  href?: string
  disabled?: boolean
}

export interface LiveActionsProps {
  /** The quiet one ("Delay"). Without it, the filled one takes the row. */
  quiet?: LiveAction
  /** The filled one ("Help"). */
  main: LiveAction
  className?: string
}

function BigAction({ action, look }: { action: LiveAction; look: string }) {
  const big = 'touch min-h-18 rounded-[var(--radius-lg)] text-xl leading-[1.1] [&_svg]:h-5 [&_svg]:w-5'
  if (action.href && !action.disabled) {
    return (
      <a href={action.href} className={cn(look, big, 'no-underline')} onClick={action.onPress}>
        {action.icon}
        {action.label}
      </a>
    )
  }
  return (
    <button type="button" className={cn(look, big)} onClick={action.onPress} disabled={action.disabled}>
      {action.icon}
      {action.label}
    </button>
  )
}

/** Two 72px buttons side by side: the only things a moving driver can press. */
export function LiveActions({ quiet, main, className }: LiveActionsProps) {
  return (
    <div className={cn('mt-4 grid gap-3', quiet ? 'grid-cols-2' : 'grid-cols-1', className)}>
      {quiet && <BigAction action={quiet} look={stateButton.plain} />}
      <BigAction action={main} look={stateButton.filled} />
    </div>
  )
}

/* ---------- the headline ---------- */

export interface LiveHeadlineProps {
  /** "About 8 minutes", "On the bus", "Ethan is with Maya". */
  big: ReactNode
  /** "Bus 2 reaches Mill Creek plaza at 8:12 AM". */
  line?: ReactNode
  /** How fresh it is: "As of 8:04 AM". Left out when the page says it another way. */
  fresh?: ReactNode
  /** The signal is lost: the big word greys, never a frozen bus pretending to be live. */
  stale?: boolean
  className?: string
}

export function LiveHeadline({ big, line, fresh, stale = false, className }: LiveHeadlineProps) {
  return (
    <div className={cn('mt-1 mb-4', className)}>
      {/* allow-arbitrary-spacing: the bus page's 34px big word (parent-bus .bigword); the type scale has no 34 */}
      <div className={cn('ef-display text-[2.125rem] leading-10 font-[650] tracking-[-.01em]', stale && 'text-[rgb(var(--text-tertiary))]')}>{big}</div>
      {line && <p className="m-0 mt-1 text-base leading-5.5 text-[rgb(var(--text-primary))]">{line}</p>}
      {fresh && <p className="ef-fresh mt-3.25">{fresh}</p>}
    </div>
  )
}

/* ---------- the stop line ---------- */

export interface LiveStop {
  key: string
  name: ReactNode
  time?: string
  /** `done` passed, `bus` where the bus is now, `mine` your stop (ringed), `next` still to come. */
  state: 'done' | 'bus' | 'mine' | 'next'
}

export interface LiveStopsProps {
  stops: readonly LiveStop[]
  /** "Stops of the morning trip". */
  label: string
  /** On its own white card (the driver's side column). */
  card?: boolean
  className?: string
}

export function LiveStops({ stops, label, card = false, className }: LiveStopsProps) {
  return (
    <ol
      aria-label={label}
      className={cn('m-0 list-none p-0', card && 'rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] px-4 py-2', className)}
    >
      {stops.map((s, i) => (
        <li
          key={s.key}
          className={cn(
            'relative grid min-h-11 grid-cols-[22px_1fr_auto] items-center gap-x-3',
            'before:absolute before:left-2.5 before:w-0.5 before:bg-[rgb(var(--separator))]',
            i === 0 ? 'before:top-1/2' : 'before:top-0',
            i === stops.length - 1 ? 'before:bottom-1/2' : 'before:bottom-0',
          )}
        >
          <Dot state={s.state} card={card} />
          <span
            className={cn(
              s.state === 'bus' ? cn('text-sm', secondary) : 'text-phone-subhead leading-5.5',
              s.state === 'done' && secondary,
              s.state === 'mine' && 'font-semibold',
            )}
          >
            {s.name}
          </span>
          <em className={cn('text-sm not-italic tabular-nums', s.state === 'mine' ? 'font-semibold text-[rgb(var(--text-primary))]' : secondary)}>
            {s.time}
          </em>
        </li>
      ))}
    </ol>
  )
}

function Dot({ state, card }: { state: LiveStop['state']; card: boolean }) {
  const ground = card ? 'bg-[rgb(var(--background-secondary))]' : 'bg-[rgb(var(--background-primary))]'
  if (state === 'bus') {
    return (
      <i
        className={cn(
          'z-1 -ml-0.5 grid h-6.5 w-6.5 place-items-center rounded-full bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]',
          card ? 'shadow-[0_0_0_3px_rgb(var(--background-secondary))]' : 'shadow-[0_0_0_3px_rgb(var(--background-primary))]',
        )}
      >
        <Bus aria-hidden="true" className="h-3.5 w-3.5" />
      </i>
    )
  }
  if (state === 'done') return <i className="z-1 ml-1.25 h-3 w-3 rounded-full bg-[rgb(var(--text-secondary))]" />
  if (state === 'mine') return <i className={cn('z-1 ml-0.75 h-4 w-4 rounded-full shadow-[inset_0_0_0_2.5px_rgb(var(--text-primary))]', ground)} />
  return <i className={cn('z-1 ml-1.25 h-3 w-3 rounded-full shadow-[inset_0_0_0_2px_rgb(var(--text-tertiary))]', ground)} />
}

/* ---------- the crew, the day, the lock screen ---------- */

export interface LiveCrewProps {
  faces: readonly LiveFace[]
  /** "Robert drives, Walter helps". */
  title: ReactNode
  /** The plate, boxed: "SBX 4417". */
  plate?: string
  /** After the plate: "yellow bus". */
  rest?: ReactNode
  className?: string
}

export function LiveCrew({ faces, title, plate, rest, className }: LiveCrewProps) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      {faces.length > 0 && (
        <span className="ms-1.5 flex flex-none">
          {faces.map((f) => (
            <Face key={f.id} face={f} className="ms-0.75 h-10 w-10 text-sm" />
          ))}
        </span>
      )}
      <span className="min-w-0">
        <b className="block text-base font-semibold">{title}</b>
        {(plate || rest) && (
          <span className={cn('text-sm', secondary)}>
            {plate && (
              <span className="inline-block rounded-[var(--radius-xs)] px-2 py-0.5 text-sm font-semibold tracking-[.02em] text-[rgb(var(--text-primary))] tabular-nums shadow-[inset_0_0_0_1.5px_rgb(var(--text-primary))]">
                {plate}
              </span>
            )}
            {rest && <> {rest}</>}
          </span>
        )}
      </span>
    </div>
  )
}

export interface LiveMoment {
  key: string
  /** "8:12 AM". */
  time: string
  /** "Got on Bus 2 at Mill Creek plaza". */
  title: ReactNode
  /** "Seen by Walter". */
  detail?: ReactNode
  /** The person who saw it; else a glyph. */
  face?: LiveFace
  icon?: ReactNode
}

/** The receipts of the day: each moment with its time and who saw it. */
export function LiveDay({ moments, label, className }: { moments: readonly LiveMoment[]; label: string; className?: string }) {
  return (
    <ol aria-label={label} className={cn('relative m-0 list-none py-1 ps-0', className)}>
      {moments.map((m, i) => (
        <li
          key={m.key}
          className={cn(
            'relative grid grid-cols-[76px_32px_1fr] items-start gap-x-2.5 pb-4.5',
            i < moments.length - 1 && 'before:absolute before:top-7.5 before:bottom-0 before:left-25.25 before:w-0.5 before:bg-[rgb(var(--separator))]',
          )}
        >
          <span className={cn('pt-1.5 text-right text-phone-footnote tabular-nums', secondary)}>{m.time}</span>
          {m.face ? (
            <Face face={m.face} className="h-8 w-8 text-2xs" />
          ) : (
            <span className={cn('grid h-8 w-8 place-items-center rounded-full bg-[rgb(var(--background-tertiary))] [&_svg]:h-4 [&_svg]:w-4', secondary)}>{m.icon}</span>
          )}
          <span className="flex min-w-0 flex-col pt-1">
            <b className="text-phone-subhead leading-5.25 font-semibold">{m.title}</b>
            {m.detail && <small className={cn('text-phone-footnote leading-4.5', secondary)}>{m.detail}</small>}
          </span>
        </li>
      ))}
    </ol>
  )
}

export interface LiveTrackProps {
  /** How many stops. */
  count: number
  /** Where the bus is: an index, .5 between two stops. Past the last: done. */
  at: number
  /** Your stop's index. */
  mine?: number
  label?: string
  className?: string
}

/** The stop line laid flat, as the lock screen draws it. */
export function LiveTrack({ count, at, mine, label, className }: LiveTrackProps) {
  const left = (i: number) => `${6 + (i * 88) / (count - 1)}%`
  const done = at >= count - 1
  return (
    <div
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn(
        'relative flex h-8.5 min-w-35 items-center before:absolute before:top-1/2 before:right-1.5 before:left-1.5 before:h-0.5 before:bg-[rgb(var(--separator))]',
        className,
      )}
    >
      <span className="absolute top-1/2 left-1.5 -mt-px h-0.5 bg-[rgb(var(--text-secondary))]" style={{ width: `${(Math.min(at, count - 1) * 88) / (count - 1)}%` }} />
      {Array.from({ length: count }, (_, i) => (
        <i
          key={i}
          className={cn(
            'absolute top-1/2 rounded-full',
            i === mine
              ? '-mt-2 -ml-2 h-4 w-4 bg-[rgb(var(--background-secondary))] shadow-[inset_0_0_0_3px_rgb(var(--text-primary))]'
              : i <= at
                ? '-mt-1.5 -ml-1.5 h-3 w-3 bg-[rgb(var(--text-secondary))]'
                : '-mt-1.5 -ml-1.5 h-3 w-3 bg-[rgb(var(--background-secondary))] shadow-[inset_0_0_0_2px_rgb(var(--text-tertiary))]',
          )}
          style={{ left: left(i) }}
        />
      ))}
      {!done && at >= 0 && (
        <b
          className="absolute top-1/2 -mt-3.75 -ml-3.75 grid h-7.5 w-7.5 place-items-center rounded-full bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))] shadow-[0_0_0_3px_rgb(var(--background-secondary))]"
          style={{ left: left(at) }}
        >
          <Bus aria-hidden="true" className="h-4 w-4" />
        </b>
      )}
    </div>
  )
}

export interface LiveLockScreenProps {
  /** "EdForge · Bus 2". */
  app: ReactNode
  /** The corner: the child's name or the time. */
  corner?: ReactNode
  /** "8 min to Mill Creek plaza". */
  title: ReactNode
  /** "8:12". */
  time?: ReactNode
  track?: LiveTrackProps
  className?: string
}

/** What the lock screen shows (a picture of it, so screen readers skip it). */
export function LiveLockScreen({ app, corner, title, time, track, className }: LiveLockScreenProps) {
  return (
    <div aria-hidden="true" className={cn('rounded-[22px] bg-[rgb(var(--background-secondary))] px-4 py-3.5 shadow-[0_1px_0_rgb(var(--separator))]', className)}>
      <div className={cn('flex justify-between text-phone-footnote', secondary)}>
        <span>{app}</span>
        {corner && <span>{corner}</span>}
      </div>
      <div className="mt-0.5 mb-1.5 flex items-baseline justify-between">
        <b className="text-xl">{title}</b>
        {time && <span className={cn('text-sm', secondary)}>{time}</span>}
      </div>
      {track && <LiveTrack {...track} />}
    </div>
  )
}

export interface LiveSwitchProps {
  label: string
  options: readonly { key: string; face: LiveFace; label: string }[]
  value: string
  onChange: (key: string) => void
  className?: string
}

/** Two children on different buses: switch by face at the top. */
export function LiveSwitch({ label, options, value, onChange, className }: LiveSwitchProps) {
  return (
    <div role="group" aria-label={label} className={cn('mb-3.5 flex gap-2.5', className)}>
      {options.map((o) => {
        const on = o.key === value
        return (
          <button
            key={o.key}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.key)}
            className={cn(
              'flex items-center gap-2 rounded-full border-0 py-1 ps-1 pe-3 text-phone-subhead',
              on ? 'bg-[rgb(var(--tint-soft))] font-semibold text-[rgb(var(--tint-ink))]' : 'bg-[rgb(var(--background-secondary))] text-inherit',
              focusRing,
            )}
          >
            <Face face={o.face} className="h-8 w-8 text-2xs" />
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/* ---------- what a parent can do ---------- */

export interface LiveLink {
  key: string
  icon: ReactNode
  /** "Not riding". */
  title: ReactNode
  /** "This morning, this afternoon, or some days". */
  sub?: ReactNode
  href?: string
  onPress?: () => void
}

/** The rows under the stop line: a 32px tile, the job and one line, a chevron. */
export function LiveLinks({ links, footnote, className }: { links: readonly LiveLink[]; footnote?: ReactNode; className?: string }) {
  return (
    <section className={cn('mb-6', className)}>
      <div className="overflow-hidden rounded-[var(--radius-md)] bg-[rgb(var(--background-secondary))]">
        {links.map((l) => {
          const body = (
            <>
              <span className={cn('grid h-8 w-8 flex-none place-items-center rounded-[var(--radius-sm)] bg-[rgb(var(--background-tertiary))] [&_svg]:h-5 [&_svg]:w-5', secondary)}>{l.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-base leading-5.5 font-medium">{l.title}</span>
                {l.sub && <span className={cn('block text-phone-footnote leading-4.5', secondary)}>{l.sub}</span>}
              </span>
              <ChevronRight aria-hidden="true" className="h-5 w-5 flex-none text-[rgb(var(--text-tertiary))]" />
            </>
          )
          const row = cn(
            'flex min-h-12 w-full items-center gap-3 border-0 bg-transparent px-4 py-2 text-left text-inherit no-underline hover:bg-[rgb(var(--background-tertiary)/0.5)] active:bg-[rgb(var(--background-tertiary))]',
            focusRingInset,
          )
          return l.href ? (
            <a key={l.key} href={l.href} onClick={l.onPress} className={row}>
              {body}
            </a>
          ) : (
            <button key={l.key} type="button" onClick={l.onPress} className={cn(row, 'font-[inherit]')}>
              {body}
            </button>
          )
        })}
      </div>
      {footnote && <p className="m-0 mx-4 mt-1.5 text-xs leading-4">{footnote}</p>}
    </section>
  )
}

/* ---------- loading ---------- */

const bone = 'block rounded-[6px] bg-[rgb(var(--background-tertiary))]'

/** The page while it loads: a block for the headline, then rows. */
export function LiveSkeleton({ rows = 5, className }: { rows?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn('overflow-hidden rounded-[var(--radius-md)] bg-[rgb(var(--background-secondary))]', className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex min-h-14 items-center gap-3 px-4 py-2">
          <span className="h-10 w-10 flex-none rounded-full bg-[rgb(var(--background-tertiary))]" />
          <span className="flex-1">
            <span className={cn(bone, 'h-3.5 w-24')} />
            <span className={cn(bone, 'mt-2 h-3 w-16')} />
          </span>
        </div>
      ))}
    </div>
  )
}
