/**
 * Where the app's one toaster sits (#976 QA P2). Save buttons, mark sheet
 * actions and drawer footers live at the bottom right, and a toast there
 * covered them; toasts now come in at the top: top right on a tablet or
 * desktop, top centre on a phone (upright or on its side), clear of the
 * status bar's safe area.
 */
import type { ToasterProps } from 'sonner'
import type { Breakpoint } from '@edforge/ui'

/** Below the phone's status bar / notch, with a small gap. */
export const TOAST_TOP_SAFE = 'calc(env(safe-area-inset-top, 0px) + 0.5rem)'

export function toasterPlacement(breakpoint: Breakpoint): Pick<ToasterProps, 'position' | 'offset' | 'mobileOffset'> {
  return breakpoint === 'phone'
    ? { position: 'top-center', offset: { top: TOAST_TOP_SAFE }, mobileOffset: { top: TOAST_TOP_SAFE } }
    : { position: 'top-right' }
}
