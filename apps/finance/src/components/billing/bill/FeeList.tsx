/**
 * The fees for the period, grouped by what the server decided per student:
 * due for the period and once-a-year fees open as tickable rows; fees a
 * shorter cycle inside the term can join with one click; already billed,
 * not applying, another cycle and agreement-covered fold to one line each.
 * Fees that look like test records are hidden behind a note.
 */
import { useState, type ReactElement } from 'react'
import { Plus, Sparkles } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Checkbox, SearchPill, cn } from '@edforge/ui'
import type { FeeGroup } from '../../../lib/finance'

export interface FeeRow {
  key: string
  name: string
  cycle: string
  amount: number
  group: FeeGroup
  /** "38 of 40 · 2 have it on a draft", "all 40", or a reason it can't be billed. */
  reach?: string
  /** Can't be ticked (no rider list yet, nobody it applies to). */
  blocked?: string
  checked: boolean
  testLike: boolean
  discount?: number
}

export interface FeeListProps {
  rows: readonly FeeRow[]
  periodName: string
  whoName: string
  many: boolean
  onToggle: (key: string, on: boolean) => void
  onToggleMany: (keys: string[], on: boolean) => void
  /** One student: a discount on a ticked fee. */
  onDiscount?: (key: string) => void
  money: (n: number) => string
  matchNote: string
  onOneOff: () => void
}

const OPEN: FeeGroup[] = ['due', 'inside', 'once']
const FOLDED: FeeGroup[] = ['other_cycle', 'billed', 'not_applicable', 'agreement']
const DOT: Record<FeeGroup, string> = {
  due: 'bg-[rgb(var(--crayon-teal))]',
  inside: 'bg-[rgb(var(--crayon-violet))]',
  once: 'bg-[rgb(var(--crayon-orange))]',
  other_cycle: 'bg-[rgb(var(--text-tertiary))]',
  billed: 'bg-[rgb(var(--crayon-blue))]',
  not_applicable: 'bg-[rgb(var(--text-tertiary))]',
  agreement: 'bg-[rgb(var(--crayon-gold))]',
}

