/**
 * The credit notes read so far: the student, the kind, what was granted,
 * what is left, when it is in effect, and its state today. Rows open the
 * quick look by click or Enter; "Show more" reads the next page.
 */
import type { KeyboardEvent } from 'react'
import { personPicture } from '@edforge/ui/avatar'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, cn } from '@edforge/ui'
import { formatSchoolDate, type SchoolDateOptions } from '@edforge/date-utils'
import type { CreditNote } from '@edforge/types'
import { STATE_PILL, isEnded, stateOf } from './credit-note-view'
import { SchoolDay } from './SchoolDay'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

export interface CreditNotesListProps {
  notes: readonly CreditNote[]
  names: Record<string, string | undefined>
  today: string
  dates: SchoolDateOptions
  money: (n: number) => string
  selectedId?: string
  onOpen: (note: CreditNote) => void
  hasMore: boolean
  loadingMore: boolean
  onMore: () => void
  emptyText: string
  onClear?: () => void
  /** The quick look is open beside the list: below 2xl, In effect gives way to it. */
  compact?: boolean
}

const TH = 'px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const TD = 'px-3 py-3 align-middle'

export function CreditNotesList(p: CreditNotesListProps) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`creditNotes.${key}`, vals(o))
  const side = p.compact ? 'hidden 2xl:table-cell' : ''
  const onKey = (e: KeyboardEvent<HTMLElement>, n: CreditNote) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      p.onOpen(n)
    }
  }

  if (p.notes.length === 0 && !p.hasMore) {
    return (
      <div className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-6 py-12 text-center text-sm text-[rgb(var(--text-secondary))]">
        <p>{p.emptyText}</p>
        {p.onClear && (
          <button type="button" className="mt-3 font-semibold text-[rgb(var(--tint-ink))] hover:underline" onClick={p.onClear}>
            {k('empty.clear')}
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-max table-fixed xl:min-w-0">
          <colgroup>
            <col className="w-[26%]" />
            <col className="w-[14%]" />
            <col className="w-[14%]" />
            <col className="w-[18%]" />
            <col className={cn('w-[16%]', side)} />
            <col className="w-[12%]" />
          </colgroup>
          <thead className="bg-[rgb(var(--background-primary))]">
            <tr>
              <th scope="col" className={TH}>{k('table.student')}</th>
              <th scope="col" className={TH}>{k('table.type')}</th>
              <th scope="col" className={cn(TH, 'text-right')}>{k('table.granted')}</th>
              <th scope="col" className={TH}>{k('table.left')}</th>
              <th scope="col" className={cn(TH, side)}>{k('table.inEffect')}</th>
              <th scope="col" className={TH}>{k('table.state')}</th>
            </tr>
          </thead>
          <tbody>
            {p.notes.map((n) => {
              const state = stateOf(n, p.today)
              const name = p.names[n.studentId]
              const pct = n.amount > 0 ? Math.min(100, Math.round((n.remainingAmount / n.amount) * 100)) : 0
              const live = state === 'active' || state === 'upcoming'
              const left = k(isEnded(state) ? 'table.notUsed' : 'table.leftOf', { left: p.money(n.remainingAmount) })
              return (
                <tr
                  key={n.id}
                  data-row-id={n.id}
                  tabIndex={0}
                  onClick={() => p.onOpen(n)}
                  onKeyDown={(e) => onKey(e, n)}
                  aria-selected={p.selectedId === n.id || undefined}
                  aria-label={k('table.rowAria', { student: name ?? k('table.unnamed'), type: k(`types.${n.type}`), left, state: k(`state.${state}`) })}
                  className={cn(
                    'cursor-pointer border-t border-[rgb(var(--border-secondary))] text-sm hover:bg-[rgb(var(--background-primary)/0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--border-focus))]',
                    p.selectedId === n.id && 'bg-[rgb(var(--tint-soft)/0.45)] shadow-[inset_3px_0_0_rgb(var(--tint))]',
                  )}
                >
                  <td className={TD}>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Avatar decorative name={name || '?'} size="sm" src={personPicture('student', n.studentId)} />
                      <span className="min-w-0">
                        <span className={cn('block truncate font-semibold', live ? 'text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-secondary))]')}>{name ?? k('table.unnamed')}</span>
                        <span className="block truncate text-xs text-[rgb(var(--text-secondary))]">{n.description}</span>
                      </span>
                    </span>
                  </td>
                  <td className={TD}>
                    <span className="inline-flex h-6 items-center rounded-md bg-[rgb(var(--state-warning-bg))] px-2 text-xs font-semibold text-[rgb(var(--state-warning-fg))]">{k(`types.${n.type}`)}</span>
                  </td>
                  <td className={cn(TD, 'whitespace-nowrap text-right font-bold tabular-nums text-[rgb(var(--text-primary))]')}>{p.money(n.amount)}</td>
                  <td className={TD}>
                    <span className={cn('flex h-1.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]', isEnded(state) && 'invisible')} aria-hidden="true">
                      <span className="block h-full bg-[rgb(var(--state-warning-mark))]" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="mt-1 block text-xs tabular-nums text-[rgb(var(--text-secondary))]">{left}</span>
                  </td>
                  <td className={cn(TD, side, 'text-[rgb(var(--text-primary))]')}>
                    <SchoolDay value={n.effectiveDate} options={p.dates} />
                    <span className="block text-xs text-[rgb(var(--text-secondary))]">
                      {n.expiryDate ? k('table.until', { date: formatSchoolDate(n.expiryDate, 'medium', p.dates) }) : k('table.noEnd')}
                    </span>
                  </td>
                  <td className={TD}>
                    <span className={cn('inline-flex h-6 items-center rounded-full px-2.5 text-xs font-bold', STATE_PILL[state])}>{k(`state.${state}`)}</span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[rgb(var(--border-secondary))] px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">
        <span>{p.hasMore ? k('footer.shownMore', { count: p.notes.length }) : k('footer.shown', { count: p.notes.length })}</span>
        {p.hasMore && (
          <Button size="sm" variant="secondary" onClick={p.onMore} disabled={p.loadingMore}>
            {p.loadingMore ? k('footer.loading') : k('footer.more')}
          </Button>
        )}
      </div>
    </div>
  )
}
