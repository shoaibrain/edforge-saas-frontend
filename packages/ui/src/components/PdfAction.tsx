/**
 * The one control for getting a document as a file: an invoice, a receipt, a
 * statement, a batch of them, or a print-ready page.
 *
 * Its mark is a small tile with a page. The tile rests in a neutral grey so it
 * never competes with a page's main action, and turns PDF red under the pointer
 * or keyboard focus, so the file type reads before the label. The `print` kind
 * draws a printer and darkens instead: it opens the print dialog, not a file.
 *
 * Three sizes: `button` for page headers, `icon` for table rows, `inline` for
 * toolbars and bars. While the file is made the tile spins and the label says
 * so; when `pending` ends without `failed`, a tick shows for a moment, at the
 * same width.
 */

import { forwardRef, useEffect, useRef, useState, type ButtonHTMLAttributes, type MouseEvent } from 'react'
import { Check, ChevronDown, Loader2, Printer } from 'lucide-react'
import { cn, focusRing } from '../utils'
import { Tooltip } from './Tooltip'

export type FileMarkKind = 'pdf' | 'print'
export type FileMarkState = 'rest' | 'busy' | 'done'
/** `quiet` rests grey beside a page's main action; `pdf` rests red-tinted and fills red, for pages where getting the file is a main task. */
export type PdfActionTone = 'quiet' | 'pdf'

const DONE_MS = 1200

function PageGlyph() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinejoin="round">
      <path d="M4.5 1.75h4.6l2.9 2.9v9.1a.5.5 0 0 1-.5.5H4.5a.5.5 0 0 1-.5-.5V2.25a.5.5 0 0 1 .5-.5z" />
      <path d="M9 1.9v2.85h2.85" />
      <path d="M5.9 8.4h4.2M5.9 10.9h2.8" strokeLinecap="round" />
    </svg>
  )
}

export interface FileMarkProps {
  kind?: FileMarkKind
  state?: FileMarkState
  /** No hover colour: the control it sits in is unavailable. */
  inert?: boolean
  /** `pdf`: the tile rests red and turns white when its control fills red. */
  tone?: PdfActionTone
  className?: string
}

/** The tile. Its hover colour follows the nearest `group/file` ancestor. */
export function FileMark({ kind = 'pdf', state = 'rest', inert = false, tone = 'quiet', className }: FileMarkProps) {
  const live = state === 'rest' && !inert
  const red = tone === 'pdf' && kind === 'pdf' && state === 'rest'
  return (
    <span
      aria-hidden="true"
      data-file-mark={kind}
      data-state={state}
      className={cn(
        'grid h-5 w-5 shrink-0 place-items-center rounded-md transition-colors duration-150',
        state === 'done'
          ? 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]'
          : red
            ? 'bg-[rgb(var(--file-pdf))] text-[rgb(var(--file-pdf-fg))]'
            : 'bg-[rgb(var(--file-tile))] text-[rgb(var(--file-tile-fg))]',
        live &&
          red &&
          'group-hover/file:bg-[rgb(var(--file-pdf-fg))] group-hover/file:text-[rgb(var(--file-pdf))] group-focus-visible/file:bg-[rgb(var(--file-pdf-fg))] group-focus-visible/file:text-[rgb(var(--file-pdf))]',
        live &&
          !red &&
          kind === 'pdf' &&
          'group-hover/file:bg-[rgb(var(--file-pdf))] group-hover/file:text-[rgb(var(--file-pdf-fg))] group-focus-visible/file:bg-[rgb(var(--file-pdf))] group-focus-visible/file:text-[rgb(var(--file-pdf-fg))]',
        live &&
          kind === 'print' &&
          'group-hover/file:bg-[rgb(var(--text-primary))] group-hover/file:text-[rgb(var(--background-secondary))] group-focus-visible/file:bg-[rgb(var(--text-primary))] group-focus-visible/file:text-[rgb(var(--background-secondary))]',
        className,
      )}
    >
      {state === 'busy' ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : state === 'done' ? (
        <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
      ) : kind === 'print' ? (
        <Printer className="h-3.5 w-3.5" strokeWidth={1.8} />
      ) : (
        <PageGlyph />
      )}
    </span>
  )
}

