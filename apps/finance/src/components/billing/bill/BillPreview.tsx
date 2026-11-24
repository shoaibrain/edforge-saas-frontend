/**
 * What goes out. One student: the paper invoice as the guardian will see it,
 * priced by the server's dry run, with the earlier balance when it is on.
 * Many: the stack, grade by grade, from the server's check.
 */
import { useState } from 'react'
import { CalendarDays, Send } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Textarea, cn } from '@edforge/ui'

export interface PaperLine {
  key: string
  name: string
  note?: string
  amount: number
}

export interface PaperProps {
  label: string
  number: string
  who: string
  lines: readonly PaperLine[]
  total: number
  earlier: { amount: number; invoices: number } | null
  duplicateWarning?: string
  due: string
  checking: boolean
  money: (n: number) => string
}

export interface StackGrade {
  grade: string
  name: string
  sub: string
  joins?: string
  total: number
}

export interface StackProps {
  head: string
  sub: string
  total: number
  each?: string
  grades: readonly StackGrade[]
  warnings: readonly string[]
  lookAt?: { label: string; onClick: () => void }
  checking: boolean
  money: (n: number) => string
}

const PAPER = 'overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-primary))] shadow-md'
const STRIPE = 'flex h-1.5'

function Stripe() {
  return (
    <div className={STRIPE} aria-hidden="true">
      <i className="flex-1 bg-[rgb(var(--crayon-teal))]" />
      <i className="flex-1 bg-[rgb(var(--crayon-orange))]" />
      <i className="flex-1 bg-[rgb(var(--crayon-violet))]" />
    </div>
  )
}

export function Paper({ label, number, who, lines, total, earlier, duplicateWarning, due, checking, money }: PaperProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.preview.${key}`, o)
  return (
    <div className={cn(PAPER, checking && 'opacity-70')} aria-busy={checking}>
      <Stripe />
      <div className="flex flex-col gap-3 px-5 py-4 text-sm">
        <div className="flex justify-between gap-3">
          <div>
            <p className="font-bold text-[rgb(var(--text-primary))]">{k('invoice')}</p>
            <p className="text-[rgb(var(--text-secondary))]">{k('draft')}</p>
          </div>
          <div className="text-right">
            <p className="font-mono text-xs font-semibold text-[rgb(var(--text-primary))]">{number}</p>
            <p className="text-[rgb(var(--text-secondary))]">{label}</p>
          </div>
        </div>
        <p className="text-[rgb(var(--text-secondary))]">{who}</p>
        <ul className="flex flex-col gap-1.5">
          {lines.map((l) => (
            <li key={l.key} className="flex justify-between gap-3 text-[rgb(var(--text-primary))]">
              <span>
                {l.name}
                {l.note && <span className="text-xs text-[rgb(var(--text-tertiary))]"> · {l.note}</span>}
              </span>
              <span className="tabular-nums">{money(l.amount)}</span>
            </li>
          ))}
          {lines.length === 0 && <li className="text-[rgb(var(--text-tertiary))]">{k('noLines')}</li>}
        </ul>
        <div className="flex justify-between border-t border-[rgb(var(--border-primary)/0.4)] pt-2 font-bold text-[rgb(var(--text-primary))]">
          <span>{k('thisInvoice')}</span>
          <span className="tabular-nums">{money(total)}</span>
        </div>
        {earlier && earlier.amount > 0 && (
          <div className="flex justify-between text-[rgb(var(--text-secondary))]">
            <span>{k('earlier', { count: earlier.invoices })}</span>
            <span className="tabular-nums">{money(earlier.amount)}</span>
          </div>
        )}
        <div className="flex items-baseline justify-between rounded-xl bg-[rgb(var(--crayon-gold-soft))] px-3 py-2.5 text-[rgb(var(--crayon-gold-ink))]">
          <span>{k('totalDue')}</span>
          <span className="text-xl font-bold tabular-nums">{money(total + (earlier?.amount ?? 0))}</span>
        </div>
        {duplicateWarning && <p className="text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{duplicateWarning}</p>}
        <p className="inline-flex w-fit items-center gap-2 rounded-full bg-[rgb(var(--crayon-blue-soft))] px-3 py-1 text-xs text-[rgb(var(--crayon-blue-ink))]">
          <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
          {due}
        </p>
      </div>
    </div>
  )
}

export function Stack({ head, sub, total, each, grades, warnings, lookAt, checking, money }: StackProps) {
  return (
    <div className={cn(PAPER, checking && 'opacity-70')} aria-busy={checking}>
      <Stripe />
      <div className="flex flex-col gap-1 px-5 py-4 text-sm">
        <div className="flex justify-between gap-3 pb-2">
          <div>
            <p className="font-bold text-[rgb(var(--text-primary))]">{head}</p>
            <p className="text-[rgb(var(--text-secondary))]">{sub}</p>
          </div>
          <div className="text-right">
            <p className="font-bold tabular-nums text-[rgb(var(--text-primary))]">{money(total)}</p>
            {each && <p className="text-[rgb(var(--text-secondary))]">{each}</p>}
          </div>
        </div>
        <ul>
          {grades.map((g) => (
            <li key={g.grade} className="flex items-center justify-between gap-3 border-t border-[rgb(var(--border-primary)/0.35)] py-2.5">
              <span>
                <b className="block text-[rgb(var(--text-primary))]">{g.name}</b>
                <span className="text-xs text-[rgb(var(--text-secondary))]">{g.sub}</span>
              </span>
              {g.joins && <span className="text-xs font-semibold text-[rgb(var(--crayon-gold-ink))]">{g.joins}</span>}
              <span className="font-bold tabular-nums text-[rgb(var(--text-primary))]">{money(g.total)}</span>
            </li>
          ))}
        </ul>
        {warnings.map((w) => (
          <p key={w} className="mt-2 rounded-xl bg-[rgb(var(--state-warning-bg))] px-3 py-2 text-[rgb(var(--state-warning-fg))]">
            {w}
          </p>
        ))}
        {lookAt && (
          <button type="button" onClick={lookAt.onClick} className="mt-2 w-fit font-semibold text-[rgb(var(--text-primary))] underline">
            {lookAt.label} →
          </button>
        )}
      </div>
    </div>
  )
}

export function GuardianNote({ value, onChange, many }: { value: string; onChange: (v: string) => void; many: boolean }) {
  const { t } = useTranslation('payments')
  const [open, setOpen] = useState(!!value)
  return (
    <div className="flex flex-col gap-3">
      {open ? (
        <label className="flex flex-col gap-1 text-sm font-semibold text-[rgb(var(--text-primary))]">
          {t('bill.preview.note')}
          <Textarea value={value} maxLength={500} rows={3} onChange={(e) => onChange(e.target.value)} />
        </label>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="w-fit rounded-lg border border-[rgb(var(--text-primary))] px-3 py-1.5 text-sm font-semibold text-[rgb(var(--text-primary))]">
          + {t('bill.preview.note')}
        </button>
      )}
      <p className="flex items-center gap-3 rounded-2xl bg-[rgb(var(--crayon-teal-soft)/0.5)] px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">
        <Send className="h-4 w-4 flex-none text-[rgb(var(--crayon-teal-ink))]" aria-hidden="true" />
        {t(many ? 'bill.preview.channelMany' : 'bill.preview.channelOne')}
      </p>
    </div>
  )
}
