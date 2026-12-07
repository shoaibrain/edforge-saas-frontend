/**
 * Retire, delete or bring back a fee, saying first what it does. Retiring
 * keeps every bill the fee made and stops new ones; only a fee that never
 * billed can be deleted (a billed fee is retired); a replaced price version
 * can't come back, so Bring back is only offered on a retired fee.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { Button, Field, Modal, ModalFooter, Textarea } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useDeleteFeeStructure, useUpdateFeeStructure } from '@edforge/finance-services'
import type { CatalogEntry } from '../../../lib/finance'

export function FeeActionDialog({ row, action, schoolId, money, onClose, onDone }: {
  row: CatalogEntry
  action: 'retire' | 'copies' | 'delete' | 'restore'
  schoolId: string
  money: (n: number) => string
  onClose: () => void
  onDone: () => void
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`feesPage.dialog.${key}`, o)
  const update = useUpdateFeeStructure(schoolId)
  const remove = useDeleteFeeStructure(schoolId)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const pending = update.isPending || remove.isPending
  // Copies of one fee are one row: retire and delete act on every copy; "copies" retires all but the one new bills use.
  const keep = row.fee.versionParentId ?? row.fee.id
  const targets =
    action === 'restore' ? [row.fee]
    : action === 'copies' ? row.members.filter((m) => m.isActive && (m.versionParentId ?? m.id) !== keep)
    : row.members.filter((m) => (action === 'delete' ? true : m.isActive))

  const run = async () => {
    setError(null)
    if ((action === 'retire' || action === 'copies') && reason.trim().length < 5) return setError(k('reasonRequired'))
    try {
      for (const fee of targets) {
        if (action === 'delete') await remove.mutateAsync(fee.id)
        else await update.mutateAsync({ id: fee.id, data: action === 'restore' ? { isActive: true } : { isActive: false, reason: reason.trim() } })
      }
      toast.success(k(`${action}Done`, { name: row.fee.name }))
      onDone()
    } catch (err) {
      const code = (err as { response?: { data?: { code?: string } } } | null)?.response?.data?.code
      setError(code === 'FEE_STRUCTURE_NOT_CURRENT' ? k('notCurrent') : k('failed'))
    }
  }

  // The shared Modal (S13-11): a sheet on a phone, the centred dialog from 768 px; it traps focus and closes on Escape.
  return (
    <Modal
      open
      presentation="auto"
      onClose={() => !pending && onClose()}
      closeDisabled={pending}
      title={k(`${action}Title`, { name: row.fee.name })}
      size="md"
    >
      <div className="space-y-4">
        <div>
          <p className="text-sm text-[rgb(var(--text-secondary))]">
            {action === 'retire' ? (row.usage && row.usage.invoices > 0 ? k('retireSub', { billed: money(row.usage.billed), count: row.usage.invoices }) : k('retireSub')) : action === 'copies' ? k('copiesSub', { count: targets.length }) : k(`${action}Sub`)}
          </p>
          {action !== 'copies' && new Set(targets.map((m) => m.versionParentId ?? m.id)).size > 1 && <p className="mt-2 text-sm text-[rgb(var(--text-secondary))]">{k('copies', { count: new Set(targets.map((m) => m.versionParentId ?? m.id)).size })}</p>}
          {action === 'retire' && !!row.usage && row.usage.drafts > 0 && <p className="mt-2 text-sm text-[rgb(var(--state-warning-fg))]">{k('drafts', { count: row.usage.drafts })}</p>}
        </div>
        {(action === 'retire' || action === 'copies') && (
          <Field controlId="fee-retire-reason" label={k('reason')} required>
            <Textarea rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        )}
        {error && <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">{error}</p>}
      </div>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={pending}>{k('cancel')}</Button>
        <Button variant={action === 'delete' ? 'danger' : 'primary'} onClick={() => void run()} disabled={pending}>
          {pending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
          {k(`${action}Confirm`)}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
