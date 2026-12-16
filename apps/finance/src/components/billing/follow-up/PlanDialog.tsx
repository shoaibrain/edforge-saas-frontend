/**
 * Make an instalment plan for a family (edforge#1875): the balance split evenly into
 * dated parts. The server checks the plan again; this shows the parts before saving.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, DateInput, useFocusTrap } from '@edforge/ui'
import type { InstalmentPlan } from '@edforge/types'
import { PLAN_MAX_DAYS, PLAN_MAX_PARTS, PLAN_MIN_PARTS, addDaysIso, evenParts, planWithinWindow } from '../../../lib/instalment-plan'

export interface PlanDialogProps {
  studentName: string
  owed: number
  /** The school's day, YYYY-MM-DD. */
  today: string
  calendarSystem?: string
  money: (n: number) => string
  /** A readable date for the preview. */
  dayLabel: (iso: string) => string
  /** The family's current plan, when it has one: a new plan replaces it. */
  existing?: InstalmentPlan | null
  /** Rejects with the API error when the server refuses. */
  onSave: (v: { instalments: Array<{ dueDate: string; amount: number }>; note?: string }) => Promise<void>
  onClose: () => void
}

const DATE_REFUSALS = new Set(['INSTALMENT_PLAN_DATE_INVALID', 'INSTALMENT_PLAN_DATE_OUT_OF_RANGE', 'INSTALMENT_PLAN_DATES_NOT_ASCENDING'])

/** The reason a save was refused, in words that match what went wrong. */
export function refusalKey(code: string | undefined): 'nothingToPlan' | 'balanceChanged' | 'datesRefused' | 'failed' {
  if (code === 'INSTALMENT_PLAN_NOTHING_OWED') return 'nothingToPlan'
  if (code === 'INSTALMENT_PLAN_TOTAL_EXCEEDS_BALANCE') return 'balanceChanged'
  if (code && DATE_REFUSALS.has(code)) return 'datesRefused'
  return 'failed'
}

const refusalCode = (err: unknown): string | undefined => {
  const e = err as { response?: { data?: { code?: unknown } }; code?: unknown } | null
  const fromBody = e?.response?.data?.code
  if (typeof fromBody === 'string') return fromBody
  return typeof e?.code === 'string' ? e.code : undefined
}

export function PlanDialog({ studentName, owed, today, calendarSystem, money, dayLabel, existing, onSave, onClose }: PlanDialogProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`followUp.plan.${key}`, o)
  const [count, setCount] = useState(3)
  const [every, setEvery] = useState(30)
  const [first, setFirst] = useState(addDaysIso(today, 7))
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useFocusTrap(box, true)

  const replaced = existing && (existing.state === 'active' || existing.state === 'broken') ? existing : null
  const replacedNext = replaced?.instalments.find((i) => i.state !== 'kept')

  const parts = useMemo(() => evenParts(owed, count, first, every), [owed, count, first, every])
  const valid = parts.length > 0 && planWithinWindow(parts, today)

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
      await onSave({ instalments: parts, note: note.trim() || undefined })
      onClose()
    } catch (err) {
      setError(k(refusalKey(refusalCode(err))))
    } finally {
      setSaving(false)
    }
  }

  const field = 'h-11 w-full rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-3 text-sm text-[rgb(var(--text-primary))]'
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[rgb(var(--background-overlay)/0.40)] p-4 sm:pt-24 [@media(max-height:500px)]:!pt-2">
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby="plan-dialog-title"
        className="max-h-[calc(100dvh-1rem)] w-full max-w-md space-y-4 overflow-y-auto overscroll-contain rounded-xl bg-[rgb(var(--background-primary))] p-6 shadow-xl"
      >
        <h3 id="plan-dialog-title" className="text-base font-semibold text-[rgb(var(--text-primary))]">
          {k('title', { name: studentName })}
        </h3>
        <p className="text-sm text-[rgb(var(--text-secondary))]">{k('owed', { amount: money(owed) })}</p>
        {replaced && (
          <p role="status" className="rounded-lg bg-[rgb(var(--state-warning-bg))] p-3 text-sm text-[rgb(var(--state-warning-fg))]">
            {replacedNext ? k('replaces', { date: dayLabel(replacedNext.dueDate), amount: money(replacedNext.owed ?? replacedNext.amount) }) : k('replacesNoNext')}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="plan-count" className="block text-sm text-[rgb(var(--text-primary))]">
              {k('count')}
            </label>
            <select id="plan-count" value={count} onChange={(ev) => setCount(Number(ev.target.value))} className={field}>
              {Array.from({ length: PLAN_MAX_PARTS - PLAN_MIN_PARTS + 1 }, (_, i) => PLAN_MIN_PARTS + i).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="plan-every" className="block text-sm text-[rgb(var(--text-primary))]">
              {k('every')}
            </label>
            <select id="plan-every" value={every} onChange={(ev) => setEvery(Number(ev.target.value))} className={field}>
              {[7, 14, 15, 30].map((n) => (
                <option key={n} value={n}>
                  {k('days', { count: n })}
                </option>
              ))}
            </select>
          </div>
        </div>

        <DateInput id="plan-first" value={first} onChange={setFirst} calendarSystem={calendarSystem} label={k('first')} today={today} max={addDaysIso(today, PLAN_MAX_DAYS)} />

        {parts.length > 0 ? (
          <ol aria-label={k('preview')} className="space-y-1 rounded-lg bg-[rgb(var(--background-secondary))] p-3 text-sm text-[rgb(var(--text-primary))]">
            {parts.map((p, i) => (
              <li key={p.dueDate} className="flex justify-between gap-2">
                <span>{k('part', { n: i + 1, date: dayLabel(p.dueDate) })}</span>
                <span className="font-medium">{money(p.amount)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
            {k('cannotSplit')}
          </p>
        )}
        {parts.length > 0 && !valid && (
          <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
            {k('outOfWindow', { days: PLAN_MAX_DAYS })}
          </p>
        )}
        <p className="text-sm text-[rgb(var(--text-secondary))]">{k('help')}</p>

        <div className="space-y-1">
          <label htmlFor="plan-note" className="block text-sm text-[rgb(var(--text-primary))]">
            {k('note')}
          </label>
          <textarea
            id="plan-note"
            value={note}
            maxLength={300}
            rows={2}
            onChange={(ev) => setNote(ev.target.value)}
            className="w-full resize-none rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] p-3 text-sm text-[rgb(var(--text-primary))]"
          />
        </div>

        {error && (
          <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
            {error}
          </p>
        )}

        <div className="sticky -bottom-6 -mx-6 -mb-6 flex justify-end gap-2 border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))] px-6 py-3">
          <Button className="min-h-11" variant="outline" onClick={onClose} disabled={saving}>
            {k('cancel')}
          </Button>
          <Button className="min-h-11" variant="primary" onClick={() => void save()} disabled={!valid || saving}>
            {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
            {k('save')}
          </Button>
        </div>
      </div>
    </div>
  )
}
