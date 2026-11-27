/**
 * The People page kit, as on the approved canvas: band heads with tonal
 * tile buttons, legends under bars, carded sections with a header row, the
 * dialog shell with a person in its head, the "What happens" list and the
 * selection dock.
 */
import type { ReactNode } from 'react'
import { Fragment } from 'react'
import { Dialog, DialogPanel, DialogTitle, Transition, TransitionChild } from '@headlessui/react'
import { Check, X, AlertTriangle } from 'lucide-react'
import { Avatar, cn } from '@edforge/ui'
import { avatarUrl } from '@edforge/ui/avatar'
import { SOFT, type Hue } from './tones'

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] focus-visible:ring-offset-1'

const TILE_INK: Record<Hue, string> = {
  teal: 'bg-[rgb(var(--crayon-teal-ink))]',
  blue: 'bg-[rgb(var(--crayon-blue-ink))]',
  gold: 'bg-[rgb(var(--crayon-gold-ink))]',
  orange: 'bg-[rgb(var(--crayon-orange-ink))]',
  violet: 'bg-[rgb(var(--crayon-violet-ink))]',
  red: 'bg-[rgb(var(--crayon-red-ink))]',
}

/**
 * A tonal button with an ink-filled icon tile: soft fill, ink text. `solid`
 * is the page's one primary action (teal fill, white text, lighter tile).
 */
export function TileButton({ hue = 'teal', icon, children, onClick, solid = false, href, disabled }: {
  hue?: Hue
  icon: ReactNode
  children: ReactNode
  onClick?: () => void
  solid?: boolean
  href?: string
  disabled?: boolean
}) {
  const cls = cn(
    'inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl py-1 pl-1 pr-3.5 text-sm font-semibold transition-shadow disabled:opacity-50 [&_svg]:h-4 [&_svg]:w-4',
    solid ? 'bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))]' : cn(SOFT[hue], 'hover:shadow-[inset_0_0_0_1.5px_currentColor]'),
    FOCUS,
  )
  const tile = (
    <span className={cn('grid h-8 w-8 place-items-center rounded-lg', solid ? 'bg-[rgb(var(--action-primary-fg)/0.18)] text-[rgb(var(--action-primary-fg))]' : cn(TILE_INK[hue], 'text-[rgb(var(--background-secondary))]'))} aria-hidden="true">
      {icon}
    </span>
  )
  if (href) return <a className={cls} href={href}>{tile}{children}</a>
  return <button type="button" className={cls} onClick={onClick} disabled={disabled}>{tile}{children}</button>
}

/** The line above a band: bold title, then quiet context separated by dots; actions on the right. */
export function BandHead({ title, parts, actions }: { title: ReactNode; parts: ReactNode[]; actions?: ReactNode }) {
  return (
    <>
      <span className="min-w-0 text-sm text-[rgb(var(--text-secondary))]">
        <b className="font-semibold text-[rgb(var(--text-primary))]">{title}</b>
        {parts.filter(Boolean).map((p, i) => <Fragment key={i}> · {p}</Fragment>)}
      </span>
      {actions && <span className="ml-auto flex flex-wrap items-center gap-2">{actions}</span>}
    </>
  )
}

export type LegendTone = 'teal' | 'blue' | 'gold' | 'orange' | 'violet' | 'red' | 'rest'

const DOT: Record<LegendTone, string> = {
  teal: 'bg-[rgb(var(--crayon-teal))]',
  blue: 'bg-[rgb(var(--crayon-blue))]',
  gold: 'bg-[rgb(var(--crayon-gold))]',
  orange: 'bg-[rgb(var(--crayon-orange))]',
  violet: 'bg-[rgb(var(--crayon-violet))]',
  red: 'bg-[rgb(var(--crayon-red))]',
  rest: 'shadow-[inset_0_0_0_1.5px_rgb(var(--text-tertiary))]',
}

