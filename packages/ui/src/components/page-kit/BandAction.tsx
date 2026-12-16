/**
 * A band's action button (canvas `fx-btn`, round 4 `.act`): a soft pill with
 * an ink icon tile, or the primary action. A link when `href` is set.
 *
 * Round 4 adds the page head's tones: `tint` (Import, Reports), `neutral`
 * (More on a tablet), and `shape="round"`: the phone's 44 px circle that shows
 * only the icon and keeps the words as its name.
 *
 * Design pass 2 (owner call, 2026-12-16): one filled button per head. As a
 * pill, only `primary` is filled; every other tone is words in the tint with a
 * bare icon, no fill and no icon tile, so the one action that matters reads
 * first. The round phone circle keeps its fill: it needs a surface to be seen.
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

/** A pill that is not the head's one primary action: words in the tint, no fill. */
const PLAIN = 'bg-transparent text-[rgb(var(--tint-ink))] hover:bg-[rgb(var(--tint-soft)/0.6)]'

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
    round ? 'h-11 w-11 shrink-0 justify-center rounded-full' : 'h-10 gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-sm font-semibold',
    focusRing,
    round || tone === 'primary' ? BODY[tone] : PLAIN,
    className,
  )
  const body = round ? (
    <>
      <span aria-hidden="true">{icon}</span>
      <span className="sr-only">{children}</span>
    </>
  ) : (
    <>
      {icon && <span className="inline-flex" aria-hidden="true">{icon}</span>}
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
