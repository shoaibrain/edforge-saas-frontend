/**
 * Sheet — bottom sheet, the phone presentation of every overlay.
 *
 * Used directly for phone-first surfaces (shell account / school / More
 * sheets, toolbar filter sheets) and by Modal and Drawer, which render
 * through it on phones when a call site opts in with `presentation="auto"`.
 *
 * Headless UI Dialog provides the focus trap, Esc, scrim close, scroll lock
 * and focus restoration. On top of that:
 * - `height="auto"` sizes to content (max 92dvh); `"full"` fills the screen
 *   below the safe area (forms, wizards).
 * - Swipe down on the handle/header to dismiss (never on the scrolling body).
 * - Safe-area aware: content and footers clear the home indicator.
 * - prefers-reduced-motion: no slide, and swipe is off.
 *
 * Styles: `.ef-sheet*` classes + `--sheet-*` tokens in @edforge/theme
 * (components.css), shared by the shell and every remote.
 *
 * @example
 * ```tsx
 * <Sheet open={open} onClose={close} title="Filters"
 *        footer={<Button onClick={apply}>Apply</Button>}>
 *   …
 * </Sheet>
 * ```
 */

import { createContext, Fragment, useContext, useMemo, useRef, type ReactNode } from 'react'
import { Dialog, DialogPanel, DialogTitle, Transition, TransitionChild } from '@headlessui/react'
import { X } from 'lucide-react'
import { cn, focusRingInset } from '../utils'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useSheetSwipe } from '../hooks/useSheetSwipe'
import { useSheetHistory } from '../hooks/useSheetHistory'

// ============================================================================
// CONTEXT — lets ModalFooter / DrawerFooter switch to the sticky sheet footer
// ============================================================================

const SheetPresentationContext = createContext(false)

/** True when rendered inside a Sheet (including Modal/Drawer in sheet mode). */
export function useInSheet(): boolean {
  return useContext(SheetPresentationContext)
}

export interface SheetNavigation {
  /** Navigate with this: true while the sheet holds a history entry (`closeOnBack`). */
  replace: boolean
  /** Close the sheet for a navigation that takes over its history entry, so Back returns to the page under it. */
  closeForNavigation: () => void
}

const OUTSIDE_SHEET: SheetNavigation = { replace: false, closeForNavigation: () => undefined }
const SheetNavigationContext = createContext<SheetNavigation>(OUTSIDE_SHEET)

/**
 * For a row inside a sheet that navigates away (SH-01):
 * `nav.closeForNavigation(); navigate({ to, replace: nav.replace })`.
 * Outside a sheet, `replace` is false and closing does nothing.
 */
export function useSheetNavigation(): SheetNavigation {
  return useContext(SheetNavigationContext)
}

// ============================================================================
// TYPES
// ============================================================================

export type SheetHeight = 'auto' | 'full'

/**
 * `default`: the cell-coloured sheet with the 40px handle.
 * `grouped`: the phone experience's grouped sheet (#756 §6.5, §6.6): the
 * grouped page background under inset cards, a 28px radius and the slim
 * 36 × 5 grabber. The filter sheet and the account sheet use it.
 */
export type SheetAppearance = 'default' | 'grouped'

export interface SheetProps {
  open: boolean
  /** Called on Esc, scrim tap, close button, or a dismissing swipe. */
  onClose: () => void
  /** Header title (rendered as the dialog's accessible name). */
  title?: ReactNode
  /** Accessible name when there is no visible title. */
  ariaLabel?: string
  /** Optional text below the title. */
  description?: ReactNode
  /** Optional leading element left of the title (e.g. an icon tile). */
  icon?: ReactNode
  /** Extra header controls (e.g. an actions menu), rendered before the close button. */
  headerActions?: ReactNode
  /**
   * `auto` sizes to content (max 92dvh); `full` fills the screen below the
   * safe area.
   * @default 'auto'
   */
  height?: SheetHeight
  /** @default 'default' */
  appearance?: SheetAppearance
  /** Pinned footer below the scrolling body; clears the home indicator. */
  footer?: ReactNode
  /**
   * Show the close (X) button in the header. Only applies when there is a
   * header (title present).
   * @default true
   */
  showCloseButton?: boolean
  /** Accessible label for the close button. @default 'Close' */
  closeLabel?: string
  /**
   * Suppress every close path (Esc, scrim, X, swipe) — for in-flight
   * submissions.
   * @default false
   */
  closeDisabled?: boolean
  /**
   * Pad the body (1rem). Turn off for edge-to-edge content such as menus
   * and lists that bring their own row padding.
   * @default true
   */
  padded?: boolean
  children: ReactNode
  /** Extra className for the sheet panel. */
  className?: string
  /** Extra className for the scrolling body. */
  bodyClassName?: string
  /**
   * `scroll` (default): the body is the scroll container.
   * `fill`: the body is a flex column with no padding or overflow, so the
   * children own their scroll area (`flex-1 overflow-y-auto`) and any pinned
   * footer (`shrink-0`) — for views that switch their own footer.
   */
  bodyLayout?: 'scroll' | 'fill'
  /**
   * Android back (and browser back) closes the sheet instead of leaving the
   * page. Opt-in while call sites migrate (#717 PR-A).
   * @default false
   */
  closeOnBack?: boolean
  /** `alertdialog` for a confirmation that interrupts. @default 'dialog' */
  role?: 'dialog' | 'alertdialog'
}

