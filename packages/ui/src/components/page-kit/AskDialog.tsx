/**
 * The question asked before a change is made (design v2 `.dlg` / `.sheet`): a
 * title, what changes in plain words, anything to choose, then Cancel and the
 * answer at the trailing edge. A centred dialog on desktop and a bottom sheet
 * on phone and iPad. Both are an `alertdialog`, and neither closes while the
 * change is being made.
 */
import type { ReactNode } from 'react'
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react'
import { useTranslation } from 'react-i18next'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { Button } from '../Button'
import { Sheet } from '../Sheet'

export interface AskDialogProps {
  open: boolean
  title: string
  /** What changes, and who is told. */
  body: ReactNode
  /** Something to choose before answering. */
  children?: ReactNode
  /** Why the change wasn't made; the question stays open. */
  error?: string
  confirmLabel: string
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function AskDialog({ open, title, body, children, error, confirmLabel, busy, onConfirm, onCancel }: AskDialogProps) {
  // A landscape iPad is as wide as a desktop, and is drawn with the sheet.
  const wide = useBreakpoint() === 'desktop'
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const { t } = useTranslation('common')
  const content = (heading: ReactNode) => (
    <div className="flex flex-col gap-3">
      {heading}
      <div className="text-phone-footnote leading-4.5 text-text-secondary">{body}</div>
      {children}
      {error && (
        <p role="alert" className="m-0 rounded-xl bg-state-danger-bg px-3 py-2.5 text-phone-footnote leading-4.5 text-state-danger-fg">
          {error}
        </p>
      )}
      <div className="mt-1 flex justify-end gap-2">
        <Button variant="gray" data-autofocus onClick={onCancel} disabled={busy}>
          {t('cancel', { defaultValue: 'Cancel' })}
        </Button>
        <Button variant="filled" onClick={onConfirm} isLoading={busy}>
          {confirmLabel}
        </Button>
      </div>
    </div>
  )

  if (!wide || touch) {
    return (
      <Sheet open={open} onClose={onCancel} role="alertdialog" ariaLabel={title} closeDisabled={busy} height="auto">
        {content(<div className="ef-sheet-title">{title}</div>)}
      </Sheet>
    )
  }

  return (
    <Dialog open={open} role="alertdialog" onClose={() => !busy && onCancel()} className="fixed inset-0 z-50">
      <div className="ef-sheet-scrim" aria-hidden="true" />
      <div className="fixed inset-0 flex items-center justify-center overflow-y-auto p-4">
        {/* allow-arbitrary-spacing: the drawn question dialog is 440px wide */}
        <DialogPanel className="w-full max-w-[440px] rounded-[20px] bg-background-secondary p-6 shadow-modal">{content(
            <DialogTitle as="div" className="ef-sheet-title">
              {title}
            </DialogTitle>,
          )}</DialogPanel>
      </div>
    </Dialog>
  )
}
