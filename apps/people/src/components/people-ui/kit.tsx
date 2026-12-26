/**
 * The People page kit, as on the approved canvas: band heads with tile
 * buttons, legends under bars, carded sections with a header row, the
 * "What happens" list and the selection dock.
 */
import type { ReactNode } from 'react'
import { Check, X, AlertTriangle } from 'lucide-react'
import { StackBar, cn, type StackPart } from '@edforge/ui'
import { SOFT, type Tone } from './tones'

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] focus-visible:ring-offset-1'

/**
 * A page action as the kit's bar button: a pill with the icon inline, no icon
 * tile (DL: no icon-in-tile). `solid` is the page's one primary action.
 */
export function TileButton({ icon, children, onClick, solid = false, tinted = false, href, disabled }: {
  icon: ReactNode
  children: ReactNode
  onClick?: () => void
  solid?: boolean
  /** A filled button stepped down beside the page's one filled button. */
  tinted?: boolean
  href?: string
  disabled?: boolean
}) {
  const cls = cn(
    'ef-press inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-semibold leading-5.5 disabled:opacity-50 max-lg:h-11 touch:rounded-full [&_svg]:h-5 [&_svg]:w-5 [&_svg]:flex-none',
    solid ? 'bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))] hover:bg-[rgb(var(--tint-pressed))]' : tinted ? 'touch:rounded-xl touch:text-base bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]' : 'touch:text-base text-[rgb(var(--tint))] hover:bg-[rgb(var(--tint-soft))] hover:text-[rgb(var(--tint-ink))]',
    FOCUS,
  )
  const glyph = <span className="contents" aria-hidden="true">{icon}</span>
  if (href) return <a className={cls} href={href}>{glyph}{children}</a>
  return <button type="button" className={cls} onClick={onClick} disabled={disabled}>{glyph}{children}</button>
}

/** A share bar of chart series (`SERIES_FILL`, People's own data), named for screen readers. */
export function SeriesBar({ parts, label }: { parts: ReadonlyArray<{ value: number; fill: string }>; label: string }) {
  return (
    <span {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]">
      {parts.filter((p) => p.value > 0).map((p, i) => <span key={i} className={cn('block h-full', p.fill)} style={{ flexGrow: p.value, flexBasis: 0 }} />)}
    </span>
  )
}

type LegendItem = { label: ReactNode; count?: ReactNode } & ({ tone: StackPart['tone']; fill?: never } | { fill: string; tone?: never })

/**
 * The key under a bar: the dot (a StackBar tone, drawn by the bar itself so
 * the two match, or a SeriesBar fill), the words, the count in bold. Under
 * 1024 px it reads as one line, the dots dropped for " · " (live audit L-06).
 */
export function Legend({ items }: { items: ReadonlyArray<LegendItem> }) {
  return (
    <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[rgb(var(--text-secondary))] max-lg:gap-x-1.5">
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1.5">
          {i > 0 && <span className="hidden max-lg:inline" aria-hidden="true">·</span>}
          {it.tone ? <span className="block w-2 max-lg:hidden [&>span]:h-2" aria-hidden="true"><StackBar parts={[{ value: 1, tone: it.tone }]} label="" /></span> : <i className={cn('block h-2 w-2 rounded-full max-lg:hidden', it.fill)} aria-hidden="true" />}
          {it.label}
          {it.count !== undefined && <b className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{it.count}</b>}
        </span>
      ))}
    </span>
  )
}

/** A carded section: a header row (title, quiet caption, a link on the right) over its rows. */
export function PCard({ title, caption, aside, tint, children, className, bodyClassName }: {
  title: ReactNode
  caption?: ReactNode
  aside?: ReactNode
  tint?: 'quiet'
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={cn('overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]', className)} aria-label={typeof title === 'string' ? title : undefined}>
      <div className={cn('flex flex-wrap items-baseline gap-x-2.5 gap-y-1 border-b border-[rgb(var(--border-secondary))] px-4 py-3', tint === 'quiet' && 'border-transparent bg-[rgb(var(--background-tertiary))]')}>
        <h2 className="text-base font-bold text-[rgb(var(--text-primary))]">{title}</h2>
        {caption && <span className={cn('text-xs', tint === 'quiet' ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--text-tertiary))]')}>{caption}</span>}
        {aside && <span className="ml-auto text-sm font-semibold">{aside}</span>}
      </div>
      <div className={bodyClassName}>{children}</div>
    </section>
  )
}

/** A quiet link in a card head or a band caption. */
export function HeadLink({ children, onClick, href }: { children: ReactNode; onClick?: () => void; href?: string }) {
  const cls = cn('font-semibold text-[rgb(var(--text-primary))] hover:underline max-lg:inline-flex max-lg:min-h-11 max-lg:items-center', FOCUS)
  return href ? <a className={cls} href={href}>{children}</a> : <button type="button" className={cls} onClick={onClick}>{children}</button>
}

export type EffectKind = 'keep' | 'take' | 'warn'

/** "What happens …": ✕ for what ends (danger), ! for what needs you (warning), ✓ for what stays (success). */
export function WhatHappens({ title, lines }: { title: ReactNode; lines: ReadonlyArray<{ kind: EffectKind; text: ReactNode; id?: string }> }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-[rgb(var(--background-primary))] px-3.5 py-3">
      <span className="text-sm font-semibold text-[rgb(var(--text-secondary))]">{title}</span>
      <ul className="flex flex-col gap-2" aria-label={typeof title === 'string' ? title : undefined}>
        {lines.map((l, i) => (
          <li key={l.id ?? i} data-kind={l.kind} className="grid grid-cols-[1.5rem_minmax(0,1fr)] items-start gap-2 text-sm leading-5 text-[rgb(var(--text-primary))]">
            <span
              className={cn(
                'grid h-6 w-6 place-items-center rounded-md [&_svg]:h-3.5 [&_svg]:w-3.5',
                l.kind === 'take' && SOFT.danger,
                l.kind === 'warn' && SOFT.warning,
                l.kind === 'keep' && SOFT.success,
              )}
              aria-hidden="true"
            >
              {l.kind === 'take' ? <X strokeWidth={2.5} /> : l.kind === 'warn' ? <span className="text-xs font-bold">!</span> : <Check strokeWidth={2.5} />}
            </span>
            <span>{l.text}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** An alert line inside a card or dialog: warning for "do something", danger for a clash, neutral for information. */
export function Callout({ tone, children }: { tone: Extract<Tone, 'warning' | 'danger' | 'neutral'>; children: ReactNode }) {
  return (
    <div role="note" className={cn('flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-sm leading-5', SOFT[tone])}>
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </div>
  )
}

