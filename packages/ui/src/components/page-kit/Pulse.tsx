/**
 * The hero band the school-wide tabs open with: one layer, split into a few
 * sections, progress first and flags second. A strip across the top carries
 * the academic year and the term. Replaces the Attention Corner and the KPI
 * cards, which said the same things twice.
 */
import type { ReactNode } from 'react'
import { cn } from '../../utils'

export type PulseTone = 'blue' | 'violet' | 'orange' | 'teal' | 'gold' | 'red'

const DOT: Record<PulseTone, string> = {
  blue: 'bg-[rgb(var(--crayon-blue))]',
  violet: 'bg-[rgb(var(--crayon-violet))]',
  orange: 'bg-[rgb(var(--crayon-orange))]',
  teal: 'bg-[rgb(var(--crayon-teal))]',
  gold: 'bg-[rgb(var(--crayon-gold))]',
  red: 'bg-[rgb(var(--crayon-red))]',
}

const FLAG: Record<PulseTone, string> = {
  blue: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  violet: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
  orange: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]',
  teal: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  gold: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
  red: 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]',
}

/** `lead` sits full width between the head row and the sections, e.g. a month strip. */
export function PulseBand({ label, head, lead, children, className }: { label: string; head?: ReactNode; lead?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-label={label} className={cn('overflow-hidden rounded-2xl bg-[rgb(var(--background-primary))]', className)}>
      {head && (
        <div className="flex flex-wrap items-center gap-3 border-b border-[rgb(var(--border-secondary))] px-5 py-2.5 text-sm text-[rgb(var(--text-secondary))]">
          {head}
        </div>
      )}
      {lead && <div className="border-b border-[rgb(var(--border-secondary))]">{lead}</div>}
      <div className="grid grid-cols-1 divide-y divide-[rgb(var(--border-secondary))] lg:auto-cols-fr lg:grid-flow-col lg:divide-x lg:divide-y-0">{children}</div>
    </section>
  )
}

export function PulseSection({
  tone,
  label,
  value,
  unit,
  children,
  caption,
  action,
}: {
  tone: PulseTone
  label: string
  value?: ReactNode
  unit?: ReactNode
  children?: ReactNode
  caption?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2 px-5 pb-3.5 pt-4">
      <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
        <i className={cn('block h-2 w-2 rounded-full', DOT[tone])} aria-hidden="true" />
        {label}
      </span>
      {(value !== undefined || unit) && (
        <span className="flex flex-wrap items-baseline gap-2">
          {value !== undefined && <b className="text-3xl font-bold tabular-nums tracking-tight text-[rgb(var(--text-primary))]">{value}</b>}
          {unit && <span className="text-sm text-[rgb(var(--text-secondary))]">{unit}</span>}
        </span>
      )}
      {children}
      {(caption || action) && (
        <span className="flex flex-wrap items-center gap-2.5 text-sm text-[rgb(var(--text-secondary))]">
          {caption && <span>{caption}</span>}
          {action && <span className="ml-auto">{action}</span>}
        </span>
      )}
    </div>
  )
}

export interface StackPart {
  value: number
  /**
   * `done` teal, `part` gold, `rest` empty, `red`; `violet`: carried-forward
   * balances (previous dues), owed but kept apart from invoices; `blue`: away
   * (People). Any PulseTone also works, e.g. exam statuses as blue / orange / violet.
   */
  tone: 'done' | 'part' | 'rest' | PulseTone
}

const PART: Record<StackPart['tone'], string> = {
  done: 'bg-[rgb(var(--crayon-teal))]',
  part: 'bg-[rgb(var(--crayon-gold))]',
  rest: 'bg-[rgb(var(--background-tertiary))]',
  red: 'bg-[rgb(var(--crayon-red))]',
  violet: 'bg-[rgb(var(--crayon-violet))]',
  blue: 'bg-[rgb(var(--crayon-blue))]',
  orange: 'bg-[rgb(var(--crayon-orange))]',
  teal: 'bg-[rgb(var(--crayon-teal))]',
  gold: 'bg-[rgb(var(--crayon-gold))]',
}

/** A share bar: segments in proportion, 2px gaps, named for screen readers. */
export function StackBar({ parts, label }: { parts: readonly StackPart[]; label: string }) {
  const total = parts.reduce((n, p) => n + p.value, 0)
  return (
    <span role="img" aria-label={label} className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]">
      {total > 0 &&
        parts
          .filter((p) => p.value > 0)
          .map((p, i) => <span key={i} className={cn('block h-full', PART[p.tone])} style={{ flexGrow: p.value, flexBasis: 0 }} />)}
    </span>
  )
}

/** A colour-coded filter: a count and a word, pressed while it filters what is below. */
export function Flag({ tone, count, label, pressed, onClick, href }: { tone: PulseTone; /** Already in the reader's digits when a string. */ count: number | string; label: string; pressed?: boolean; onClick?: () => void; href?: string }) {
  const cls = cn(
    'inline-flex h-9 items-center gap-2 rounded-lg border border-transparent px-3 text-sm font-semibold',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
    FLAG[tone],
    pressed && 'border-current shadow-[inset_0_0_0_1px_currentColor]',
  )
  const body = (
    <>
      <b className="text-base font-bold tabular-nums">{count}</b>
      {label}
    </>
  )
  if (href) return <a className={cls} href={href}>{body}</a>
  return (
    <button type="button" className={cls} aria-pressed={pressed ?? false} onClick={onClick}>
      {body}
    </button>
  )
}
