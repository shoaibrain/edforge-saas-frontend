/**
 * The staff rows: person, today, classrooms, set up, login; a page at a
 * time. A row opens the quick look (`?sel=`); the box beside it selects it
 * for the selection dock. The selected row is tinted as a whole.
 */
import type { KeyboardEvent } from 'react'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { Pager, cn, useMediaQuery } from '@edforge/ui'
import { Checkbox } from '@edforge/ui/forms'
import { PAGE_SIZES, pageOf, type PersonRow } from '../../lib/people'
import { LoginChip, PersonCell, ReadyDots, TodayChip } from '../people-ui/parts'

const TH = 'px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const TD = 'px-3 py-3 align-middle'

export function StaffList(p: {
  rows: readonly PersonRow[]
  selectedId?: string
  onOpen: (row: PersonRow) => void
  /** Ticked rows; absent hides the boxes (people who can't act on several at once). */
  checked?: ReadonlySet<string>
  onCheck?: (id: string, on: boolean) => void
  onCheckPage?: (ids: string[], on: boolean) => void
  page?: number
  size: number
  onPage: (page: number) => void
  onSize: (size: number) => void
  emptyText: string
  onClear?: () => void
  /** The quick look is open beside the list: Classrooms and Login give way below 2xl. */
  compact?: boolean
  /** Readiness and login are not the caller's to see (directory view). */
  directory?: boolean
}) {
  const { t, i18n } = useTranslation('people')
  const phone = useMediaQuery('(max-width: 767px)')
  const slice = pageOf(p.rows, p.page, p.size)
  const side = p.compact ? 'hidden 2xl:table-cell' : ''
  const onKey = (e: KeyboardEvent<HTMLElement>, r: PersonRow) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      p.onOpen(r)
    }
  }
  if (p.rows.length === 0) {
    return (
      <div className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-6 py-12 text-center text-sm text-[rgb(var(--text-secondary))]">
        <p className="font-semibold text-[rgb(var(--text-primary))]">{p.emptyText}</p>
        {p.onClear && <button type="button" className="mt-3 font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline" onClick={p.onClear}>{t('staffList.empty.clear')}</button>}
      </div>
    )
  }
  const pageIds = slice.rows.map((r) => r.id)
  const allOnPage = !!p.checked && pageIds.length > 0 && pageIds.every((id) => p.checked!.has(id))
  return (
    <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      {/* Phone width: a card per person (name, today, set up), no columns to scroll. */}
      {phone ? (
      <ul className="divide-y divide-[rgb(var(--border-secondary))]" aria-label={t('staffList.table.caption')}>
        {slice.rows.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              data-row-id={r.id}
              onClick={() => p.onOpen(r)}
              aria-current={p.selectedId === r.id || undefined}
              className={cn('flex w-full min-h-11 flex-col gap-2 px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--border-focus))]', p.selectedId === r.id && 'bg-[rgb(var(--crayon-teal-soft)/0.45)]')}
            >
              <PersonCell row={r} />
              <span className="flex flex-wrap items-center justify-between gap-2">
                <TodayChip today={r.today} compact />
                {!p.directory && <ReadyDots row={r} />}
              </span>
            </button>
          </li>
        ))}
      </ul>
      ) : (
      <div className="overflow-x-auto">
        <table className="w-full min-w-max text-sm xl:min-w-0">
          <caption className="sr-only">{t('staffList.table.caption')}</caption>
          <thead className="border-b border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))]">
            <tr>
              {p.checked && (
                <th className="w-10 pl-4">
                  <Checkbox
                    size="sm"
                    aria-label={t('staffList.table.selectPage')}
                    checked={allOnPage}
                    onChange={(e) => p.onCheckPage?.(pageIds, e.target.checked)}
                  />
                </th>
              )}
              <th className={TH}>{t('staffList.table.person')}</th>
              <th className={TH}>{t('staffList.table.today')}</th>
              {!p.directory && <th className={cn(TH, side)}>{t('staffList.table.classrooms')}</th>}
              {!p.directory && <th className={TH}>{t('staffList.table.setUp')}</th>}
              {!p.directory && <th className={cn(TH, side)}>{t('staffList.table.login')}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[rgb(var(--border-secondary))]">
            {slice.rows.map((r) => {
              const on = p.selectedId === r.id
              const rooms = r.teaching.classrooms.length
              return (
                <tr
                  key={r.id}
                  data-row-id={r.id}
                  tabIndex={0}
                  aria-selected={on}
                  onClick={() => p.onOpen(r)}
                  onKeyDown={(e) => onKey(e, r)}
                  className={cn(
                    'cursor-pointer hover:bg-[rgb(var(--background-tertiary)/0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--border-focus))]',
                    on && 'bg-[rgb(var(--crayon-teal-soft)/0.45)] shadow-[inset_3px_0_0_rgb(var(--crayon-teal))] hover:bg-[rgb(var(--crayon-teal-soft)/0.55)]',
                  )}
                >
                  {p.checked && (
                    <td className="w-10 pl-4" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        size="sm"
                        aria-label={t('staffList.table.select', { name: r.name })}
                        checked={p.checked.has(r.id)}
                        onChange={(e) => p.onCheck?.(r.id, e.target.checked)}
                        onKeyDown={(e) => e.stopPropagation()}
                      />
                    </td>
                  )}
                  <td className={TD}><PersonCell row={r} /></td>
                  <td className={TD}><TodayChip today={r.today} /></td>
                  {!p.directory && (
                    <td className={cn(TD, side)}>
                      {r.readiness.classrooms === null && rooms === 0 ? (
                        <span className="text-[rgb(var(--text-tertiary))]">—</span>
                      ) : (
                        <span className="flex flex-col">
                          <b className={cn('font-semibold tabular-nums', rooms === 0 ? 'text-[rgb(var(--crayon-gold-ink))]' : 'text-[rgb(var(--text-primary))]')}>
                            {rooms === 0 ? t('staffList.table.noClassroom') : t('staffList.table.rooms', { count: rooms, n: localDigits(rooms, i18n.language) })}
                          </b>
                          {r.teaching.periods !== null && <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('staffList.table.periods', { count: r.teaching.periods })}</span>}
                        </span>
                      )}
                    </td>
                  )}
                  {!p.directory && <td className={TD}><ReadyDots row={r} /></td>}
                  {!p.directory && <td className={cn(TD, side)}><LoginChip login={r.login} /></td>}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      )}
      <Pager
        className="border-t border-[rgb(var(--border-secondary))] px-4 py-3"
        page={slice.page}
        pages={slice.pages}
        from={slice.from}
        to={slice.to}
        total={slice.total}
        size={p.size}
        sizes={PAGE_SIZES}
        onPage={p.onPage}
        onSize={p.onSize}
        labels={{
          range: (from, to, total) => t('staffList.footer.range', { from, to, total }),
          rowsPerPage: t('staffList.footer.rowsPerPage'),
          previous: t('staffList.footer.previous'),
          next: t('staffList.footer.next'),
          page: (n) => t('staffList.footer.page', { page: n }),
          nav: t('staffList.footer.nav'),
        }}
      />
    </div>
  )
}
