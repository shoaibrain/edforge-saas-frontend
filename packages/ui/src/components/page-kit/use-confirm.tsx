/**
 * useConfirm — the three confirm tiers behind one call (canvas ConfirmPattern):
 * `await confirm(options)` resolves true to go ahead, false on Cancel or Esc.
 * Tier 1 never asks: it runs `run`, then shows a toast whose Undo runs `undo`
 * (the inverse write). Tiers 2 and 3 open ConfirmSheet; render `sheet` once.
 * Impact counts come from data the screen already has; there is no dry run.
 */
import { useCallback, useRef, useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { useHigToast } from '../hig/toast'
import { ConfirmSheet, type ConfirmImpactItem } from './ConfirmSheet'

export interface ConfirmUndoOptions {
  tier: 1
  /** The toast line, e.g. "Holiday removed · 28 Mangsir". */
  message: string
  description?: string
  /** The write, awaited before the toast shows. */
  run?: () => unknown
  /** The inverse write, run when Undo is tapped. */
  undo: () => unknown
}

export interface ConfirmAlertOptions {
  tier: 2 | 3
  title: string
  body?: ReactNode
  impact?: ConfirmImpactItem[]
  /** A fix offered inside the alert; the alert stays open while it runs, and `onFix` shows its own errors. */
  fix?: { label: string; onFix: () => Promise<unknown> | unknown }
  caution?: ReactNode
  /** The verb on the red button, e.g. "Move and delete". */
  confirmLabel: string
  cancelLabel?: string
  /** Tier 3: what to type before the red button wakes. */
  confirmText?: string
  icon?: LucideIcon
}

export type ConfirmOptions = ConfirmUndoOptions | ConfirmAlertOptions

const UNDO_MS = 8000

export function useConfirm(): { confirm: (options: ConfirmOptions) => Promise<boolean>; sheet: ReactNode } {
  const toast = useHigToast()
  const [pending, setPending] = useState<ConfirmAlertOptions | null>(null)
  const [fixing, setFixing] = useState(false)
  const resolver = useRef<((ok: boolean) => void) | null>(null)

  const confirm = useCallback(
    async (options: ConfirmOptions): Promise<boolean> => {
      if (options.tier === 1) {
        await options.run?.()
        toast({ message: options.message, description: options.description, duration: UNDO_MS, onUndo: () => void options.undo() })
        return true
      }
      resolver.current?.(false)
      return new Promise<boolean>((resolve) => {
        resolver.current = resolve
        setFixing(false)
        setPending(options)
      })
    },
    [toast],
  )

  const finish = (ok: boolean) => {
    resolver.current?.(ok)
    resolver.current = null
    setPending(null)
  }

  const runFix = async () => {
    if (!pending?.fix) return
    setFixing(true)
    try {
      await pending.fix.onFix()
    } finally {
      setFixing(false)
    }
  }

  const sheet = (
    <ConfirmSheet
      open={pending !== null}
      tier={pending?.tier ?? 2}
      title={pending?.title ?? ''}
      body={pending?.body}
      impact={pending?.impact}
      fix={pending?.fix && { label: pending.fix.label, onFix: () => void runFix(), busy: fixing }}
      caution={pending?.caution}
      confirmText={pending?.confirmText}
      icon={pending?.icon}
      confirmLabel={pending?.confirmLabel ?? ''}
      cancelLabel={pending?.cancelLabel}
      onConfirm={() => finish(true)}
      onCancel={() => finish(false)}
    />
  )

  return { confirm, sheet }
}
