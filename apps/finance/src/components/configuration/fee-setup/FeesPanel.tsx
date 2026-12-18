/**
 * Fees, by class (review screen "Fee setup"): wider, the classes are a list
 * with each one's monthly tuition beside the picked class's fees; on a phone
 * they are a row of presets above it. Each fee says how often, who pays and
 * how much, and opens its quick look. Classes are a list of what differs, not
 * a grid.
 */
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, GroupedList, ListRow, cn, useIsPhone } from '@edforge/ui'
import { perBill, type CatalogEntry } from '../../../lib/finance'
import { classFees, monthlyForMost, monthlyTuition, whoPays } from './setup-model'

export function FeesPanel(p: {
  entries: readonly CatalogEntry[]
  grades: readonly string[]
  grade: string
  gradeLabel: (g: string) => string
  money: (n: number) => string
  selectedId?: string
  canChange: boolean
  onGrade: (g: string) => void
  onOpen: (e: CatalogEntry) => void
  onAdd: () => void
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`feeSetup.${key}`, o)
  const phone = useIsPhone()
  const [showRetired, setShowRetired] = useState(false)
  const fees = classFees(p.entries, p.grade)
  const retired = classFees(p.entries, p.grade, true)
  const most = monthlyForMost(p.entries, p.grade)
  // The class list and the fee rows carry the figure alone; the currency is named once, in the line above them.
  const figure = (n: number) => p.money(n).replace(/^[^\d\u0966-\u096F]+/, '')
  const row = (e: CatalogEntry) => (
    <ListRow
      key={e.key}
      title={e.fee.name}
      subtitle={`${k(`rhythm.${e.fee.frequency}`)} · ${k(`who.${whoPays(e.fee)}`)}`}
      value={<span className="tabular-nums text-[rgb(var(--text-primary))]">{figure(perBill(e.fee))}</span>}
      selected={p.selectedId === e.fee.id}
      accessory="chevron"
      onPress={() => p.onOpen(e)}
    />
  )

  const classes = phone ? (
    <div role="group" aria-label={k('classes')} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {p.grades.map((g) => (
        <button
          key={g}
          type="button"
          aria-pressed={g === p.grade}
          className={cn('min-h-11 flex-none px-3 text-base', g === p.grade ? 'font-semibold text-[rgb(var(--tint-ink))]' : 'font-medium text-[rgb(var(--text-secondary))]')}
          onClick={() => p.onGrade(g)}
        >
          {p.gradeLabel(g)}
        </button>
      ))}
    </div>
  ) : (
    <GroupedList aria-label={k('classes')}>
      {p.grades.map((g) => {
        const tuition = monthlyTuition(p.entries, g)
        return (
          <ListRow
            key={g}
            title={p.gradeLabel(g)}
            value={<span className="tabular-nums">{tuition > 0 ? figure(tuition) : k('noTuition')}</span>}
            accessory="none"
            selected={g === p.grade}
            onPress={() => p.onGrade(g)}
            className={cn(g === p.grade && 'bg-[rgb(var(--tint-soft))]')}
          />
        )
      })}
    </GroupedList>
  )

  return (
    <div className={cn(!phone && 'grid grid-cols-[15rem_minmax(0,1fr)] items-start gap-5')}>
      {classes}
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1">
          <h2 className="title-1 m-0 text-[rgb(var(--text-primary))]">{p.gradeLabel(p.grade)}</h2>
          {most > 0 && <span className="text-sm tabular-nums text-[rgb(var(--text-secondary))]">{k('forMost', { amount: p.money(most) })}</span>}
        </div>
        {fees.length > 0 ? (
          <GroupedList aria-label={p.gradeLabel(p.grade)}>{fees.map(row)}</GroupedList>
        ) : (
          <p className="m-0 rounded-xl bg-[rgb(var(--background-secondary))] px-4 py-6 text-sm text-[rgb(var(--text-secondary))]">{k('noClassFees', { grade: p.gradeLabel(p.grade) })}</p>
        )}
        {showRetired && retired.length > 0 && <GroupedList header={k('retiredHeader')}>{retired.map(row)}</GroupedList>}
        <div className="flex flex-wrap items-center gap-2">
          {p.canChange && (
            <Button variant="link" className="px-1 text-[rgb(var(--tint-ink))]" onClick={p.onAdd}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {k('addFee')}
            </Button>
          )}
          {retired.length > 0 && (
            <Button variant="ghost" onClick={() => setShowRetired((v) => !v)}>
              {showRetired ? k('hideRetired') : k('retired', { count: retired.length })}
            </Button>
          )}
        </div>
        <p className="m-0 px-1 text-sm text-[rgb(var(--text-secondary))]">{k('nextBill')}</p>
      </div>
    </div>
  )
}
