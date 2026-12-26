/**
 * A band's action button (canvas `fx-btn`, round 4 `.act`): a soft pill with
 * an ink icon tile, or the primary action. A link when `href` is set.
 *
 * Round 4 adds the page head's tones: `tint` (Import, Reports), `neutral`
 * (More on a tablet), and `shape="round"`: the phone's 44 px circle that shows
 * only the icon and keeps the words as its name.
 */
import type { ReactNode } from 'react'
import { cn, focusRing } from '../../utils'
import type { PulseTone } from './Pulse'

export type BandActionTone = PulseTone | 'primary' | 'tint' | 'neutral'

const BODY: Record<BandActionTone, string> = {
  blue: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  violet: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
  orange: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]',
  teal: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  gold: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
  red: 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]',
  primary: 'bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))]',
  tint: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  neutral: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]',
}

const TILE: Record<BandActionTone, string> = {
  blue: 'bg-[rgb(var(--crayon-blue-ink))] text-[rgb(var(--crayon-blue-soft))]',
  violet: 'bg-[rgb(var(--crayon-violet-ink))] text-[rgb(var(--crayon-violet-soft))]',
  orange: 'bg-[rgb(var(--crayon-orange-ink))] text-[rgb(var(--crayon-orange-soft))]',
  teal: 'bg-[rgb(var(--crayon-teal-ink))] text-[rgb(var(--crayon-teal-soft))]',
  gold: 'bg-[rgb(var(--crayon-gold-ink))] text-[rgb(var(--crayon-gold-soft))]',
  red: 'bg-[rgb(var(--crayon-red-ink))] text-[rgb(var(--crayon-red-soft))]',
  primary: 'bg-[rgb(var(--action-primary-fg)/0.18)]',
  tint: 'bg-[rgb(var(--tint))] text-[rgb(var(--action-primary-fg))]',
  neutral: 'bg-[rgb(var(--text-secondary))] text-[rgb(var(--background-primary))]',
}

export interface BandActionProps {
  tone: BandActionTone
  icon?: ReactNode
  children: ReactNode
  href?: string
  onClick?: () => void
  busy?: boolean
  disabled?: boolean
  className?: string
  /** `round`: a 44 px circle with the icon alone; `children` become its accessible name. */
  shape?: 'pill' | 'round'
  'aria-describedby'?: string
}

export function BandAction({ tone, icon, children, href, onClick, busy, disabled, className, shape = 'pill', ...rest }: BandActionProps) {
  const round = shape === 'round' && !!icon
  const cls = cn(
    'inline-flex items-center no-underline disabled:cursor-not-allowed disabled:opacity-50',
    // A caller's bare icon is the drawn 20px, not the icon set's own 24.
    '[&_svg:not([class*=h-]):not([class*=size-])]:size-5',
    round ? 'h-11 w-11 shrink-0 justify-center rounded-full' : 'h-10 gap-2 whitespace-nowrap rounded-xl pl-1.5 pr-3.5 text-sm font-semibold',
    focusRing,
    BODY[tone],
    !icon && 'pl-3.5',
    className,
  )
  const body = round ? (
    <>
      <span aria-hidden="true">{icon}</span>
      <span className="sr-only">{children}</span>
    </>
  ) : (
    <>
      {icon && <span className={cn('grid h-7 w-7 place-items-center rounded-lg', TILE[tone])} aria-hidden="true">{icon}</span>}
      {children}
    </>
  )
  if (href && !disabled) {
    return (
      <a className={cls} href={href} onClick={onClick ? (e) => { e.preventDefault(); onClick() } : undefined} aria-describedby={rest['aria-describedby']}>
        {body}
      </a>
    )
  }
  return (
    <button type="button" className={cls} onClick={onClick} disabled={disabled || busy} aria-busy={busy || undefined} aria-describedby={rest['aria-describedby']}>
      {body}
    </button>
  )
}
