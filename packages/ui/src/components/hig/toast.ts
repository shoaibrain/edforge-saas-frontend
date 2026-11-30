/**
 * Toast with Undo (#717 spec §10.5). Toasts go through the `sonner` Toaster the
 * shell already mounts (a shared singleton), so every remote shares one stack.
 */
import { useCallback } from 'react'
import { toast } from 'sonner'
import { useHigLabels } from './labels'

export interface HigToastOptions {
  message: string
  /** One plain line under the message. */
  description?: string
  tone?: 'success' | 'error' | 'info'
  /** Offer Undo; called when tapped. */
  onUndo?: () => void
  /** @default 4000 ms, 6000 ms with Undo so there is time to reach it. */
  duration?: number
}

/** Shows a toast; returns its id so a caller can dismiss it. */
export function showHigToast(options: HigToastOptions, undoLabel = 'Undo'): string | number {
  const { message, description, tone = 'success', onUndo, duration } = options
  const show = tone === 'error' ? toast.error : tone === 'info' ? toast.info : toast.success
  return show(message, {
    description,
    duration: duration ?? (onUndo ? 6000 : 4000),
    action: onUndo ? { label: undoLabel, onClick: onUndo } : undefined,
  })
}

/** `show` with the Undo label in the user's language. */
export function useHigToast(): (options: HigToastOptions) => string | number {
  const labels = useHigLabels()
  return useCallback((options: HigToastOptions) => showHigToast(options, labels.undo), [labels.undo])
}
