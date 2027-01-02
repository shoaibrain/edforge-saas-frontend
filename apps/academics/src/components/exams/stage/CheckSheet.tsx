/**
 * The side sheet of Check scores, as its drawing has it: a plain name in the
 * body face (not a heading) over the school's sheet ground, from the foot on a phone.
 */
import type { ReactNode } from 'react'
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react'
import { X } from 'lucide-react'

export function CheckSheet({ title, closeLabel, busy, onClose, children }: { title: string; closeLabel: string; busy?: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog open onClose={busy ? () => undefined : onClose} className="fixed inset-0 z-50">
      <div className="ef-sheet-scrim" aria-hidden="true" />
      <DialogPanel className="fixed inset-y-0 right-0 w-105 max-w-full overflow-y-auto bg-background-secondary p-5 text-text-primary shadow-[-12px_0_40px_color-mix(in_srgb,black_14%,transparent)] max-md:top-auto max-md:left-0 max-md:max-h-[86%] max-md:w-auto max-md:rounded-t-[18px] print:hidden">
        <div className="mb-2 flex items-center gap-3">
          <DialogTitle as="b" className="min-w-0 flex-1 text-phone-body leading-[1.3] font-semibold">{title}</DialogTitle>
          <button type="button" className="ef-sheet-close focus-visible:outline-2 focus-visible:outline-[rgb(var(--tint))]" aria-label={closeLabel} disabled={busy} onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </div>
        {children}
      </DialogPanel>
    </Dialog>
  )
}
