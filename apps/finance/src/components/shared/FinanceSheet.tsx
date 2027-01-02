/**
 * The money pages' own sheet (the finance drawings' `.f-sheet`): a titled
 * question with a close button and one full-width answer or two equal ones. A bottom sheet on a
 * phone, a centred 480 px panel on iPad and computer. Nothing closes it while
 * the answer is being saved.
 */
import type { ReactNode } from 'react'
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react'
import { CircleAlert, Loader2, X } from 'lucide-react'
import { Button, Sheet, cn, focusRing, useBreakpoint } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'

export interface FinanceSheetProps {
  title: string
  children: ReactNode
  /** Why the last try didn't save; the sheet stays open with everything in it. */
  failed?: { what: string; rest: string }
  /** Without it the sheet has one full-width answer; the close button is the way out. */
  cancelLabel?: string
  confirmLabel: string
  /** `danger` is a removal said in red words; `filled` the way forward, such as trying again; `plain` asks. */
  tone?: 'danger' | 'filled' | 'plain'
  confirmTestId?: string
  confirmDisabled?: boolean
  busy?: boolean
  onConfirm: () => void
  onClose: () => void
}

const ANSWER = 'h-11 flex-1 text-base leading-[1.4]'

export function FinanceSheet({ title, children, failed, cancelLabel, confirmLabel, tone = 'filled', confirmTestId, confirmDisabled, busy, onConfirm, onClose }: FinanceSheetProps) {
  const { t } = useTranslation('common')
  const phone = useBreakpoint() === 'phone'
  const close = () => {
    if (!busy) onClose()
  }
  const closeLabel = t('close', { defaultValue: 'Close' })

  const content = (heading: ReactNode) => (
    <div className="pb-4">
      <header className="flex items-center gap-2 pb-2 pl-5 pr-2.5 pt-1.5">
        {heading}
        <button type="button" onClick={close} disabled={busy} aria-label={closeLabel} className={cn('grid h-9 w-9 flex-none place-items-center rounded-full bg-background-tertiary text-text-secondary disabled:opacity-45 touch:h-11 touch:w-11', focusRing)}>
          <X aria-hidden="true" size={18} strokeWidth={1.75} />
        </button>
      </header>
      <div className="px-5 text-sm leading-[1.55] text-text-secondary">{children}</div>
      <div className="px-5 pt-2">
        {failed && (
          <p role="alert" className="mb-2.5 flex items-start gap-2 text-sm leading-[1.55] text-state-danger-fg">
            <CircleAlert aria-hidden="true" size={18} strokeWidth={1.75} className="mt-0.5 flex-none" />
            <span>
              <b>{failed.what}</b> {failed.rest}
            </span>
          </p>
        )}
        <div className="flex gap-2">
          {cancelLabel && (
            <Button variant="gray" className={ANSWER} onClick={close} disabled={busy}>
              {cancelLabel}
            </Button>
          )}
          <Button data-testid={confirmTestId} variant={tone === 'filled' ? 'filled' : 'gray'} className={cn(ANSWER, tone === 'danger' && 'text-state-danger-fg')} onClick={onConfirm} disabled={confirmDisabled || busy}>
            {busy && cancelLabel === undefined && <Loader2 aria-hidden="true" size={18} className="mr-1.5 animate-spin" />}
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
  const headingClass = 'm-0 min-w-0 flex-1 text-lg font-semibold leading-6.5 text-text-primary'

  if (phone) {
    return (
      // The drawn sheet stands clear of the screen's edges, rounded all round.
      <Sheet open onClose={close} ariaLabel={title} closeDisabled={busy} padded={false} panel="section" className="left-2! right-2! bottom-2! rounded-(--radius-sheet)!">
        {content(<h2 className={headingClass}>{title}</h2>)}
      </Sheet>
    )
  }

  return (
    <Dialog open onClose={close} className="fixed inset-0 z-50">
      <div className="ef-sheet-scrim" aria-hidden="true" />
      <div className="fixed inset-0 flex items-center justify-center overflow-y-auto p-4">
        <DialogPanel className={/* allow-arbitrary-spacing: the drawn finance sheet is 480px wide */ 'max-h-[calc(100dvh-60px)] w-full max-w-[480px] overflow-y-auto rounded-2xl bg-background-secondary shadow-modal'}>
          {content(
            <DialogTitle as="h2" className={headingClass}>
              {title}
            </DialogTitle>,
          )}
        </DialogPanel>
      </div>
    </Dialog>
  )
}
