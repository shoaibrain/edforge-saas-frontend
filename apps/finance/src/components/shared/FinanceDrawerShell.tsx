/**
 * FinanceDrawerShell — the finance drawer chrome from the detail/export
 * prototypes: tinted icon tile + title + subtitle header, scrollable body,
 * pinned footer. Built on @edforge/ui Drawer (headlessui Dialog), so focus
 * trap, Esc-to-close, backdrop click, and portal rendering come for free.
 *
 * Used by RecordPaymentDrawer, the bulk-PDF-export drawers, and the bulk
 * action drawers (send receipts/reminders/statements, void, adjust balance),
 * which pick a `tone` for the header tile. On phones it renders as a
 * full-height bottom sheet (via Drawer).
 */

import type { ReactNode } from 'react'
import { Drawer, cn, type DrawerProps } from '@edforge/ui'

export type FinanceDrawerTone = 'success' | 'info' | 'warning' | 'danger'

// Full class strings (not interpolated) so Tailwind's scanner sees them.
const TONE_TILE: Record<FinanceDrawerTone, string> = {
  success:
    'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))] border-[rgb(var(--state-success-border)/0.4)]',
  info: 'bg-[rgb(var(--state-info-bg))] text-[rgb(var(--state-info-fg))] border-[rgb(var(--state-info-border)/0.4)]',
  warning:
    'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))] border-[rgb(var(--state-warning-border)/0.4)]',
  danger:
    'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))] border-[rgb(var(--state-danger-border)/0.4)]',
}

const TONE_SPINNER: Record<FinanceDrawerTone, string> = {
  success:
    'border-[rgb(var(--state-success-border)/0.2)] border-t-[rgb(var(--state-success-border))]',
  info: 'border-[rgb(var(--state-info-border)/0.2)] border-t-[rgb(var(--state-info-border))]',
  warning:
    'border-[rgb(var(--state-warning-border)/0.2)] border-t-[rgb(var(--state-warning-border))]',
  danger:
    'border-[rgb(var(--state-danger-border)/0.2)] border-t-[rgb(var(--state-danger-border))]',
}

export interface FinanceDrawerShellProps {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  /** Sized lucide element rendered inside the tinted header tile. */
  icon: ReactNode
  /**
   * Header tile tint — matches the action's intent (send = info, adjust =
   * warning, void = danger).
   * @default 'success'
   */
  tone?: FinanceDrawerTone
  /** Panel width. @default 'lg' */
  size?: DrawerProps['size']
  /** Spin an accent ring around the icon tile while a background job runs. */
  iconBusy?: boolean
  /** Pinned footer (action buttons). */
  footer?: ReactNode
  /** Block every close path during an in-flight kickoff. */
  closeDisabled?: boolean
  children: ReactNode
}

export function FinanceDrawerShell({
  open,
  onClose,
  title,
  subtitle,
  icon,
  tone = 'success',
  size = 'lg',
  iconBusy = false,
  footer,
  closeDisabled = false,
  children,
}: FinanceDrawerShellProps) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={title}
      description={subtitle}
      size={size}
      footer={footer}
      closeDisabled={closeDisabled}
      icon={
        <span
          className={cn(
            'relative grid h-10 w-10 place-items-center rounded-lg border',
            TONE_TILE[tone]
          )}
        >
          {icon}
          {iconBusy && (
            <span
              className={cn(
                'absolute inset-0.5 rounded-full border-2 motion-safe:animate-spin motion-reduce:hidden',
                TONE_SPINNER[tone]
              )}
              aria-hidden="true"
            />
          )}
        </span>
      }
    >
      {children}
    </Drawer>
  )
}
