/**
 * The day the money was paid, today unless changed, and a note kept with the
 * payment. Quiet until asked for: most payments need neither.
 */
import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { DateInput, Textarea, cn } from '@edforge/ui'
import { useFinanceSettings } from '../../layouts/FinanceLayout'
import { calendarKind } from '../../lib/finance'
import type { Counter } from './useCounter'
import { useCounterWords } from './words'

export function PaidOn({ c }: { c: Counter }) {
  const { k, day } = useCounterWords()
  const settings = useFinanceSettings()
  const [open, setOpen] = useState(false)
  const held = c.state === 'unsure' || c.state === 'checking'
  const label = [c.paidDate === c.today ? k('paidToday') : k('paidOnDay', { date: day(c.paidDate) }), c.notes.trim() ? k('noteAdded') : null]
    .filter(Boolean)
    .join(' · ')

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        disabled={held}
        className="ef-press inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[rgb(var(--text-secondary))] disabled:opacity-45"
      >
        {label}
        <ChevronDown aria-hidden="true" className={cn('h-4 w-4', open && 'rotate-180')} />
      </button>
      {open && !held ? (
        <div className="space-y-3">
          <DateInput label={k('paidOn')} value={c.paidDate} onChange={c.setPaidDate} max={c.today} today={c.today} calendarSystem={calendarKind(settings.calendarSystem)} />
          <p className="m-0 text-phone-footnote text-[rgb(var(--text-secondary))]">
            {c.method === 'cash' && c.paidDate < c.today ? k('receiptDayCash', { date: day(c.paidDate) }) : k('receiptDay')}
          </p>
          <label className="block">
            <span className="mb-1 block text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{k('note')}</span>
            <Textarea value={c.notes} maxLength={500} rows={2} onChange={(e) => c.setNotes(e.target.value)} />
            <span className="mt-1 block text-phone-footnote text-[rgb(var(--text-secondary))]">{k('noteHint')}</span>
          </label>
        </div>
      ) : null}
    </div>
  )
}
