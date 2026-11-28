/**
 * A band's action button (canvas `fx-btn`): a soft crayon pill with an ink
 * icon tile, or the primary action. A link when `href` is set.
 */
import type { ReactNode } from 'react'
import { cn, focusRing } from '../../utils'
import type { PulseTone } from './Pulse'

export type BandActionTone = PulseTone | 'primary'

const BODY: Record<BandActionTone, string> = {
  blue: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  violet: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
  orange: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]',
  teal: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  gold: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
  red: 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]',
  primary: 'bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))]',
}

const TILE: Record<BandActionTone, string> = {
  blue: 'bg-[rgb(var(--crayon-blue-ink))] text-[rgb(var(--crayon-blue-soft))]',
  violet: 'bg-[rgb(var(--crayon-violet-ink))] text-[rgb(var(--crayon-violet-soft))]',
  orange: 'bg-[rgb(var(--crayon-orange-ink))] text-[rgb(var(--crayon-orange-soft))]',
  teal: 'bg-[rgb(var(--crayon-teal-ink))] text-[rgb(var(--crayon-teal-soft))]',
  gold: 'bg-[rgb(var(--crayon-gold-ink))] text-[rgb(var(--crayon-gold-soft))]',
  red: 'bg-[rgb(var(--crayon-red-ink))] text-[rgb(var(--crayon-red-soft))]',
  primary: 'bg-[rgb(var(--action-primary-fg)/0.18)]',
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
  'aria-describedby'?: string
}

export function BandAction({ tone, icon, children, href, onClick, busy, disabled, className, ...rest }: BandActionProps) {
  const cls = cn(
    'inline-flex h-10 items-center gap-2 rounded-xl pl-1.5 pr-3.5 text-sm font-semibold no-underline disabled:cursor-not-allowed disabled:opacity-50',
    focusRing,
    BODY[tone],
    !icon && 'pl-3.5',
    className,
  )
  const body = (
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
