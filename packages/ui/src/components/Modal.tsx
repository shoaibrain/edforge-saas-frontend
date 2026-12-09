/**
 * Modal Component
 *
 * Accessible modal dialog built with @headlessui/react.
 *
 * Features:
 * - Focus trap (Tab stays inside modal)
 * - Escape key to close
 * - Click outside to close (backdrop click)
 * - Animated backdrop and panel with smooth transitions
 * - Multiple size variants (sm, md, lg, xl, 2xl, full)
 * - Composable with ModalFooter for action buttons
 * - Phone (useIsPhone): renders as a bottom Sheet when opted in (`presentation="auto"`
 *   or `"panel"`); ModalFooter becomes a sticky footer so the primary action stays reachable
 * - Edit flows (`presentation="panel"`, S7-04): the phone's sheet becomes a side
 *   panel from 768 px (P-4: "edits open as side panels"), the Drawer's surface,
 *   with ModalFooter pinned to the panel's foot. Confirmations keep `auto`.
 *
 * @example Basic usage
 * ```tsx
 * import { Modal, ModalFooter, Button } from '@edforge/ui'
 *
 * function MyComponent() {
 *   const [isOpen, setIsOpen] = useState(false)
 *
 *   return (
 *     <>
 *       <Button onClick={() => setIsOpen(true)}>Open Modal</Button>
 *       <Modal
 *         open={isOpen}
 *         onClose={() => setIsOpen(false)}
 *         title="Confirm Action"
 *         description="Are you sure you want to proceed?"
 *       >
 *         <p>Modal content goes here...</p>
 *         <ModalFooter>
 *           <Button variant="outline" onClick={() => setIsOpen(false)}>
 *             Cancel
 *           </Button>
 *           <Button onClick={handleConfirm}>Confirm</Button>
 *         </ModalFooter>
 *       </Modal>
 *     </>
 *   )
 * }
 * ```
 *
 * @example Without close button
 * ```tsx
 * <Modal
 *   open={isOpen}
 *   onClose={() => setIsOpen(false)}
 *   title="Processing..."
 *   showCloseButton={false}
 * >
 *   <Spinner />
 * </Modal>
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
import { Drawer, type DrawerProps } from './Drawer'

// ============================================================================
// TYPES
// ============================================================================

export interface ModalProps {
  /** Whether the modal is open */
  open: boolean
  /** Callback when the modal should close (backdrop click, escape key, close button) */
  onClose: () => void
  /** Modal title displayed in the header (the dialog's accessible name) */
  title: ReactNode
  /** Optional description displayed below the title */
  description?: ReactNode
  /** Optional leading element (e.g. a tinted icon tile) left of the title */
  icon?: ReactNode
  /**
   * Pinned footer below a scrolling body (unlike ModalFooter, which scrolls
   * with the content). Use for long forms whose actions must stay visible.
   */
  footer?: ReactNode
  /**
   * Suppress every close path (Esc, backdrop, X button) — for the window
   * where closing would abandon an in-flight submission.
   * @default false
   */
  closeDisabled?: boolean
  /** Modal content */
  children: ReactNode
  /**
   * Size variant for the modal width
   * @default 'md'
   */
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full'
  /**
   * Whether to show the close button in the header
   * @default true
   */
  showCloseButton?: boolean
  /** Additional className for the dialog panel (dialog presentation only) */
  className?: string
  /**
   * How the modal is presented.
   * - `auto`: centred dialog off phones, bottom sheet on phones
   * - `dialog`: always the centred dialog
   * - `sheet`: always the bottom sheet
   * - `panel`: an edit flow: the bottom sheet on phones, a right-side panel
   *   from 768 px (tablet and desktop)
   * @default 'dialog' — sheet mode is opt-in per call site
   */
  presentation?: ModalPresentation
  /**
   * Sheet height in sheet presentation. Defaults from `size`:
   * sm/md/lg → `auto` (fits content), xl/2xl/full → `full`.
   */
  sheetHeight?: SheetHeight
}

export type ModalPresentation = 'auto' | 'dialog' | 'sheet' | 'panel'

export interface ModalFooterProps {
  /** Footer content (typically buttons) */
  children: ReactNode
  /** Additional className for the footer */
  className?: string
}

// ============================================================================
// SIZE CLASSES
// ============================================================================

const sizeClasses: Record<NonNullable<ModalProps['size']>, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  full: 'max-w-[calc(100vw-2rem)] max-h-[calc(100vh-2rem)]',
}

const FULL_HEIGHT_SIZES: ReadonlySet<NonNullable<ModalProps['size']>> = new Set(['xl', '2xl', 'full'])

/** The side panel's width for a dialog size: a panel is never narrower than 28 rem. */
const PANEL_SIZE: Record<NonNullable<ModalProps['size']>, NonNullable<DrawerProps['size']>> = {
  sm: 'md',
  md: 'md',
  lg: 'lg',
  xl: 'xl',
  '2xl': '2xl',
  full: '2xl',
}

/** True inside a Modal shown as a side panel: ModalFooter pins itself to the panel's foot. */
const InModalPanel = createContext(false)

