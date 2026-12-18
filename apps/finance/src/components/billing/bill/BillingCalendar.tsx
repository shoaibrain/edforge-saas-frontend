/**
 * For: the billing period as one Month select (the approved bill-students
 * frame). The same select carries the school's terms and the year after the
 * months; a billed slot is listed but can't be picked again. One invoice per
 * pick: several months at once is not in the approved frame, so the page
 * bills one month, one term or the year at a time.
 */
import { useTranslation } from '@edforge/i18n'
import { Select, type SelectOption } from '@edforge/ui'
import type { PeriodPick, SlotState } from '../../../lib/finance'

export interface CalendarSlot {
  key: string
  name: string
  short: string
  state: SlotState
}

export interface BillingCalendarProps {
  year: { name: string; state: SlotState; note: string }
  terms: readonly (CalendarSlot & { span: number; range: string })[]
  months: readonly CalendarSlot[]
  pick: PeriodPick | null
  onPick: (pick: PeriodPick) => void
}

const valueOf = (pick: PeriodPick | null): string | null =>
  !pick ? null : pick.kind === 'year' ? 'y' : pick.kind === 'term' ? `t:${pick.termId}` : `m:${pick.keys[0] ?? ''}`

export function BillingCalendar({ year, terms, months, pick, onPick }: BillingCalendarProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.period.${key}`, o)
  const billed = (s: SlotState) => (s === 'billed' ? k('state.billed') : undefined)
  const options: SelectOption[] = [
    ...months.map((m) => ({ value: `m:${m.key}`, label: m.name, description: billed(m.state), disabled: m.state === 'billed' })),
    ...terms.map((term) => ({ value: `t:${term.key}`, label: term.name, description: billed(term.state) ?? term.range, disabled: term.state === 'billed' })),
    { value: 'y', label: k('year', { year: year.name }), description: billed(year.state) ?? year.note, disabled: year.state === 'billed' },
  ]
  const choose = (v: string | null) => {
    if (!v) return
    if (v === 'y') return onPick({ kind: 'year' })
    if (v.startsWith('t:')) return onPick({ kind: 'term', termId: v.slice(2) })
    onPick({ kind: 'months', keys: [v.slice(2)] })
  }
  return <Select label={k('month')} options={options} value={valueOf(pick)} onChange={choose} />
}