export function FeeList({ rows, periodName, whoName, many, onToggle, onToggleMany, onDiscount, money, matchNote, onOneOff }: FeeListProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.fees.${key}`, o)
  const [find, setFind] = useState('')
  const [showTests, setShowTests] = useState(false)
  const [unfolded, setUnfolded] = useState<Set<FeeGroup>>(new Set())
  const [insideOpen, setInsideOpen] = useState(false)
  const q = find.trim().toLowerCase()
  const visible = rows.filter((r) => (showTests || !r.testLike) && (!q || r.name.toLowerCase().includes(q)))
  const tests = rows.filter((r) => r.testLike).length
  const of = (g: FeeGroup) => visible.filter((r) => r.group === g)
  const title = (g: FeeGroup) => k(`group.${g}`, { period: periodName, who: many ? k('theseStudents') : whoName })

  const row = (r: FeeRow) => (
    <li key={r.key} className={cn('flex items-center gap-3 border-t border-[rgb(var(--border-primary)/0.35)] px-4 py-2.5', r.checked && 'bg-[rgb(var(--crayon-teal-soft)/0.45)]')}>
      {r.blocked ? <span className="w-4" /> : <Checkbox size="sm" checked={r.checked} onChange={() => onToggle(r.key, !r.checked)} aria-label={k('tick', { fee: r.name })} />}
      <span className={cn('min-w-0 truncate text-sm font-semibold', r.blocked ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--text-primary))]')}>{r.name}</span>
      <span className="rounded-full bg-[rgb(var(--crayon-teal-soft))] px-2 py-0.5 text-xs text-[rgb(var(--crayon-teal-ink))]">{r.cycle}</span>
      {r.blocked ? <span className="truncate text-xs font-semibold text-[rgb(var(--state-warning-fg))]">{r.blocked}</span> : r.reach && <span className="truncate text-xs text-[rgb(var(--text-tertiary))]">{r.reach}</span>}
      <span className="flex-1" />
      {!many && r.checked && onDiscount && (
        <button type="button" onClick={() => onDiscount(r.key)} className="text-xs font-semibold text-[rgb(var(--text-secondary))] hover:underline">
          {r.discount ? k('discountOf', { amount: money(r.discount) }) : `+ ${k('discount')}`}
        </button>
      )}
      <span className="w-24 text-right text-sm font-bold tabular-nums text-[rgb(var(--text-primary))]">{money(r.amount)}</span>
    </li>
  )

  const head = (g: FeeGroup, list: FeeRow[], action?: { label: string; onClick: () => void }) => (
    <li className="flex items-center gap-2 border-t border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--crayon-teal-soft)/0.25)] px-4 py-2.5 text-sm first:border-t-0">
      <i aria-hidden="true" className={cn('h-2 w-2 rounded-full', DOT[g])} />
      <b className="text-[rgb(var(--text-primary))]">{title(g)}</b>
      <span className="text-[rgb(var(--text-secondary))]">{list.length}</span>
      <span className="flex-1" />
      {action && (
        <button type="button" onClick={action.onClick} className="font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline">
          {action.label}
        </button>
      )}
    </li>
  )

  const folded = (g: FeeGroup, list: FeeRow[], onShow: () => void) => (
    <li key={g} className="flex items-center gap-2 border-t border-[rgb(var(--border-primary)/0.35)] px-4 py-2.5 text-sm">
      <i aria-hidden="true" className={cn('h-2 w-2 flex-none rounded-full', DOT[g])} />
      <b className="flex-none text-[rgb(var(--text-primary))]">{title(g)}</b>
      <span className="flex-none text-[rgb(var(--text-secondary))]">{list.length}</span>
      <span className="min-w-0 truncate text-[rgb(var(--text-tertiary))]">{list.map((r) => r.name).join(', ')}</span>
      <span className="flex-1" />
      <button type="button" onClick={onShow} className="flex-none font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline">
        {g === 'inside' ? k('addToInvoice') : k('show')}
      </button>
    </li>
  )

  const groups: ReactElement[] = []
  for (const g of OPEN) {
    const list = of(g)
    if (list.length === 0) continue
    if (g === 'inside' && !insideOpen && !list.some((r) => r.checked)) {
      groups.push(folded(g, list, () => setInsideOpen(true)))
      continue
    }
    const tickable = list.filter((r) => !r.blocked)
    const allOn = tickable.length > 0 && tickable.every((r) => r.checked)
    groups.push(head(g, list, tickable.length > 1 || g === 'due' ? { label: allOn ? k('untickAll') : k('tickAll'), onClick: () => onToggleMany(tickable.map((r) => r.key), !allOn) } : undefined))
    groups.push(...list.map(row))
  }
  for (const g of FOLDED) {
    const list = of(g)
    if (list.length === 0) continue
    if (unfolded.has(g)) {
      groups.push(head(g, list, { label: k('hide'), onClick: () => setUnfolded((s) => new Set([...s].filter((x) => x !== g))) }))
      groups.push(...list.map((r) => ({ ...r, blocked: r.blocked ?? r.reach ?? '' })).map(row))
    } else groups.push(folded(g, list, () => setUnfolded((s) => new Set([...s, g]))))
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
          <Sparkles className="h-4 w-4 text-[rgb(var(--crayon-gold-ink))]" aria-hidden="true" />
          {matchNote}
        </p>
        <SearchPill size="sm" className="w-56 flex-none" value={find} onChange={setFind} placeholder={k('find')} />
      </div>
      {groups.length > 0 ? (
        <ul className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-primary))]">{groups}</ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-[rgb(var(--border-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{q ? k('noMatch') : k('none')}</p>
      )}
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={onOneOff} className="inline-flex items-center gap-2 rounded-full border border-dashed border-[rgb(var(--crayon-orange))] bg-[rgb(var(--crayon-orange-soft)/0.5)] py-1 pl-1 pr-3 text-sm">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-[rgb(var(--crayon-orange-ink))] text-[rgb(var(--background-primary))]">
            <Plus className="h-4 w-4" aria-hidden="true" />
          </span>
          <b className="text-[rgb(var(--crayon-orange-ink))]">{k('oneOff')}</b>
          <span className="text-[rgb(var(--text-secondary))]">{k('oneOffHint')}</span>
        </button>
        {tests > 0 && (
          <p className="rounded-full bg-[rgb(var(--crayon-blue-soft))] px-3 py-1.5 text-sm text-[rgb(var(--crayon-blue-ink))]">
            <b>{k('testsHidden', { count: tests })}</b>{' '}
            <button type="button" onClick={() => setShowTests((s) => !s)} className="font-semibold underline">
              {showTests ? k('hide') : k('show')}
            </button>
          </p>
        )}
      </div>
    </div>
  )
}
