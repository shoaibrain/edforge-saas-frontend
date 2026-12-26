/**
 * The jobs of Fee setup that open over the page: stop charging a fee, delete
 * one that was never on an invoice, bring a stopped one back, and pick the
 * school year. Each says first what it does.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { Check, TriangleAlert } from 'lucide-react'
import { Button, Sheet, cn, focusRingInset } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useDeleteFeeStructure, useUpdateFeeStructure } from '@edforge/finance-services'
import { perBill, type CatalogEntry } from '../../../lib/finance'

const failure = (err: unknown) => ((err as { response?: { data?: { code?: string } } } | null)?.response?.data?.code === 'FEE_STRUCTURE_NOT_CURRENT' ? 'notCurrent' : 'failed')

export function EndFeeSheet({ row, action, schoolId, onClose, onDone }: { row: CatalogEntry; action: 'stop' | 'delete'; schoolId: string; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`feesPage.end.${key}`, o)
  const update = useUpdateFeeStructure(schoolId)
  const remove = useDeleteFeeStructure(schoolId)
  const [error, setError] = useState<string | null>(null)
  const pending = update.isPending || remove.isPending
  const usage = row.usage
  const name = row.fee.name

  // Copies of one fee are one row, so every copy goes with it.
  const run = async () => {
    setError(null)
    try {
      for (const fee of row.members) {
        if (action === 'delete') await remove.mutateAsync(fee.id)
        else if (fee.isActive) await update.mutateAsync({ id: fee.id, data: { isActive: false } })
      }
      toast.success(k(`${action}Done`, { name }))
      onDone()
    } catch (err) {
      setError(k(failure(err)))
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      closeDisabled={pending}
      className="ef-sheet--card"
      title={k(`${action}Title`, { name })}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" disabled={pending} onClick={onClose}>{k('back')}</Button>
          <Button className="flex-1" isLoading={pending} onClick={() => void run()}>{k(`${action}Confirm`)}</Button>
        </div>
      }
    >
      <div className="space-y-3 text-sm text-[rgb(var(--text-secondary))]">
        {action === 'delete' ? (
          <p className="m-0">{k('deleteSub')}</p>
        ) : (
          <>
            <p className="m-0">{`${usage && usage.students > 0 ? k('stopCount', { count: usage.students }) : k('stopNext')} ${k('stopKeeps')}`}</p>
            {(!usage || usage.drafts > 0) && (
              <p role="note" className="m-0 flex gap-2.5 text-[rgb(var(--state-warning-fg))]">
                <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 flex-none" />
                <span>{usage ? k('drafts', { count: usage.drafts }) : k('draftsUnknown')}</span>
              </p>
            )}
          </>
        )}
        {error && <p role="alert" className="m-0 text-[rgb(var(--state-danger-fg))]">{error}</p>}
      </div>
    </Sheet>
  )
}

export function StoppedFeesSheet({ rows, schoolId, money, onClose }: { rows: readonly CatalogEntry[]; schoolId: string; money: (n: number) => string; onClose: () => void }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`feesPage.end.${key}`, o)
  const update = useUpdateFeeStructure(schoolId)
  const [error, setError] = useState<string | null>(null)

  const restore = async (row: CatalogEntry) => {
    setError(null)
    try {
      await update.mutateAsync({ id: row.fee.id, data: { isActive: true } })
      toast.success(k('restoreDone', { name: row.fee.name }))
      onClose()
    } catch (err) {
      setError(k(failure(err)))
    }
  }

  return (
    <Sheet open onClose={onClose} closeDisabled={update.isPending} className="ef-sheet--card" title={k('stoppedTitle')}>
      <div className="ef-group overflow-hidden rounded-xl bg-background-secondary">
        {rows.map((row) => (
          <div key={row.key} className="flex min-h-14 items-center gap-3 px-4 py-2">
            <span className="min-w-0 flex-1">
              <span className="block text-base font-medium text-text-primary">{row.fee.name}</span>
              <span className="block text-phone-footnote text-text-secondary">{`${t(`feesPage.byGrade.how.${row.fee.frequency}`)}, ${money(perBill(row.fee))}`}</span>
            </span>
            <Button variant="ghost" disabled={update.isPending} onClick={() => void restore(row)}>{k('restore')}</Button>
          </div>
        ))}
      </div>
      {error && <p role="alert" className="mt-3 mb-0 text-sm text-[rgb(var(--state-danger-fg))]">{error}</p>}
    </Sheet>
  )
}

export interface SchoolYearChoice {
  id: string
  label: string
  state: 'current' | 'ended' | 'coming'
}

export function YearSheet({ years, value, onPick, onClose }: { years: readonly SchoolYearChoice[]; value: string; onPick: (id: string) => void; onClose: () => void }) {
  const { t } = useTranslation('payments')
  const k = (key: string) => t(`feesPage.year.${key}`)
  return (
    <Sheet open onClose={onClose} className="ef-sheet--card" title={k('sheet')}>
      <div role="radiogroup" aria-label={k('sheet')} className="ef-group overflow-hidden rounded-xl bg-background-secondary">
        {years.map((y) => (
          <button key={y.id} type="button" role="radio" aria-checked={y.id === value} onClick={() => onPick(y.id)} className={cn('ef-press flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left', focusRingInset)}>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-medium text-text-primary">{y.label}</span>
              <span className="block text-phone-footnote text-text-secondary">{k(y.state)}</span>
            </span>
            {y.id === value && <Check aria-hidden="true" className="h-4.5 w-4.5 flex-none text-[rgb(var(--tint))]" />}
          </button>
        ))}
      </div>
    </Sheet>
  )
}
