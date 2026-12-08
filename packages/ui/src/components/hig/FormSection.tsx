/**
 * FormSection + StickySaveBar — phone forms and task screens (#717 spec §3.5).
 *
 * FormSection: an inset group of stacked fields (label above, full width,
 * 16px on phones) with a header, a footer that says what the fields affect,
 * and a section-level error for server refusals.
 *
 * StickySaveBar: pinned to the bottom of the content pane (`sticky`, never
 * `fixed`, so it sits above the shell's tab bar), clearing the home indicator
 * through `--content-safe-bottom`. Inside a Sheet use the sheet's `footer`.
 */
import { useId, type ReactNode } from 'react'
import { cn } from '../../utils'
import { Button } from '../Button'

export interface FormSectionProps {
  title?: ReactNode
  /** What these fields affect, in plain words. */
  footer?: ReactNode
  /** Section-level error, e.g. a server refusal. Fields keep their own errors. */
  error?: ReactNode
  /** Heading level of `title`. @default 2 */
  headingLevel?: 2 | 3
  className?: string
  children: ReactNode
}

export function FormSection({ title, footer, error, headingLevel = 2, className, children }: FormSectionProps) {
  const headingId = useId()
  const Heading = headingLevel === 3 ? 'h3' : 'h2'
  return (
    <section aria-labelledby={title ? headingId : undefined} className={cn('flex flex-col', className)}>
      {title && (
        <Heading id={headingId} className="ef-hig-section-header m-0 px-4 pb-1.5 text-xs font-semibold text-[rgb(var(--text-tertiary))]">
          {title}
        </Heading>
      )}
      <div className="flex flex-col gap-4 rounded-xl bg-[rgb(var(--background-secondary))] p-4">
        {error && (
          <p
            role="alert"
            className="m-0 rounded-lg bg-[rgb(var(--state-danger-bg))] px-3 py-2.5 text-sm leading-snug text-[rgb(var(--state-danger-fg))]"
          >
            {error}
          </p>
        )}
        {children}
      </div>
      {footer && <p className="m-0 px-4 pt-1.5 text-xs leading-snug text-[rgb(var(--text-tertiary))]">{footer}</p>}
    </section>
  )
}

export interface StickySaveBarAction {
  label: string
  onPress?: () => void
  type?: 'button' | 'submit'
  /** The form this submit button belongs to, when it sits outside the form. */
  form?: string
  disabled?: boolean
  busy?: boolean
  /** E.g. "Saving…", announced while busy. */
  busyLabel?: string
  /** `secondary`: muted while the action is not ready yet (it says what is missing). */
  tone?: 'primary' | 'secondary' | 'danger'
  /** The id of an element that explains the action, e.g. why it cannot run yet. */
  describedBy?: string
}

export interface StickySaveBarProps {
  primary: StickySaveBarAction
  /** A text button on the leading side, e.g. Discard. */
  secondary?: { label: string; onPress: () => void }
  /** A control before the buttons, e.g. an "Add another" switch on a create form. */
  leading?: ReactNode
  /** One line above the button: "38 present · 2 absent · 1 late". */
  summary?: ReactNode
  /** "Saved", "Unsaved changes", "Not saved: check your connection". */
  status?: ReactNode
  /** Status colour: neutral text, or the warning ink for unsaved/offline. @default 'neutral' */
  statusTone?: 'neutral' | 'warning' | 'success' | 'danger'
  /** `always` for task screens (attendance, marks); `dirty` for edit forms. @default 'always' */
  show?: 'always' | 'dirty'
  dirty?: boolean
  /**
   * `stacked`: the summary line above the buttons, at every width (task
   * screens on a phone). `inline`: from 768 px the summary takes the row and
   * the buttons sit at its end (a desktop form's footer). @default 'stacked'
   */
  layout?: 'stacked' | 'inline'
  className?: string
}

const STATUS_TONE = {
  neutral: 'text-[rgb(var(--text-secondary))]',
  warning: 'text-[rgb(var(--state-warning-fg))]',
  success: 'text-[rgb(var(--state-success-fg))]',
  danger: 'text-[rgb(var(--state-danger-fg))]',
} as const

export function StickySaveBar({
  primary,
  secondary,
  leading,
  summary,
  status,
  statusTone = 'neutral',
  show = 'always',
  dirty = false,
  layout = 'stacked',
  className,
}: StickySaveBarProps) {
  const inline = layout === 'inline'
  const statusId = useId()
  if (show === 'dirty' && !dirty) return null

  return (
    <div
      className={cn(
        'sticky bottom-0 z-20 flex flex-col gap-2 border-t border-[rgb(var(--border-primary)/0.15)]',
        'bg-[rgb(var(--background-secondary)/0.95)] px-4 pt-3 backdrop-blur',
        'pb-[calc(0.75rem+var(--content-safe-bottom))]',
        inline && 'md:flex-row md:items-center md:justify-between md:gap-4',
        className,
      )}
    >
      {(summary || status) && (
        <div className={cn('flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm', inline && 'md:flex-1')}>
          {summary && <span className="font-semibold text-[rgb(var(--text-primary))]">{summary}</span>}
          {status && (
            <span id={statusId} role="status" className={STATUS_TONE[statusTone]}>
              {status}
            </span>
          )}
        </div>
      )}
      <div className={cn('flex items-center gap-2', inline && 'md:flex-none')}>
        {leading}
        {secondary && (
          <Button variant="ghost" size="lg" onClick={secondary.onPress} className="flex-none px-3">
            {secondary.label}
          </Button>
        )}
        <Button
          type={primary.type ?? 'button'}
          form={primary.form}
          size="lg"
          variant={primary.tone ?? 'primary'}
          onClick={primary.onPress}
          disabled={primary.disabled}
          isLoading={primary.busy}
          aria-describedby={[status ? statusId : '', primary.describedBy ?? ''].filter(Boolean).join(' ') || undefined}
          className="min-w-0 flex-1"
        >
          {primary.busy && primary.busyLabel ? primary.busyLabel : primary.label}
        </Button>
      </div>
    </div>
  )
}
