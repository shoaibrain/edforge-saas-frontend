/**
 * The hero band the school-wide tabs open with: one layer, split into a few
 * sections, progress first and flags second. A strip across the top carries
 * the academic year and the term. Replaces the Attention Corner and the KPI
 * cards, which said the same things twice.
 */
import type { ReactNode } from 'react'
import { cn, focusRing } from '../../utils'

export type PulseTone = 'blue' | 'violet' | 'orange' | 'teal' | 'gold' | 'red'

/**
 * A column's dot is status, never decoration (owner call, 2026-12): the band
 * stays monochrome and only a column that names trouble (`red`) keeps its dot.
 * The other tones still colour the column's flags and share bars.
 */
const STATUS_DOT: Partial<Record<PulseTone, string>> = {
  red: 'bg-[rgb(var(--state-danger-mark))]',
}

const FLAG: Record<PulseTone, string> = {
  blue: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  violet: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
  orange: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]',
  teal: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  gold: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
  red: 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]',
}

/** The band's hairline (round 4): `--border-primary` at 15 %, 0.5 px. */
const HAIR = 'border-[rgb(var(--border-primary)/0.15)]'

/**
 * The band (round 4 `.pband`): one surface, a head row across the top, then a
 * full-width row, then the figure columns divided by hairlines. On a phone the
 * columns sit two to a row; from 768 px they share one row.
 *
 * `lead` sits full width under the head row as it is drawn, e.g. a month
 * strip; `strip` is the padded picture row (`.bx`): the classrooms today, the
 * year's billing, the staff room. A band with no columns is a panel: the
 * same surface and head row over one body (`OverviewPanel`).
 *
 * `stack` puts the columns one under another below 640 px, for a band whose
 * figures are full amounts ("NPR 2,61,00,000") that two narrow phone columns
 * would run together or cut.
 */
export function PulseBand({ label, head, lead, strip, stack, children, className }: { label: string; head?: ReactNode; lead?: ReactNode; strip?: ReactNode; stack?: boolean; children?: ReactNode; className?: string }) {
  return (
    <section aria-label={label} className={cn('overflow-hidden rounded-2xl bg-[rgb(var(--background-primary))]', className)}>
      {head && (
        <div className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 border-b-[0.5px] px-3.5 py-2.25 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))] md:px-5 lg:py-1.5', HAIR)}>
          {head}
        </div>
      )}
      {lead && <div className={cn('border-b-[0.5px]', HAIR)}>{lead}</div>}
      {strip && <div className={cn('grid min-w-0 gap-3 border-b-[0.5px] px-3.5 py-3 last:border-b-0 md:px-5 md:py-3.5', HAIR)}>{strip}</div>}
      {children && (
        <div
          className={cn(
            'grid grid-cols-2 [&>*:nth-child(even)]:border-l-[0.5px] [&>*:nth-child(n+3)]:border-t-[0.5px] [&>*]:border-[rgb(var(--border-primary)/0.15)]',
            'md:auto-cols-fr md:grid-flow-col md:grid-cols-none md:[&>*+*]:border-l-[0.5px] md:[&>*:nth-child(n+3)]:border-t-0',
            '[&>*:only-child]:col-span-2 md:[&>*:only-child]:col-span-1',
            stack && 'max-sm:grid-cols-1 max-sm:[&>*:nth-child(even)]:border-l-0 max-sm:[&>*+*]:border-t-[0.5px] max-sm:[&>*:only-child]:col-span-1',
          )}
        >
          {children}
        </div>
      )}
    </section>
  )
}

export interface PulseGo {
  label: ReactNode
  href?: string
  onClick?: () => void
}

export function PulseSection({
  tone,
  label,
  value,
  unit,
  children,
  caption,
  action,
  go,
}: {
  tone: PulseTone
  label: string
  value?: ReactNode
  unit?: ReactNode
  children?: ReactNode
  caption?: ReactNode
  action?: ReactNode
  /** The column's one action as an overview draws it (`.cap .go`): "See them →". */
  go?: PulseGo
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2 px-3.5 py-3 md:px-4 lg:gap-1.5 lg:px-5 lg:pb-2.25 lg:pt-2.5">
      {/* The column's name in sentence case, not a tracked-out uppercase eyebrow: it names the
          figure under it, it does not decorate it. */}
      <span className="flex items-start gap-2 text-phone-footnote font-semibold leading-4.5 text-[rgb(var(--text-secondary))]">
        {STATUS_DOT[tone] && <i className={cn('mt-1.25 block h-2 w-2 shrink-0 rounded-full', STATUS_DOT[tone])} aria-hidden="true" />}
        <span className="min-w-0">{label}</span>
      </span>
      {(value !== undefined || unit) && (
        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          {value !== undefined && <b className="whitespace-nowrap text-phone-title1 font-bold leading-8 tracking-[-0.02em] tabular-nums text-[rgb(var(--text-primary))] md:text-2xl md:leading-7">{value}</b>}
          {unit && <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">{unit}</span>}
        </span>
      )}
      {children}
      {(caption || action || go) && (
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-phone-footnote text-[rgb(var(--text-secondary))]">
          {caption && <span>{caption}</span>}
          {action && <span className="ml-auto touch:[&>:is(a,button)]:min-h-11">{action}</span>}
          {go && (
            <a
              href={go.href ?? '#'}
              onClick={go.onClick ? (e) => { e.preventDefault(); go.onClick?.() } : undefined}
              className={cn('ml-auto inline-flex items-center gap-1 whitespace-nowrap rounded-md font-semibold text-[rgb(var(--tint))] no-underline touch:min-h-11', focusRing)}
            >
              {go.label}
              <span aria-hidden="true">→</span>
            </a>
          )}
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
    <span {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]">
      {total > 0 &&
        parts
          .filter((p) => p.value > 0)
          .map((p, i) => <span key={i} className={cn('block h-full', PART[p.tone])} style={{ flexGrow: p.value, flexBasis: 0 }} />)}
    </span>
  )
}

/**
 * A colour-coded filter (round 4 `.flag`): a count and a word, pressed while
 * it filters what is below.
 */
export function Flag({ tone, count, label, pressed, onClick, href }: { tone: PulseTone; /** Already in the reader's digits when a string. */ count: number | string; label: string; pressed?: boolean; onClick?: () => void; href?: string }) {
  const cls = cn(
    'inline-flex h-8.5 touch:h-11 items-center gap-1.5 whitespace-nowrap rounded-[9px] px-2.75 text-phone-footnote font-semibold',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
    FLAG[tone],
    pressed && 'shadow-[inset_0_0_0_1.5px_currentColor]',
  )
  const body = (
    <>
      {/* "11 Below 90%", not "11Below 90%": the name keeps its words apart (S14-02). */}
      <b className="text-phone-subhead font-bold tabular-nums">{count}</b>{' '}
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
