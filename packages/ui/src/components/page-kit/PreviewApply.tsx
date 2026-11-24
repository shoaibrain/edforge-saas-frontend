/**
 * Preview, then apply: before a write with side effects, show what it will do
 * (the plan the server works out on a dry run), then let the person apply it,
 * take the other action, or go back and change their choice. Built for the
 * staff status change, the student merge and the bulk cancel of drafts.
 *
 *   <PreviewApply
 *     title="What happens"
 *     summary="Active → Resigned, from 9 Poush 2083"
 *     state={preview.isPending ? 'loading' : preview.isError ? 'failed' : 'ready'}
 *     loadingLabel="Working out what changes…"
 *     failed={{ message: 'Could not work out what changes.', retryLabel: 'Try again', onRetry: rerun }}
 *     lines={[{ id: 'login', tone: 'red', label: 'Sign-in is turned off' }]}
 *     empty="Only the status changes."
 *     warnings={['Nothing changes until 9 Poush 2083.']}
 *     confirm={{ label: 'I understand they lose access now.' }}
 *     refusal={refusalAlert}
 *     back={{ label: 'Back', onClick: edit }}
 *     primary={{ label: 'Apply now', onClick: apply, danger: true, busy: applying }}
 *   />
 *
 * The plan, warnings and confirm box show only once the plan is ready, and the
 * actions wait for it. The confirm box clears whenever a new plan loads.
 */
import { useId, useState, type ReactNode } from 'react'
import { cn } from '../../utils'
import { Button } from '../Button'
import { Checkbox } from '../forms/Checkbox'
import { ModalFooter } from '../Modal'
import { Skeleton } from '../Skeleton'
import { InlineAlert } from '../states/InlineAlert'
import { DOT_CLASS, type DotTone } from './tone-dot'

export type PreviewState = 'loading' | 'failed' | 'ready'

export interface PreviewLine {
  id: string
  /** Red for what ends or is taken away, teal for what stays or comes back, gold for what waits, muted for what is held back. */
  tone: DotTone
  label: ReactNode
  detail?: ReactNode
}

export interface PreviewAction {
  label: ReactNode
  onClick: () => void
  /** A write that takes something away. */
  danger?: boolean
  /** The write is running: every action waits. */
  busy?: boolean
  disabled?: boolean
}

export interface PreviewApplyProps {
  title: ReactNode
  /** What was asked for, in one line under the title. */
  summary?: ReactNode
  state: PreviewState
  /** Read out while the plan loads. */
  loadingLabel: string
  failed?: { message: ReactNode; retryLabel?: string; onRetry?: () => void }
  lines: readonly PreviewLine[]
  /** Shown when the plan is ready and lists nothing. */
  empty?: ReactNode
  warnings?: readonly ReactNode[]
  /** Where a refused apply explains itself, usually an InlineAlert. */
  refusal?: ReactNode
  /** When set, the primary action waits until this box is ticked. */
  confirm?: { label: ReactNode }
  primary?: PreviewAction
  secondary?: PreviewAction
  /** On the left: back to the choices the plan was made from. */
  back?: { label: ReactNode; onClick: () => void }
  /** `modal` puts the actions in a ModalFooter; `section` in a plain row. */
  layout?: 'modal' | 'section'
  className?: string
}

export function PreviewApply({
  title,
  summary,
  state,
  loadingLabel,
  failed,
  lines,
  empty,
  warnings = [],
  refusal,
  confirm,
  primary,
  secondary,
  back,
  layout = 'modal',
  className,
}: PreviewApplyProps) {
  const titleId = useId()
  const [checked, setChecked] = useState(false)
  const [seenState, setSeenState] = useState(state)
  if (seenState !== state) {
    setSeenState(state)
    if (state !== 'ready') setChecked(false)
  }

  const ready = state === 'ready'
  const busy = Boolean(primary?.busy || secondary?.busy)
  const Footer = layout === 'modal' ? ModalFooter : SectionFooter

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <section
        aria-labelledby={titleId}
        aria-busy={state === 'loading'}
        className="rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-4 py-3.5"
      >
        <h3 id={titleId} className="text-sm font-semibold text-[rgb(var(--text-primary))]">
          {title}
        </h3>
        {summary && <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{summary}</p>}
        <div className="mt-3" aria-live="polite">
          {state === 'loading' && (
            <div className="flex flex-col gap-2.5">
              <span className="sr-only">{loadingLabel}</span>
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          )}
          {state === 'failed' && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[rgb(var(--state-danger-fg))]">
              <span>{failed?.message}</span>
              {failed?.onRetry && (
                <Button variant="link" size="sm" className="h-auto px-0" onClick={failed.onRetry}>
                  {failed.retryLabel}
                </Button>
              )}
            </div>
          )}
          {ready &&
            (lines.length > 0 ? (
              <ul aria-labelledby={titleId} className="flex flex-col gap-2.5">
                {lines.map((line) => (
                  <li key={line.id} data-tone={line.tone} className="flex gap-2.5 text-sm">
                    <span aria-hidden="true" className={cn('mt-1.5 h-2 w-2 flex-none rounded-full', DOT_CLASS[line.tone])} />
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-[rgb(var(--text-primary))]">{line.label}</span>
                      {line.detail && <span className="text-xs text-[rgb(var(--text-secondary))]">{line.detail}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[rgb(var(--text-secondary))]">{empty}</p>
            ))}
        </div>
      </section>

      {ready && warnings.map((warning, i) => <InlineAlert key={i} variant="warning">{warning}</InlineAlert>)}
      {refusal}
      {ready && confirm && <Checkbox label={confirm.label} checked={checked} disabled={busy} onChange={(e) => setChecked(e.target.checked)} />}

      {(back || secondary || primary) && (
        <Footer>
          {back && (
            <Button variant="ghost" className="mr-auto" onClick={back.onClick} disabled={busy}>
              {back.label}
            </Button>
          )}
          {secondary && (
            <Button
              variant="outline"
              onClick={secondary.onClick}
              isLoading={secondary.busy}
              disabled={!ready || busy || secondary.disabled}
            >
              {secondary.label}
            </Button>
          )}
          {primary && (
            <Button
              variant={primary.danger ? 'danger' : 'primary'}
              onClick={primary.onClick}
              isLoading={primary.busy}
              disabled={!ready || busy || primary.disabled || (confirm !== undefined && !checked)}
            >
              {primary.label}
            </Button>
          )}
        </Footer>
      )}
    </div>
  )
}

function SectionFooter({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[rgb(var(--border-primary)/0.3)] pt-4">{children}</div>
}
