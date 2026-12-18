/**
 * What goes out. The paper invoice as a family will see it, priced by the
 * server's dry run (one student) or its per-student lines (many), with the
 * earlier balance when it is on; the same bill as the message the family
 * reads in the app; and, for many, the stack grade by grade.
 */
import { useState } from 'react'
import { ChevronLeft, ChevronRight, Send } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { SegmentedControl, Textarea, cn } from '@edforge/ui'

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
  /** The due date in the other calendar, under it. */
  dueOther?: string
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

const PAPER = 'overflow-hidden rounded-2xl border border-[rgb(var(--separator))] bg-[rgb(var(--background-primary))] shadow-sm'

export function Paper({ label, number, who, lines, total, earlier, duplicateWarning, due, dueOther, checking, money }: PaperProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.preview.${key}`, o)
  return (
    <div data-testid="bill-paper" className={cn(PAPER, 'flex flex-col gap-4 px-6 py-5 text-sm', checking && 'opacity-70')} aria-busy={checking}>
      <div className="flex justify-between gap-3">
        <div>
          <p className="font-semibold text-[rgb(var(--text-primary))]">{k('invoice')}</p>
          <p className="text-[rgb(var(--text-secondary))]">{k('draft')}</p>
        </div>
        <div className="text-right">
          <p className="font-medium text-[rgb(var(--text-primary))]">{number}</p>
          <p className="text-[rgb(var(--text-secondary))]">{label}</p>
        </div>
      </div>
      <div className="flex justify-between gap-3">
        <p className="text-[rgb(var(--text-primary))]">{who}</p>
        <div className="text-right">
          <p className="font-medium text-[rgb(var(--text-primary))]">{due}</p>
          {dueOther && <p className="text-xs text-[rgb(var(--text-secondary))]">{dueOther}</p>}
        </div>
      </div>
      <ul className="flex flex-col">
        {lines.map((l) => (
          <li key={l.key} className="flex justify-between gap-3 border-t border-[rgb(var(--separator))] py-2 text-[rgb(var(--text-primary))] first:border-t-0">
            <span>
              {l.name}
              {l.note && <span className="text-xs text-[rgb(var(--text-secondary))]"> · {l.note}</span>}
            </span>
            <span className="tabular-nums">{money(l.amount)}</span>
          </li>
        ))}
        {lines.length === 0 && <li className="text-[rgb(var(--text-secondary))]">{k('noLines')}</li>}
      </ul>
      {earlier && earlier.amount > 0 && (
        <div className="flex justify-between text-[rgb(var(--text-secondary))]">
          <span>{k('earlier', { count: earlier.invoices })}</span>
          <span className="tabular-nums">{money(earlier.amount)}</span>
        </div>
      )}
      <div className="flex items-baseline justify-between border-t border-[rgb(var(--separator))] pt-3 font-semibold text-[rgb(var(--text-primary))]">
        <span>{k('toPay')}</span>
        <span className="text-lg tabular-nums">{money(total + (earlier?.amount ?? 0))}</span>
      </div>
      {duplicateWarning && <p className="text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{duplicateWarning}</p>}
    </div>
  )
}

export interface MessagePreviewProps {
  /** Who reads it: the guardian's name, when the family record names one. */
  guardian?: string
  text: string
}

/** The bill as the message a family reads in the app (no SMS, no character count). */
export function MessagePreview({ guardian, text }: MessagePreviewProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.message.${key}`, o)
  return (
    <div data-testid="bill-message" className="flex flex-col gap-3 rounded-2xl bg-[rgb(var(--background-secondary))] p-5">
      <p className="text-sm text-[rgb(var(--text-secondary))]">{guardian ? k('inbox', { name: guardian }) : k('inboxGuardian')}</p>
      <p className="max-w-xs rounded-[18px_18px_18px_6px] bg-[rgb(var(--background-tertiary))] px-3.5 py-3 text-[15px] leading-[22px] text-[rgb(var(--text-primary))]">{text}</p>
      <p className="text-xs text-[rgb(var(--text-secondary))]">{k('hint')}</p>
    </div>
  )
}

