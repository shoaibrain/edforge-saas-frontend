/**
 * Drawer Component
 *
 * Accessible slide-over panel built with @headlessui/react.
 * Slides in from the right side of the screen.
 *
 * Features:
 * - Focus trap (Tab stays inside drawer)
 * - Escape key to close
 * - Click outside to close (backdrop click)
 * - Animated slide-in from right with smooth transitions
 * - The kit's 400px panel on desktop and iPad (shell.css .panel); a sheet on a phone
 * - Header with title + close button
 * - Scrollable body area
 * - Optional footer
 * - Phone (useIsPhone): renders as a full-height bottom Sheet when opted in
 *   (`presentation="auto"`); the pinned `footer` and DrawerFooter stay
 *   reachable above the home indicator
 *
 * @example Basic usage
 * ```tsx
 * import { Drawer, DrawerFooter, Button } from '@edforge/ui'
 *
 * function MyComponent() {
 *   const [isOpen, setIsOpen] = useState(false)
 *
 *   return (
 *     <>
 *       <Button onClick={() => setIsOpen(true)}>Open</Button>
 *       <Drawer
 *         open={isOpen}
 *         onClose={() => setIsOpen(false)}
 *         title="Edit Item"
 *       >
 *         <p>Drawer content...</p>
 *         <DrawerFooter>
 *           <Button variant="outline" onClick={() => setIsOpen(false)}>Cancel</Button>
 *           <Button onClick={handleSave}>Save</Button>
 *         </DrawerFooter>
 *       </Drawer>
 *     </>
 *   )
 * }
 * ```
 */

import { createContext, Fragment, useContext, type ReactNode } from 'react'
import {
  Dialog,
  DialogPanel,
  DialogTitle,
  Transition,
  TransitionChild,
} from '@headlessui/react'
import { X } from 'lucide-react'
import { cn, focusRingInset } from '../utils'
import { useIsPhone } from '../hooks/useBreakpoint'
import { Sheet, useInSheet, type SheetHeight } from './Sheet'

/** Inside the desktop and iPad panel: DrawerFooter becomes the panel's own foot (kit .panel-f). */
const PanelContext = createContext(false)

// ============================================================================
// TYPES
// ============================================================================

export interface DrawerProps {
  /** `div` for a panel the approved drawing draws as a plain box; the design check counts an aside's buttons as navigation. */
  panelElement?: 'aside' | 'div'
  /** Whether the drawer is open */
  open: boolean
  /** Callback when the drawer should close */
  onClose: () => void
  /** Drawer title displayed in the header (the dialog's accessible name) */
  title: ReactNode
  /** Optional description below the title */
  description?: ReactNode
  /** Optional leading element (e.g. a tinted icon tile) rendered left of the title */
  icon?: ReactNode
  /** Extra header controls (e.g. an actions menu), rendered before the close button */
  headerActions?: ReactNode
  /**
   * Pad the scrolling body. Turn off for edge-to-edge content (hero bands,
   * full-bleed lists) that brings its own padding.
   * @default true
   */
  padded?: boolean
  /**
   * `scroll` (default): the body is the scroll container.
   * `fill`: the body is a flex column with no padding or overflow, so the
   * children own their scroll area (`flex-1 overflow-y-auto`) and any pinned
   * footer (`shrink-0`) — for views that switch their own footer.
   */
  bodyLayout?: 'scroll' | 'fill'
  /** Drawer content */
  children: ReactNode
  /**
   * Whether to show the close button in the header
   * @default true
   */
  showCloseButton?: boolean
  /**
   * Pinned footer rendered below the scrollable body (unlike DrawerFooter,
   * which scrolls with the content).
   */
  footer?: ReactNode
  /**
   * Suppress every close path (Esc, backdrop, X button) — for the brief
   * window where closing would abandon an in-flight submission.
   * @default false
   */
  closeDisabled?: boolean
  /**
   * @deprecated The kit draws one panel width, 400px (shell.css .panel), so this has no effect. It stays only
   * until FinanceDrawerShell and RoomInspector are rebuilt on design 2; remove it with their last caller.
   */
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl'
  /** Additional className for the drawer panel (drawer presentation only) */
  className?: string
  /**
   * How the drawer is presented.
   * - `auto`: right-side drawer off phones, bottom sheet on phones
   * - `drawer`: always the side drawer
   * - `sheet`: always the bottom sheet
   * @default 'drawer' — sheet mode is opt-in per call site
   */
  presentation?: DrawerPresentation
  /** Sheet height in sheet presentation. @default 'full' */
  sheetHeight?: SheetHeight
  /** The close button's accessible name. @default 'Close drawer' */
  closeLabel?: string
  /**
   * Which edge the desktop and iPad panel opens from. 'left' keeps what the panel acts on in sight
   * (kit .panel.ae-sheet: it fades in from 24px off the left edge). @default 'right'
   */
  side?: 'right' | 'left'
  /** Off where the drawing leaves the page undimmed beside the panel. The side panel only; a sheet always dims. @default true */
  scrim?: boolean
}

