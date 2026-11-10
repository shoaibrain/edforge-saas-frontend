/**
 * ConfirmationDialog Component
 *
 * A reusable confirmation dialog for destructive or important actions.
 * Built on @edforge/ui Modal: focus trap, Esc/backdrop close, and a bottom
 * sheet on phones. While `isLoading`, every close path is blocked so an
 * in-flight action can't be abandoned.
 */

import type { ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Button, Modal, ModalFooter, cn } from '@edforge/ui'

export interface ConfirmationDialogProps {
  /** Whether the dialog is open */
  open: boolean
  /** Called when the dialog should close */
  onClose: () => void
  /** Called when the user confirms the action */
  onConfirm: () => void | Promise<void>
  /** Dialog title */
  title: string
  /** Dialog description/message */
  description?: string
  /** Confirm button text */
  confirmText?: string
  /** Cancel button text */
  cancelText?: string
  /** Variant affects styling - destructive shows warning colors */
  variant?: 'default' | 'destructive'
  /** Whether the confirm action is in progress */
  isLoading?: boolean
  /** Custom icon to show */
  icon?: ReactNode
}

export function ConfirmationDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'default',
  isLoading = false,
  icon,
}: ConfirmationDialogProps) {
  const isDestructive = variant === 'destructive'

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="md"
      showCloseButton={false}
      closeDisabled={isLoading}
      icon={
        <div
          className={cn(
            'flex h-10 w-10 items-center justify-center rounded-full',
            isDestructive
              ? 'bg-[rgb(var(--state-danger-bg)/0.18)] dark:bg-[rgb(var(--state-danger-fg)/0.2)]'
              : 'bg-[rgb(var(--state-info-bg)/0.18)] dark:bg-[rgb(var(--state-info-fg)/0.2)]'
          )}
        >
          {icon || (
            <AlertTriangle
              className={cn(
                'h-5 w-5',
                isDestructive
                  ? 'text-[rgb(var(--state-danger-fg))]'
                  : 'text-[rgb(var(--action-secondary-fg))]'
              )}
            />
          )}
        </div>
      }
    >
      {description && <p className="text-sm text-text-secondary">{description}</p>}
      <ModalFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
          {cancelText}
        </Button>
        <Button
          type="button"
          variant={isDestructive ? 'danger' : 'primary'}
          onClick={() => void onConfirm()}
          disabled={isLoading}
          isLoading={isLoading}
        >
          {confirmText}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