export interface PdfActionProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  size?: 'button' | 'icon' | 'inline'
  kind?: FileMarkKind
  /** Visible label (`button`, `inline`). The `icon` size shows none: give it an `aria-label`. */
  label?: string
  /** Shown in place of `label` while `pending`. */
  pendingLabel?: string
  /** Shown for a moment once the file has arrived. */
  doneLabel?: string
  pending?: boolean
  /** The last attempt failed: no tick. */
  failed?: boolean
  /** A chevron after the label, for a control that opens choices first. */
  caret?: boolean
  /** Why it is unavailable; shown on hover and read by screen readers. */
  disabledReason?: string
  /** A tooltip for the `icon` size, naming the file. */
  tooltip?: string
  /** `button` at the small button height (32px) instead of the default 40px. */
  compact?: boolean
  tone?: PdfActionTone
}

const PDF_TONE =
  'border border-[rgb(var(--file-pdf)/0.45)] bg-[rgb(var(--crayon-red-soft)/0.35)] text-[rgb(var(--crayon-red-ink))] hover:border-transparent hover:bg-[rgb(var(--file-pdf))] hover:text-[rgb(var(--file-pdf-fg))] focus-visible:border-transparent focus-visible:bg-[rgb(var(--file-pdf))] focus-visible:text-[rgb(var(--file-pdf-fg))]'

const SIZE = {
  button:
    'h-10 gap-2 rounded-lg border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] pl-2.5 pr-4 hover:border-[rgb(var(--border-primary)/0.75)] hover:bg-[rgb(var(--background-primary))]',
  icon: 'h-8 w-8 justify-center rounded-lg hover:bg-[rgb(var(--background-tertiary))]',
  inline: '-mx-1.5 -my-1 gap-2 rounded-md px-1.5 py-1 hover:bg-[rgb(var(--background-tertiary))]',
} as const

export const PdfAction = forwardRef<HTMLButtonElement, PdfActionProps>(function PdfAction(
  {
    size = 'button',
    kind = 'pdf',
    label,
    pendingLabel,
    doneLabel,
    pending = false,
    failed = false,
    caret = false,
    disabled = false,
    disabledReason,
    tooltip,
    compact = false,
    tone = 'quiet',
    className,
    onClick,
    title,
    type = 'button',
    ...rest
  },
  ref,
) {
  const [done, setDone] = useState(false)
  const wasPending = useRef(pending)

  useEffect(() => {
    if (wasPending.current && !pending && !failed) {
      setDone(true)
      const timer = setTimeout(() => setDone(false), DONE_MS)
      wasPending.current = pending
      return () => clearTimeout(timer)
    }
    wasPending.current = pending
    return undefined
  }, [pending, failed])

  const state: FileMarkState = pending ? 'busy' : done ? 'done' : 'rest'
  const text = pending ? (pendingLabel ?? label) : done ? (doneLabel ?? label) : label

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (disabled || pending) {
      event.preventDefault()
      return
    }
    onClick?.(event)
  }

  const control = (
    <button
      ref={ref}
      type={type}
      {...rest}
      onClick={handleClick}
      aria-disabled={disabled || undefined}
      aria-busy={pending || undefined}
      title={disabled && disabledReason ? disabledReason : title}
      className={cn(
        'group/file inline-flex shrink-0 items-center whitespace-nowrap text-sm font-semibold text-[rgb(var(--text-primary))] transition-colors duration-150',
        focusRing,
        SIZE[size],
        size === 'button' && compact && 'h-8 pl-1.5 pr-3',
        tone === 'pdf' && !disabled && PDF_TONE,
        tone === 'pdf' && size === 'icon' && 'h-10 w-10',
        disabled && 'cursor-not-allowed opacity-50 hover:bg-transparent',
        disabled && size === 'button' && 'hover:border-[rgb(var(--border-primary)/0.45)] hover:bg-[rgb(var(--background-secondary))]',
        className,
      )}
    >
      <FileMark kind={kind} state={state} inert={disabled} tone={tone} />
      {size !== 'icon' && text && <span>{text}</span>}
      {size !== 'icon' && caret && <ChevronDown className="h-3.5 w-3.5 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />}
      {disabled && disabledReason && <span className="sr-only">{disabledReason}</span>}
    </button>
  )

  if (size === 'icon' && tooltip && !disabled) {
    return (
      <Tooltip content={tooltip} side="top">
        {control}
      </Tooltip>
    )
  }
  return control
})