/** The key under a bar: a dot, the words, the count in bold. */
export function Legend({ items }: { items: ReadonlyArray<{ tone: LegendTone; label: ReactNode; count?: ReactNode }> }) {
  return (
    <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[rgb(var(--text-secondary))]">
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1.5">
          <i className={cn('block h-2 w-2 rounded-full', DOT[it.tone])} aria-hidden="true" />
          {it.label}
          {it.count !== undefined && <b className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{it.count}</b>}
        </span>
      ))}
    </span>
  )
}

/** A dashed "needs backend" / "needs policy" marker: the figure waits on something the server doesn't give yet. */
export function Pending({ children }: { children: ReactNode }) {
  return <span className="inline-flex h-5 items-center whitespace-nowrap rounded-md border border-dashed border-[rgb(var(--border-primary))] px-1.5 text-xs font-semibold text-[rgb(var(--text-secondary))]">{children}</span>
}

/** A carded section: a header row (title, quiet caption, a link on the right) over its rows. */
export function PCard({ title, caption, aside, tint, children, className, bodyClassName }: {
  title: ReactNode
  caption?: ReactNode
  aside?: ReactNode
  tint?: 'blue'
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={cn('overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]', className)} aria-label={typeof title === 'string' ? title : undefined}>
      <div className={cn('flex flex-wrap items-baseline gap-x-2.5 gap-y-1 border-b border-[rgb(var(--border-secondary))] px-4 py-3', tint === 'blue' && 'border-transparent bg-[rgb(var(--crayon-blue-soft))]')}>
        <h2 className={cn('text-base font-bold', tint === 'blue' ? 'text-[rgb(var(--crayon-blue-ink))]' : 'text-[rgb(var(--text-primary))]')}>{title}</h2>
        {caption && <span className={cn('text-xs', tint === 'blue' ? 'text-[rgb(var(--crayon-blue-ink))]' : 'text-[rgb(var(--text-tertiary))]')}>{caption}</span>}
        {aside && <span className="ml-auto text-sm font-semibold">{aside}</span>}
      </div>
      <div className={bodyClassName}>{children}</div>
    </section>
  )
}

/** A quiet link in a card head or a band caption. */
export function HeadLink({ children, onClick, href }: { children: ReactNode; onClick?: () => void; href?: string }) {
  const cls = cn('font-semibold text-[rgb(var(--text-primary))] hover:underline', FOCUS)
  return href ? <a className={cls} href={href}>{children}</a> : <button type="button" className={cls} onClick={onClick}>{children}</button>
}

export type EffectKind = 'keep' | 'take' | 'warn'

