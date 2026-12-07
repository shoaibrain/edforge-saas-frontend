/**
 * The centred confirmation every lifecycle step, delete, publish and discard
 * uses (canvas `ap-sheet` + `ex-checks`): an `alertdialog` with a title, the
 * consequence in plain words, the checks that apply, and two equal buttons.
 * Focus is trapped while open and returns to the opener when it closes.
 *
 * `presentation="auto"` (as Modal's, S13-10) makes it a bottom sheet on phones
 * and the centred dialog from 768 px (#717 F0b; `"sheet"` is the older name): the
 * checks list and two equal buttons at the bottom. `"alert"` (the default)
 * keeps the centred alertdialog everywhere, for a rare irreversible action.
 */
import { Fragment, type ReactNode } from 'react'
import { Dialog, DialogPanel, DialogTitle, Description, Transition, TransitionChild } from '@headlessui/react'
import { Loader2 } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { useIsPhone } from '../../hooks/useBreakpoint'
import { Sheet } from '../Sheet'
import { CheckList, type CheckItem, type CheckStatus } from '../guided-form/CheckList'

export interface ConfirmSheetProps {
  open: boolean
  title: string
  body: ReactNode
  checks?: CheckItem[]
  checksLabel?: string
  checkStatusLabels?: Record<CheckStatus, string>
  confirmLabel: string
  cancelLabel: string
  tone?: 'primary' | 'danger'
  busy?: boolean
  /** Shown under the body while the step runs, e.g. "Publishing cards 12 of 32…". */
  progress?: ReactNode
  /** A failure or partial result that keeps the sheet open. */
  error?: ReactNode
  confirmDisabled?: boolean
  onConfirm: () => void
  onCancel: () => void
  /** `sheet`: a bottom sheet on phones. `alert`: the centred alertdialog everywhere. @default 'alert' */
  presentation?: 'auto' | 'sheet' | 'alert'
}

const BTN = 'inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50'

export function ConfirmSheet({ open, title, body, checks, checksLabel, checkStatusLabels, confirmLabel, cancelLabel, tone = 'primary', busy, progress, error, confirmDisabled, onConfirm, onCancel, presentation = 'alert' }: ConfirmSheetProps) {
  const isPhone = useIsPhone()
  const details = (
    <>
      {checks && checks.length > 0 && <CheckList className="text-left" items={checks} label={checksLabel ?? title} statusLabels={checkStatusLabels} />}
      {progress && (
        <p role="status" className="text-sm font-medium text-[rgb(var(--text-primary))]">
          {progress}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-[rgb(var(--state-danger-bg))] px-3 py-2.5 text-left text-sm text-[rgb(var(--state-danger-fg))]">
          {error}
        </p>
      )}
    </>
  )
  const buttons = (
    <div className="grid w-full grid-cols-2 gap-2">
      <button type="button" className={cn(BTN, focusRing, 'border border-[rgb(var(--border-primary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]')} onClick={onCancel} disabled={busy}>
        {cancelLabel}
      </button>
      <button
        type="button"
        className={cn(
          BTN,
          focusRing,
          tone === 'danger'
            ? 'bg-[rgb(var(--action-danger-bg))] text-[rgb(var(--action-danger-fg))]'
            : 'bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))]',
        )}
        onClick={onConfirm}
        disabled={busy || confirmDisabled}
        aria-busy={busy || undefined}
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {confirmLabel}
      </button>
    </div>
  )

  if ((presentation === 'auto' || presentation === 'sheet') && isPhone) {
    return (
      <Sheet open={open} onClose={onCancel} title={title} height="auto" closeDisabled={busy} showCloseButton={false} footer={buttons}>
        <div className="flex flex-col gap-3.5">
          <div className="text-sm text-[rgb(var(--text-secondary))]">{body}</div>
          {details}
        </div>
      </Sheet>
    )
  }

  return (
    <Transition show={open} as={Fragment}>
      <Dialog role="alertdialog" onClose={() => !busy && onCancel()} className="relative z-50">
        <TransitionChild as={Fragment} enter="ease-enter duration-base" enterFrom="opacity-0" enterTo="opacity-100" leave="ease-exit duration-fast" leaveFrom="opacity-100" leaveTo="opacity-0">
          <div className="fixed inset-0 bg-[rgb(var(--background-overlay)/0.5)] backdrop-blur-sm" aria-hidden="true" />
        </TransitionChild>
        <div className="fixed inset-0 flex items-center justify-center overflow-y-auto p-4">
          <TransitionChild as={Fragment} enter="ease-enter duration-base" enterFrom="opacity-0 scale-95" enterTo="opacity-100 scale-100" leave="ease-exit duration-fast" leaveFrom="opacity-100 scale-100" leaveTo="opacity-0 scale-95">
            <DialogPanel className="flex w-full max-w-lg flex-col gap-3.5 rounded-3xl bg-[rgb(var(--background-secondary))] p-6 text-center shadow-modal">
              <DialogTitle className="text-xl font-semibold text-[rgb(var(--text-primary))]">{title}</DialogTitle>
              <Description as="div" className="text-sm text-[rgb(var(--text-secondary))]">
                {body}
              </Description>
              {details}
              <div className="mt-1">{buttons}</div>
            </DialogPanel>
          </TransitionChild>
        </div>
      </Dialog>
    </Transition>
  )
}
