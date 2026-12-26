/**
 * What the invoices are for and when they fall due: two fields that each open
 * a sheet. The period is one or more months, a term or the school year; a
 * billed one can't be picked again, and nothing changes until Use is pressed.
 */
import { useState } from 'react'
import { Calendar, ChevronDown } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, RadioGroup, Sheet, Tabs, cn, focusRing } from '@edforge/ui'
import type { PeriodPick, SlotState } from '../../../lib/finance'
import type { CalendarSlot } from './useCalendarSlots'
import { DueChoice, type DueChoiceProps } from './DueChoice'

export interface PeriodChoiceProps {
  year: { name: string; state: SlotState }
  terms: readonly (CalendarSlot & { range: string })[]
  months: readonly CalendarSlot[]
  pick: PeriodPick | null
  onPick: (pick: PeriodPick) => void
  due: Omit<DueChoiceProps, 'due' | 'dueAd'> & { due: string; dueAd: string }
}

type Kind = PeriodPick['kind']

const FIELD = cn('flex min-h-11 w-full items-center gap-2 rounded-[var(--radius-md)] border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-3 text-left text-base text-[rgb(var(--text-primary))]', focusRing)
const MONTH = cn('flex min-h-14 flex-col items-center justify-center rounded-[var(--radius-md)] border px-1 py-1.5 text-sm font-medium', focusRing)

export function PeriodChoice(p: PeriodChoiceProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.period.${key}`, o)
  const [draft, setDraft] = useState<PeriodPick | null>(null)
  const [dueOpen, setDueOpen] = useState(false)

  const thisMonth = p.months.find((m) => m.state === 'now') ?? p.months.find((m) => m.state !== 'billed')
  const firstTerm = p.terms.find((x) => x.state === 'now') ?? p.terms.find((x) => x.state !== 'billed')
  const monthNames = (keys: readonly string[]) => p.months.filter((m) => keys.includes(m.key)).map((m) => m.name)
  const nameOf = (pick: PeriodPick | null) => {
    if (!pick) return ''
    if (pick.kind === 'year') return k('year', { year: p.year.name })
    if (pick.kind === 'term') return p.terms.find((x) => x.key === pick.termId)?.name ?? ''
    const names = monthNames(pick.keys)
    return names.length > 1 ? k('monthCount', { count: names.length }) : (names[0] ?? '')
  }
  const hint = (pick: PeriodPick | null) => {
    if (!pick) return ''
    if (pick.kind !== 'months') return k(`hint.${pick.kind}`)
    const names = monthNames(pick.keys)
    if (names.length > 1) return k('hint.several', { count: names.length })
    return pick.keys[0] === thisMonth?.key && thisMonth?.state === 'now' ? k('hint.today') : k('hint.month', { month: names[0] })
  }

  const choose = (kind: Kind) => {
    if (kind === p.pick?.kind) return setDraft(p.pick)
    if (kind === 'year') return setDraft({ kind })
    if (kind === 'term') return setDraft({ kind, termId: firstTerm?.key ?? '' })
    setDraft({ kind, keys: thisMonth ? [thisMonth.key] : [] })
  }
  const toggle = (key: string) => {
    if (draft?.kind !== 'months') return
    const keys = draft.keys.includes(key) ? draft.keys.filter((m) => m !== key) : [...draft.keys, key].sort()
    if (keys.length) setDraft({ kind: 'months', keys })
  }
  const usable =
    draft?.kind === 'year' ? p.year.state !== 'billed' : draft?.kind === 'term' ? p.terms.some((x) => x.key === draft.termId && x.state !== 'billed') : !!draft?.keys.length

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-3 phone:grid-cols-1">
        <div className="flex flex-col gap-1">
          <span id="bill-period-label" className="text-sm text-[rgb(var(--text-secondary))]">{k('field')}</span>
          <button type="button" aria-haspopup="dialog" aria-describedby="bill-period-label" className={FIELD} onClick={() => setDraft(p.pick)}>
            <span className="min-w-0 flex-1 truncate">{nameOf(p.pick)}</span>
            <ChevronDown aria-hidden="true" className="h-4 w-4 flex-none" />
          </button>
        </div>
        <div className="flex flex-col gap-1">
          <span id="bill-due-label" className="text-sm text-[rgb(var(--text-secondary))]">{t('bill.dock.due')}</span>
          <button type="button" aria-haspopup="dialog" aria-describedby="bill-due-label" className={FIELD} onClick={() => setDueOpen(true)}>
            <span className="min-w-0 flex-1 truncate">
              {p.due.due} <span className="text-sm text-[rgb(var(--text-tertiary))]">{p.due.dueAd}</span>
            </span>
            <Calendar aria-hidden="true" className="h-4 w-4 flex-none" />
          </button>
        </div>
      </div>
      <p className="m-0 text-phone-footnote text-[rgb(var(--text-secondary))]">{hint(p.pick)}</p>

      {draft && (
        <Sheet open onClose={() => setDraft(null)} className="ef-sheet--card" title={k('sheet')}>
          <Tabs
            variant="segmented"
            aria-label={k('field')}
            value={draft.kind}
            onChange={(v) => choose(v as Kind)}
            tabs={(p.terms.length > 0 ? (['months', 'term', 'year'] as const) : (['months', 'year'] as const)).map((id) => ({ id, label: k(`tab.${id}`) }))}
          />
          {draft.kind === 'months' ? (
            <div role="group" aria-label={k('tab.months')} className="mt-3.5 grid grid-cols-4 gap-2 phone:grid-cols-3">
              {p.months.map((m) => {
                const billed = m.state === 'billed'
                const on = draft.keys.includes(m.key)
                return (
                  <button
                    key={m.key}
                    type="button"
                    aria-pressed={billed ? undefined : on}
                    disabled={billed}
                    onClick={() => toggle(m.key)}
                    className={cn(MONTH, billed ? 'border-transparent bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]' : on ? 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))]' : 'border-[rgb(var(--border-primary))]')}
                  >
                    {m.name}
                    {(billed || m.state === 'now') && <small className="text-phone-footnote font-normal text-[rgb(var(--text-secondary))]">{k(billed ? 'billed' : 'thisMonth')}</small>}
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="mt-2">
              <RadioGroup
                aria-label={k(`tab.${draft.kind}`)}
                name="bill-period"
                variant="card"
                value={draft.kind === 'term' ? draft.termId : 'year'}
                onChange={(v) => setDraft(draft.kind === 'term' ? { kind: 'term', termId: v } : { kind: 'year' })}
                options={(draft.kind === 'term' ? p.terms : [{ key: 'year', name: p.year.name, range: '', state: p.year.state }]).map((o) => ({
                  value: o.key,
                  label: o.name,
                  description: [o.range, o.state === 'billed' ? k('billed') : ''].filter(Boolean).join(' · '),
                  disabled: o.state === 'billed',
                }))}
              />
            </div>
          )}
          <p aria-live="polite" className="mb-0 mt-3.5 text-phone-footnote text-[rgb(var(--text-secondary))]">{hint(draft)}</p>
          <Button
            className="mt-4 w-full"
            disabled={!usable}
            onClick={() => {
              p.onPick(draft)
              setDraft(null)
            }}
          >
            {k('use', { name: nameOf(draft) })}
          </Button>
        </Sheet>
      )}

      {dueOpen && (
        <Sheet open onClose={() => setDueOpen(false)} className="ef-sheet--card" title={t('bill.dock.due')}>
          <DueChoice {...p.due} />
        </Sheet>
      )}
    </div>
  )
}