// ============================================================================
// COMPONENT
// ============================================================================

export function Sheet({
  open,
  onClose,
  title,
  ariaLabel,
  description,
  icon,
  headerActions,
  height = 'auto',
  appearance = 'default',
  footer,
  showCloseButton = true,
  closeLabel = 'Close',
  closeDisabled = false,
  padded = true,
  children,
  className,
  bodyClassName,
  bodyLayout = 'scroll',
  closeOnBack = false,
  role = 'dialog',
}: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const handleClose = closeDisabled ? () => undefined : onClose
  const holdsEntry = open && closeOnBack && !closeDisabled
  const leaveForNavigation = useSheetHistory(holdsEntry, onClose)
  const navigation = useMemo<SheetNavigation>(
    () => ({
      replace: holdsEntry,
      closeForNavigation: () => {
        if (holdsEntry) leaveForNavigation()
        onClose()
      },
    }),
    [holdsEntry, leaveForNavigation, onClose],
  )
  const swipe = useSheetSwipe(panelRef, {
    enabled: !closeDisabled && !reducedMotion,
    onDismiss: onClose,
  })

  return (
    <Transition appear show={open} as={Fragment}>
      <Dialog
        onClose={handleClose}
        role={role}
        aria-label={title ? undefined : ariaLabel}
        // While it slides away, the closing sheet must not take taps meant for the page under it.
        className={cn('fixed inset-0 z-50', !open && 'pointer-events-none')}
      >
        <TransitionChild
          as={Fragment}
          enter="ef-sheet-fade"
          enterFrom="ef-sheet-fade-hidden"
          enterTo="ef-sheet-fade-shown"
          leave="ef-sheet-fade"
          leaveFrom="ef-sheet-fade-shown"
          leaveTo="ef-sheet-fade-hidden"
        >
          <div className="ef-sheet-scrim" aria-hidden="true" />
        </TransitionChild>

        <TransitionChild
          as={Fragment}
          enter="ef-sheet-slide"
          enterFrom="ef-sheet-slide-hidden"
          enterTo="ef-sheet-slide-shown"
          leave="ef-sheet-slide"
          leaveFrom="ef-sheet-slide-shown"
          leaveTo="ef-sheet-slide-hidden"
        >
          <DialogPanel
            ref={panelRef}
            data-sheet=""
            data-height={height}
            data-appearance={appearance === 'grouped' ? 'grouped' : undefined}
            className={cn('ef-sheet', className)}
          >
            {/* Grab zone: handle + header start a swipe-to-dismiss. */}
            <div className="ef-sheet-grab" data-sheet-grab="" {...swipe}>
              <div className="ef-sheet-handle" aria-hidden="true" />
              {title && (
                <div className="flex items-start justify-between gap-3 px-4 pt-1 pb-3 border-b border-[rgb(var(--border-secondary)/0.4)]">
                  <div className="flex flex-1 items-center gap-3 min-w-0">
                    {icon && <div className="flex-shrink-0">{icon}</div>}
                    <div className="min-w-0">
                      <DialogTitle className="text-base font-semibold text-text-primary">
                        {title}
                      </DialogTitle>
                      {description && (
                        <div className="mt-0.5 text-sm text-text-secondary">{description}</div>
                      )}
                    </div>
                  </div>
                  {headerActions && (
                    <div className="flex flex-shrink-0 items-center gap-1">{headerActions}</div>
                  )}
                  {showCloseButton && (
                    <button
                      type="button"
                      onClick={onClose}
                      disabled={closeDisabled}
                      className={cn(
                        // 44px touch target; the icon stays 20px.
                        '-me-2 -mt-1 flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg text-text-tertiary',
                        'hover:text-text-primary hover:bg-surface-secondary',
                        'disabled:opacity-50 disabled:pointer-events-none',
                        focusRingInset,
                        'transition-colors',
                      )}
                      aria-label={closeLabel}
                    >
                      <X className="w-5 h-5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            <SheetPresentationContext.Provider value={true}>
              <SheetNavigationContext.Provider value={navigation}>
                <div
                  className={cn(
                    'ef-sheet-body',
                    bodyLayout === 'fill' ? 'ef-sheet-body--fill' : padded && 'ef-sheet-body--padded',
                    footer && 'ef-sheet-body--with-footer',
                    bodyClassName,
                  )}
                >
                  {children}
                </div>
                {footer && (
                  <div className="ef-sheet-footer flex items-center justify-end gap-3">{footer}</div>
                )}
              </SheetNavigationContext.Provider>
            </SheetPresentationContext.Provider>
          </DialogPanel>
        </TransitionChild>
      </Dialog>
    </Transition>
  )
}
