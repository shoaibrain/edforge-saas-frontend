/**
 * Set or change a child's previous dues (what they owed before EdForge).
 * Lowering it is a concession: only a principal or an admin may. An account
 * that already has invoices or payments needs a note and a second confirm
 * (OPENING_BALANCE_HAS_HISTORY). The same rules as Edit student in Academics.
 */
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { Button, DateInput, Field, Input, Textarea, useFocusTrap } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useIsConcessionApprover } from '@edforge/abac'
import { useSetOpeningBalance } from '@edforge/finance-services'
import type { StudentAccount } from '@edforge/types'
import { sanitizeAmountInput } from '../../../utils/amount'

function refusalOf(error: unknown): { code?: string; params?: Record<string, unknown> } {
  const data = (error as { response?: { data?: { code?: string; params?: Record<string, unknown> } } } | null)?.response?.data
  return { code: data?.code, params: data?.params }
}

export function PreviousDuesDialog({ account, schoolId, today, calendarSystem, money, onClose }: {
  account: StudentAccount
  schoolId: string
  today: string
  calendarSystem?: string
  money: (n: number) => string
  onClose: () => void
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountPage.dues.${key}`, o)
  const approver = useIsConcessionApprover(schoolId)
  const mutation = useSetOpeningBalance(schoolId)
  const [amount, setAmount] = useState(account.openingBalance !== undefined ? String(account.openingBalance) : '')
  const [asOf, setAsOf] = useState(account.openingBalanceAsOf ?? today)
  const [note, setNote] = useState(account.openingBalanceNote ?? '')
  const [history, setHistory] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const keyRef = useRef<{ signature: string; key: string } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useFocusTrap(box, true)
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && !mutation.isPending) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mutation.isPending, onClose])
  const value = Number(amount.replace(/,/g, ''))
  const lowering = account.openingBalance !== undefined && value < account.openingBalance

  const save = async () => {
    setError(null)
    if (!(value >= 0) || amount.trim() === '') return setError(k('amountRequired'))
    if (lowering && !approver) return setError(k('approverOnly'))
    if (asOf > today) return setError(k('future'))
    if (history && !note.trim()) return setError(k('noteRequired'))
    const payload = { amount: value, asOf, note: note.trim() || undefined, ...(history && { confirmExistingHistory: true }) }
    const signature = JSON.stringify([account.id, payload])
    if (keyRef.current?.signature !== signature) keyRef.current = { signature, key: crypto.randomUUID() }
    try {
      await mutation.mutateAsync({ accountId: account.id, idempotencyKey: keyRef.current.key, payload })
      toast.success(k('saved'))
      onClose()
    } catch (err) {
      const { code, params } = refusalOf(err)
      if (code === 'IDEMPOTENCY_KEY_REUSED') keyRef.current = null
      if (code === 'OPENING_BALANCE_HAS_HISTORY' || code === 'OPENING_BALANCE_NOTE_REQUIRED') {
        setHistory(true)
        return setError(k('history'))
      }
      if (code === 'OPENING_BALANCE_BELOW_SETTLED') return setError(k('belowSettled', { amount: money(Number(params?.settled ?? 0)) }))
      if (code === 'APPROVER_REQUIRED') return setError(k('approverOnly'))
      if (code === 'OPENING_BALANCE_ASOF_FUTURE') return setError(k('future'))
      setError(k('failed'))
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[rgb(var(--background-overlay)/0.40)] p-4 sm:pt-24">
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="previous-dues-title" className="w-full max-w-md space-y-4 rounded-xl bg-[rgb(var(--background-primary))] p-6 shadow-xl">
        <div>
          <h3 id="previous-dues-title" className="text-base font-semibold text-[rgb(var(--text-primary))]">{k('title')}</h3>
          <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">{k('sub')}</p>
        </div>
        <Field controlId="previous-dues-amount" label={k('amount')} required helperText={lowering && !approver ? k('approverOnly') : undefined}>
          <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(sanitizeAmountInput(e.target.value, amount))} />
        </Field>
        {account.openingBalance !== undefined && amount.trim() !== '' && value !== account.openingBalance && (
          <p className="text-sm text-[rgb(var(--state-warning-fg))]">{k('revise', { from: money(account.openingBalance), to: money(value) })}</p>
        )}
        <DateInput id="previous-dues-asof" label={k('asOf')} value={asOf} onChange={setAsOf} calendarSystem={calendarSystem} today={today} max={today} />
        <Field controlId="previous-dues-note" label={k('note')} required={history} optionalText={t('agreementNew.optional')}>
          <Textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error && <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>{k('cancel')}</Button>
          <Button onClick={() => void save()} disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
            {history ? k('confirm') : k('save')}
          </Button>
        </div>
      </div>
    </div>
  )
}