export type DrawerPresentation = 'auto' | 'drawer' | 'sheet'

export interface DrawerFooterProps {
  children: ReactNode
  className?: string
}


// ============================================================================
// DRAWER COMPONENT
// ============================================================================

export function Drawer({
  open,
  onClose,
  title,
  description,
  icon,
  headerActions,
  padded = true,
  bodyLayout = 'scroll',
  children,
  showCloseButton = true,
  footer,
  closeDisabled = false,
  className,
  presentation = 'drawer',
  sheetHeight = 'full',
  closeLabel = 'Close drawer',
  side = 'right',
  panelElement = 'aside',
  scrim = true,
}: DrawerProps) {
  const isPhone = useIsPhone()
  const handleClose = closeDisabled ? () => undefined : onClose
  const asSheet = presentation === 'sheet' || (presentation === 'auto' && isPhone)

  if (asSheet) {
    return (
      <Sheet
        panelElement={panelElement}
        open={open}
        onClose={onClose}
        title={title}
        description={description}
        icon={icon}
        headerActions={headerActions}
        padded={padded}
        bodyLayout={bodyLayout}
        height={sheetHeight}
        footer={footer}
        showCloseButton={showCloseButton}
        closeLabel={closeLabel}
        closeDisabled={closeDisabled}
      >
        {children}
      </Sheet>
    )
  }

  return (
    <Transition appear show={open} as={Fragment}>
      <Dialog onClose={handleClose} className="fixed inset-0 z-50">
        <TransitionChild
          as={Fragment}
          enter="ef-sheet-fade-in"
          enterFrom="ef-sheet-fade-hidden"
          enterTo="ef-sheet-fade-shown"
          leave="ef-sheet-fade-out"
          leaveFrom="ef-sheet-fade-shown"
          leaveTo="ef-sheet-fade-hidden"
        >
          <div className={scrim ? 'ef-sheet-scrim' : 'fixed inset-0'} aria-hidden="true" />
        </TransitionChild>

        <TransitionChild
          as={Fragment}
          enter="ef-panel-slide-in"
          enterFrom={side === 'left' ? 'ef-panel-left-hidden' : 'ef-panel-slide-hidden'}
          enterTo="ef-panel-slide-shown"
          leave="ef-panel-slide-out"
          leaveFrom="ef-panel-slide-shown"
          leaveTo={side === 'left' ? 'ef-panel-left-hidden' : 'ef-panel-slide-hidden'}
        >
          <DialogPanel as={panelElement} role="none" className={cn('ef-panel print:hidden', side === 'left' && 'ef-panel--left', className)}>
            <div className="ef-sheet-head">
              {icon && <div className="flex-shrink-0">{icon}</div>}
              <div className="min-w-0 flex-1">
                <DialogTitle as="h2" className="ef-sheet-title">
                  {title}
                </DialogTitle>
                {description && <p className="ef-sheet-sub">{description}</p>}
              </div>
              {headerActions && <div className="flex flex-shrink-0 items-center gap-1">{headerActions}</div>}
              {showCloseButton && (
                <button
                  type="button"
                  onClick={onClose}
                  disabled={closeDisabled}
                  className={cn('ef-sheet-close', focusRingInset)}
                  aria-label={closeLabel}
                >
                  <X aria-hidden="true" />
                </button>
              )}
            </div>

            <PanelContext.Provider value={true}>
              <div
                className={cn(
                  'ef-sheet-body',
                  bodyLayout === 'fill' ? 'ef-sheet-body--fill' : padded && 'ef-sheet-body--padded',
                  footer && 'ef-sheet-body--with-footer',
                )}
              >
                {children}
              </div>
              {footer && <div className="ef-sheet-footer">{footer}</div>}
            </PanelContext.Provider>
          </DialogPanel>
        </TransitionChild>
      </Dialog>
    </Transition>
  )
}

// ============================================================================
// DRAWER FOOTER COMPONENT
// ============================================================================

export function DrawerFooter({ children, className }: DrawerFooterProps) {
  const inSheet = useInSheet()
  const inPanel = useContext(PanelContext)
  if (inSheet || inPanel) {
    return (
      <div
        className={cn(
          'ef-sheet-footer ef-sheet-footer--inline flex items-center justify-end gap-3',
          className
        )}
      >
        {children}
      </div>
    )
  }
  return (
    <div
      className={cn(
        'flex items-center justify-end gap-3',
        'px-6 py-4 -mx-6 -mb-5 mt-4',
        'border-t border-[rgb(var(--border-secondary)/0.4)]',
        'bg-surface-secondary/50',
        className
      )}
    >
      {children}
    </div>
  )
}
