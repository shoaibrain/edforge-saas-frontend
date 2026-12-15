/**
 * Confirm deleting a discount rule. Invoices generated from now on stop
 * taking it; invoices already generated, drafts included, keep it.
 */
import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, useFocusTrap } from '@edforge/ui'
import type { DiscountRule } from '@edforge/types'
import { discountRuleRefusal } from './discount-rule-model'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

export interface DeleteDiscountRuleDialogProps {
  rule: DiscountRule
  isPending: boolean
  /** Deletes it; rejects with the API error when the server refuses. */
  onConfirm: () => Promise<void>
  onClose: () => void
}

export function DeleteDiscountRuleDialog({ rule, isPending, onConfirm, onClose }: DeleteDiscountRuleDialogProps) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`discountRules.delete.${key}`, vals(o))
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useFocusTrap(box, true)
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !isPending) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isPending, onClose])

  const confirm = async () => {
    setError(null)
    try {
      await onConfirm()
    } catch (err) {
      setError(discountRuleRefusal(err, t) ?? k('failed'))
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[rgb(var(--background-overlay)/0.40)] p-4 sm:pt-24">
      <div
        ref={box}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-discount-rule-title"
        aria-describedby="delete-discount-rule-text"
        className="w-full max-w-md space-y-4 rounded-xl bg-[rgb(var(--background-primary))] p-6 shadow-xl"
      >
        <h3 id="delete-discount-rule-title" className="text-base font-semibold text-[rgb(var(--text-primary))]">
          {k('title', { name: rule.name })}
        </h3>
        <p id="delete-discount-rule-text" className="text-sm text-[rgb(var(--text-secondary))]">
          {k('text')}
        </p>
        {error && (
          <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            {k('keep')}
          </Button>
          <Button variant="danger" onClick={() => void confirm()} disabled={isPending}>
            {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
            {k('confirm')}
          </Button>
        </div>
      </div>
    </div>
  )
}