/** One student's bill in the preview: whose it is, the lines and what the message says. */
export interface BillSample {
  key: string
  student: string
  guardian?: string
  number?: string
  who: string
  lines: readonly PaperLine[]
  total: number
}

export interface BillFlipProps {
  samples: readonly BillSample[]
  label: string
  due: string
  dueOther?: string
  /** The due date as words for the message. */
  dueWords: string
  earlier: PaperProps['earlier']
  duplicateWarning?: string
  checking: boolean
  money: (n: number) => string
}

/**
 * What a family receives, flipping between the paper invoice and the message
 * in the app, and, when several students are billed, from one to the next.
 */
export function BillFlip({ samples, label, due, dueOther, dueWords, earlier, duplicateWarning, checking, money }: BillFlipProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.preview.${key}`, o)
  const [view, setView] = useState<'invoice' | 'message'>('invoice')
  const [at, setAt] = useState(0)
  const i = samples.length === 0 ? 0 : Math.min(at, samples.length - 1)
  const s = samples[i]
  if (!s) return null
  const total = s.total + (earlier?.amount ?? 0)
  const text = s.number
    ? t('bill.message.body', { student: s.student, label, amount: money(total), date: dueWords, number: s.number })
    : t('bill.message.bodyNew', { student: s.student, label, amount: money(total), date: dueWords })
  const step = (by: number) => setAt((i + by + samples.length) % samples.length)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-[rgb(var(--text-secondary))]">{s.guardian ? k('receives', { name: s.guardian }) : k('receivesGuardian', { name: s.student })}</h2>
        <SegmentedControl
          aria-label={k('view')}
          value={view}
          onChange={(v) => setView(v as 'invoice' | 'message')}
          tabs={[
            { id: 'invoice', label: k('showInvoice') },
            { id: 'message', label: k('showMessage') },
          ]}
        />
      </div>
      {samples.length > 1 && (
        <div className="flex items-center gap-2">
          <button type="button" aria-label={k('prev')} onClick={() => step(-1)} className="grid h-9 w-9 place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <p className="min-w-0 flex-1 truncate text-center text-sm font-medium text-[rgb(var(--text-secondary))]" aria-live="polite">
            {k('position', { at: i + 1, count: samples.length, name: s.student })}
          </p>
          <button type="button" aria-label={k('next')} onClick={() => step(1)} className="grid h-9 w-9 place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]">
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
      {view === 'invoice' ? (
        <Paper label={label} number={s.number ?? k('newNumber')} who={s.who} lines={s.lines} total={s.total} earlier={earlier} duplicateWarning={duplicateWarning} due={due} dueOther={dueOther} checking={checking} money={money} />
      ) : (
        <MessagePreview guardian={s.guardian} text={text} />
      )}
    </div>
  )
}

export function Stack({ head, sub, total, each, grades, warnings, lookAt, checking, money }: StackProps) {
  return (
    <div className={cn(PAPER, checking && 'opacity-70')} aria-busy={checking}>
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
            <li key={g.grade} className="flex items-center justify-between gap-3 border-t border-[rgb(var(--separator))] py-2.5">
              <span>
                <b className="block text-[rgb(var(--text-primary))]">{g.name}</b>
                <span className="text-xs text-[rgb(var(--text-secondary))]">{g.sub}</span>
              </span>
              {g.joins && <span className="text-xs font-semibold text-[rgb(var(--state-warning-fg))]">{g.joins}</span>}
              <span className="font-bold tabular-nums text-[rgb(var(--text-primary))]">{money(g.total)}</span>
            </li>
          ))}
        </ul>
        {warnings.map((w) => (
          <p key={w} className="mt-2 text-[rgb(var(--state-warning-fg))]">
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
        <button type="button" onClick={() => setOpen(true)} className="w-fit text-sm font-medium text-[rgb(var(--tint-ink))] hover:underline">
          + {t('bill.preview.note')}
        </button>
      )}
      <p className="flex items-center gap-3 text-sm text-[rgb(var(--text-secondary))]">
        <Send className="h-4 w-4 flex-none" aria-hidden="true" />
        {t(many ? 'bill.preview.channelMany' : 'bill.preview.channelOne')}
      </p>
    </div>
  )
}
