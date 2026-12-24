/**
 * StatusWord: the state of a record in a word (SK-1), drawn as the approved
 * screens draw `.ef-badge`: 24px tall, radius-xs, 12px semibold, a 14px glyph,
 * `state-*-fg` on `state-*-bg` (neutral: text-secondary on background-tertiary).
 *
 * Severity (C-1) is the consumer's call, made in module code; the tones never
 * change per module. success: done or better. warning: late, pending, missing,
 * a level down (one warning tone for a whole "To fix" group). danger: absent,
 * 60+ days late, failed. neutral: not due, not marked, draft, voided, left.
 * `info` renders as neutral.
 *
 * `form="word"` is the word without the chip, as the invoices table's Late
 * column draws it ("91 days" in danger ink, semibold, at the cell's size). A
 * row's sub line (`.subl.warn`) passes `className="font-normal"`.
 */
import { forwardRef, type HTMLAttributes, type ReactNode } from 'react'
import { Check, CircleAlert, Clock } from 'lucide-react'
import { cn } from '../utils'

export type StatusWordTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

type DrawnTone = Exclude<StatusWordTone, 'info'>

const CHIP: Record<DrawnTone, string> = {
  neutral: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
  success: 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]',
  warning: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  danger: 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]',
}

const WORD: Record<DrawnTone, string> = {
  neutral: 'text-[rgb(var(--text-secondary))]',
  success: 'text-[rgb(var(--state-success-fg))]',
  warning: 'text-[rgb(var(--state-warning-fg))]',
  danger: 'text-[rgb(var(--state-danger-fg))]',
}

const GLYPH: Record<DrawnTone, ReactNode> = {
  neutral: null,
  success: <Check />,
  warning: <Clock />,
  danger: <CircleAlert />,
}

export interface StatusWordProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  tone: StatusWordTone
  /** The word, already translated: "Paid", "9 days late", "Waiting". Always present. */
  label: string
  /** A Lucide glyph in place of the tone's own; `null` draws the word alone. */
  glyph?: ReactNode | null
  /** `chip` (default) or the bare `word` a row's sub line uses. */
  form?: 'chip' | 'word'
  /** The number the word reports. A zero is never highlighted: it draws neutral. */
  count?: number
  /**
   * How much of its data a percentage stands on (0 to 1). Under half, the word
   * is not green or red: it reads in text-tertiary, with its caption in the
   * label (C-5).
   */
  coverage?: number
}

export const StatusWord = forwardRef<HTMLSpanElement, StatusWordProps>(
  ({ tone, label, glyph, form = 'chip', count, coverage, className, ...props }, ref) => {
    const thin = coverage !== undefined && coverage < 0.5
    const drawn: DrawnTone = tone === 'info' || count === 0 || thin ? 'neutral' : tone
    const icon = glyph === undefined ? GLYPH[drawn] : glyph

    if (form === 'word' || thin) {
      return (
        <span
          ref={ref}
          data-tone={drawn}
          className={cn(
            'inline-flex items-center gap-1 whitespace-nowrap font-semibold [&_svg]:size-3.5 [&_svg]:flex-none [&_svg]:[stroke-width:2.25]',
            thin ? 'font-normal text-[rgb(var(--text-tertiary))]' : WORD[drawn],
            className,
          )}
          {...props}
        >
          {form === 'word' ? null : icon && <span aria-hidden="true" className="contents">{icon}</span>}
          {label}
        </span>
      )
    }

    return (
      <span
        ref={ref}
        data-tone={drawn}
        className={cn(
          /* allow-arbitrary-spacing: kit/bundle.css .ef-badge sets the size only; the line height is the row's */
          'inline-flex h-6 flex-none items-center gap-1 whitespace-nowrap rounded-[var(--radius-xs)] pl-1.5 pr-2 text-[12px] font-semibold [&_svg]:size-3.5 [&_svg]:flex-none [&_svg]:[stroke-width:2.25]',
          CHIP[drawn],
          className,
        )}
        {...props}
      >
        {icon ? <span aria-hidden="true" className="contents">{icon}</span> : null}
        {label}
      </span>
    )
  },
)

StatusWord.displayName = 'StatusWord'
