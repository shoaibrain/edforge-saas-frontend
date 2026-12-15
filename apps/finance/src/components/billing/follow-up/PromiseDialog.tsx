/**
 * Record a family's promise to pay: how much and by which day. The date is
 * capped at ninety days, the same rule the server enforces.
 */
import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, DateInput, useFocusTrap } from '@edforge/ui'
import { PROMISE_MAX_DAYS, promiseDateRange, promiseDateValid } from '../../../lib/follow-up'

export interface PromiseDialogProps {
  studentName: string
  owed: number
  /** The school's day, YYYY-MM-DD. */
  today: string
  calendarSystem?: string
  money: (n: number) => string
  /** Rejects with the API error when the server refuses. */
  onSave: (v: { amount: number; promisedDate: string; text?: string }) => Promise<void>
  onClose: () => void
}

const refusalCode = (err: unknown): string | undefined => {
  const e = err as { response?: { data?: { code?: unknown } }; code?: unknown } | null
  const fromBody = e?.response?.data?.code
  if (typeof fromBody === 'string') return fromBody
  return typeof e?.code === 'string' ? e.code : undefined
}

export function PromiseDialog({ studentName, owed, today, calendarSystem, money, onSave, onClose }: PromiseDialogProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`followUp.promise.${key}`, o)
  const [amountText, setAmountText] = useState(String(owed))
  const [date, setDate] = useState(today)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useFocusTrap(box, true)

  const amount = Number(amountText)
  const amountOk = Number.isFinite(amount) && amount > 0
  const dateOk = promiseDateValid(date, today)
  const { max } = promiseDateRange(today)

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [saving, onClose])

  const save = async () => {
    setError(null)
    setSaving(true)
    try {
      await onSave({ amount, promisedDate: date, text: note.trim() || undefined })
      onClose()
    } catch (err) {
      setError(refusalCode(err) === 'COLLECTION_PROMISE_DATE_INVALID' ? k('dateInvalid', { days: PROMISE_MAX_DAYS }) : k('failed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[rgb(var(--background-overlay)/0.40)] p-4 sm:pt-24">
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby="promise-dialog-title"
        className="w-full max-w-md space-y-4 rounded-xl bg-[rgb(var(--background-primary))] p-6 shadow-xl"
      >
        <h3 id="promise-dialog-title" className="text-base font-semibold text-[rgb(var(--text-primary))]">
          {k('title', { name: studentName })}
        </h3>
        <p className="text-sm text-[rgb(var(--text-secondary))]">{k('owed', { amount: money(owed) })}</p>

        <div className="space-y-1">
          <label htmlFor="promise-amount" className="block text-sm text-[rgb(var(--text-primary))]">
            {k('amount')}
          </label>
          <input
            id="promise-amount"
            type="number"
            inputMode="decimal"
            min={0}
            value={amountText}
            onChange={(ev) => setAmountText(ev.target.value)}
            className="h-11 w-full rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-3 text-sm text-[rgb(var(--text-primary))]"
          />
          {!amountOk && (
            <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
              {k('amountInvalid')}
            </p>
          )}
        </div>

        <DateInput
          id="promise-date"
          value={date}
          onChange={setDate}
          calendarSystem={calendarSystem}
          label={k('date')}
          error={dateOk ? undefined : k('dateInvalid', { days: PROMISE_MAX_DAYS })}
          today={today}
          max={max}
        />
        <p className="text-sm text-[rgb(var(--text-secondary))]">{k('dateHelp', { days: PROMISE_MAX_DAYS })}</p>

        <div className="space-y-1">
          <label htmlFor="promise-note" className="block text-sm text-[rgb(var(--text-primary))]">
            {k('note')}
          </label>
          <textarea
            id="promise-note"
            value={note}
            maxLength={300}
            rows={3}
            onChange={(ev) => setNote(ev.target.value)}
            className="w-full resize-none rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] p-3 text-sm text-[rgb(var(--text-primary))]"
          />
        </div>

        {error && (
          <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button className="min-h-11" variant="outline" onClick={onClose} disabled={saving}>
            {k('cancel')}
          </Button>
          <Button className="min-h-11" variant="primary" onClick={() => void save()} disabled={!amountOk || !dateOk || saving}>
            {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
            {k('save')}
          </Button>
        </div>
      </div>
    </div>
  )
}