// ============================================================================
// MODAL COMPONENT
// ============================================================================

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  size = 'md',
  showCloseButton = true,
  className,
  icon,
  footer,
  closeDisabled = false,
  presentation = 'dialog',
  sheetHeight,
}: ModalProps) {
  const isPhone = useIsPhone()
  const handleClose = closeDisabled ? () => undefined : onClose
  const asSheet = presentation === 'sheet' || ((presentation === 'auto' || presentation === 'panel') && isPhone)

  if (asSheet) {
    return (
      <Sheet
        open={open}
        onClose={onClose}
        title={title}
        description={description}
        icon={icon}
        footer={footer}
        closeDisabled={closeDisabled}
        height={sheetHeight ?? (FULL_HEIGHT_SIZES.has(size) ? 'full' : 'auto')}
        showCloseButton={showCloseButton}
        closeLabel="Close modal"
      >
        {children}
      </Sheet>
    )
  }

  if (presentation === 'panel') {
    return (
      <Drawer
        open={open}
        onClose={onClose}
        title={title}
        description={description}
        icon={icon}
        footer={footer}
        closeDisabled={closeDisabled}
        size={PANEL_SIZE[size]}
        showCloseButton={showCloseButton}
        className={className}
        presentation="drawer"
        closeLabel="Close modal"
      >
        <InModalPanel.Provider value>
          {/* The body fills the panel (a form inside it too), so ModalFooter sits at the panel's foot. */}
          <div className="flex min-h-full flex-col [&>form]:flex [&>form]:flex-1 [&>form]:flex-col">{children}</div>
        </InModalPanel.Provider>
      </Drawer>
    )
  }

  return (
    <Transition appear show={open} as={Fragment}>
      <Dialog onClose={handleClose} className="fixed inset-0 z-50">
        {/* Backdrop */}
        <TransitionChild
          as={Fragment}
          enter="ease-enter duration-base"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-exit duration-fast"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div
            className="fixed inset-0 bg-[rgb(var(--background-overlay)/0.50)] backdrop-blur-sm"
            aria-hidden="true"
          />
        </TransitionChild>

        {/* Full-screen container for centering */}
        <div className="fixed inset-0 flex items-center justify-center p-4 overflow-y-auto">
          <TransitionChild
            as={Fragment}
            enter="ease-enter duration-base"
            enterFrom="opacity-0 scale-95"
            enterTo="opacity-100 scale-100"
            leave="ease-exit duration-fast"
            leaveFrom="opacity-100 scale-100"
            leaveTo="opacity-0 scale-95"
          >
            <DialogPanel
              className={cn(
                'w-full',
                // A pinned footer needs a bounded panel with a scrolling body.
                footer && 'flex max-h-[85dvh] flex-col',
                sizeClasses[size],
                'bg-surface-primary rounded-xl shadow-modal',
                'border border-border-secondary',
                'transform transition-all',
                className
              )}
            >
              {/* Header */}
              <div className="flex flex-shrink-0 items-start justify-between gap-4 px-6 pt-6 pb-4 border-b border-border-secondary">
                <div className="flex min-w-0 items-center gap-3">
                  {icon && <div className="flex-shrink-0">{icon}</div>}
                  <div className="min-w-0">
                    <DialogTitle className="text-lg font-semibold text-text-primary">
                      {title}
                    </DialogTitle>
                    {description && (
                      <div className="mt-1 text-sm text-text-secondary">{description}</div>
                    )}
                  </div>
                </div>
                {showCloseButton && (
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={closeDisabled}
                    className={cn(
                      'p-1.5 rounded-lg text-text-tertiary flex-shrink-0',
                      'hover:text-text-primary hover:bg-surface-secondary',
                      'disabled:opacity-50 disabled:pointer-events-none',
                      focusRingInset,
                      'transition-colors'
                    )}
                    aria-label="Close modal"
                  >
                    <X className="w-5 h-5" />
                  </button>
                )}
              </div>

              {/* Content */}
              <div className={cn('px-6 py-4', footer && 'min-h-0 flex-1 overflow-y-auto')}>
                {children}
              </div>

              {/* Pinned footer */}
              {footer && (
                <div className="flex flex-shrink-0 items-center justify-end gap-3 px-6 py-4 border-t border-border-secondary bg-surface-secondary/50 rounded-b-xl">
                  {footer}
                </div>
              )}
            </DialogPanel>
          </TransitionChild>
        </div>
      </Dialog>
    </Transition>
  )
}

// ============================================================================
// MODAL FOOTER COMPONENT
// ============================================================================

/**
 * Modal Footer Component
 *
 * Standard footer layout for modal actions (Cancel/Submit buttons).
 * Should be placed as the last child of Modal content.
 *
 * @example
 * ```tsx
 * <Modal open={isOpen} onClose={handleClose} title="Confirm">
 *   <p>Are you sure?</p>
 *   <ModalFooter>
 *     <Button variant="outline" onClick={handleClose}>Cancel</Button>
 *     <Button onClick={handleConfirm}>Confirm</Button>
 *   </ModalFooter>
 * </Modal>
 * ```
 */
export function ModalFooter({ children, className }: ModalFooterProps) {
  const inSheet = useInSheet()
  const inPanel = useContext(InModalPanel)
  if (inPanel) {
    // The panel body pads 24 / 20 px and scrolls: the footer sits flush at its foot and stays there.
    // Sticky offsets count from inside that padding, so -bottom-5 lets no content show below the footer.
    return (
      <div
        data-modal-footer="panel"
        className={cn(
          'sticky -bottom-5 z-10 flex items-center justify-end gap-3 max-lg:[&_button]:min-h-11',
          'px-6 py-4 -mx-6 -mb-5 mt-auto',
          'border-t border-[rgb(var(--border-secondary)/0.4)]',
          'bg-surface-primary',
          className
        )}
      >
        {children}
      </div>
    )
  }
  if (inSheet) {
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
        'px-6 py-4 -mx-6 -mb-4 mt-4',
        'border-t border-border-secondary',
        'bg-surface-secondary/50 rounded-b-xl',
        className
      )}
    >
      {children}
    </div>
  )
}