/** "What happens …": ✕ for what ends (red), ! for what needs you (gold), ✓ for what stays (teal). */
export function WhatHappens({ title, lines }: { title: ReactNode; lines: ReadonlyArray<{ kind: EffectKind; text: ReactNode; id?: string }> }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-[rgb(var(--background-primary))] px-3.5 py-3">
      <span className="text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{title}</span>
      <ul className="flex flex-col gap-2" aria-label={typeof title === 'string' ? title : undefined}>
        {lines.map((l, i) => (
          <li key={l.id ?? i} data-kind={l.kind} className="grid grid-cols-[1.5rem_minmax(0,1fr)] items-start gap-2 text-sm leading-5 text-[rgb(var(--text-primary))]">
            <span
              className={cn(
                'grid h-6 w-6 place-items-center rounded-md [&_svg]:h-3.5 [&_svg]:w-3.5',
                l.kind === 'take' && SOFT.red,
                l.kind === 'warn' && SOFT.gold,
                l.kind === 'keep' && SOFT.teal,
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

/**
 * The People dialog: who it is about in the head (avatar or a tile), the
 * body, and a footer with a quiet note on the left and the buttons.
 */
export function PeopleDialog({ open = true, onClose, title, sub, person, tile, children, note, actions, closeLabel, width = 'md' }: {
  open?: boolean
  onClose: () => void
  title: string
  sub?: ReactNode
  person?: { id: string; name: string }
  tile?: ReactNode
  children: ReactNode
  note?: ReactNode
  actions: ReactNode
  closeLabel: string
  width?: 'md' | 'lg'
}) {
  return (
    <Transition show={open} as={Fragment}>
      <Dialog onClose={onClose} className="relative z-50">
        <TransitionChild as={Fragment} enter="ease-out duration-150" enterFrom="opacity-0" enterTo="opacity-100" leave="ease-in duration-100" leaveFrom="opacity-100" leaveTo="opacity-0">
          <div className="fixed inset-0 bg-[rgb(var(--background-overlay)/0.45)] backdrop-blur-sm" aria-hidden="true" />
        </TransitionChild>
        <div className="fixed inset-0 flex items-center justify-center overflow-y-auto p-4">
          <TransitionChild as={Fragment} enter="ease-out duration-150" enterFrom="opacity-0 scale-95" enterTo="opacity-100 scale-100" leave="ease-in duration-100" leaveFrom="opacity-100 scale-100" leaveTo="opacity-0 scale-95">
            <DialogPanel className={cn('w-full overflow-hidden rounded-2xl bg-[rgb(var(--background-elevated,var(--background-secondary)))] shadow-xl', width === 'lg' ? 'max-w-2xl' : 'max-w-xl')}>
              <div className="flex items-start gap-3.5 px-6 pb-2 pt-5">
                {person ? <Avatar name={person.name || '?'} src={avatarUrl('staff', person.id)} size="lg" /> : tile}
                <div className="min-w-0 flex-1">
                  <DialogTitle className="text-lg font-bold leading-6 text-[rgb(var(--text-primary))]">{title}</DialogTitle>
                  {sub && <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{sub}</p>}
                </div>
                <button type="button" onClick={onClose} aria-label={closeLabel} className={cn('grid h-8 w-8 place-items-center rounded-lg text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))]', FOCUS)}>
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="flex flex-col gap-3.5 px-6 pb-5 pt-3">{children}</div>
              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))] px-6 py-3.5">
                {note && <span className="mr-auto min-w-0 flex-1 text-xs leading-4 text-[rgb(var(--text-tertiary))]">{note}</span>}
                {actions}
              </div>
            </DialogPanel>
          </TransitionChild>
        </div>
      </Dialog>
    </Transition>
  )
}

/** An alert line inside a card or dialog: gold for "do something", red for a clash, blue for information. */
export function Callout({ tone, children }: { tone: 'gold' | 'red' | 'blue'; children: ReactNode }) {
  return (
    <div role="note" className={cn('flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-sm leading-5', SOFT[tone])}>
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </div>
  )
}

/** The bar that docks when rows are ticked: the count, what they have in common, the actions, and clear. */
export function SelectionDock({ count, what, actions, onClear, label, clearLabel }: {
  count: ReactNode
  what?: ReactNode
  actions: ReactNode
  onClear: () => void
  label: string
  clearLabel: string
}) {
  return (
    <div role="toolbar" aria-label={label} className="fixed inset-x-0 bottom-4 z-30 mx-auto flex w-fit max-w-[calc(100%-2rem)] flex-wrap items-center gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] py-2 pl-4 pr-2 shadow-lg">
      <span className="grid h-5 w-5 place-items-center rounded-md bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))]" aria-hidden="true">
        <Check className="h-3.5 w-3.5" strokeWidth={3} />
      </span>
      <b className="whitespace-nowrap text-sm font-semibold text-[rgb(var(--text-primary))]">{count}</b>
      {what && <span className="whitespace-nowrap text-sm text-[rgb(var(--text-secondary))]">{what}</span>}
      <span className="flex items-center gap-2">{actions}</span>
      <button type="button" onClick={onClear} aria-label={clearLabel} className={cn('grid h-8 w-8 place-items-center rounded-lg text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))]', FOCUS)}>
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  )
}
