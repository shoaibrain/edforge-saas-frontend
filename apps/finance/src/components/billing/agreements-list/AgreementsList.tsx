/**
 * The agreements, as a list or as a term map. A row shows the agreement and
 * its payer, the children, the fees it replaces, its term on the school year
 * with today marked, what was agreed, what came in of what was billed, and
 * its standing. Rows open the quick look by click or Enter.
 */
import type { KeyboardEvent } from 'react'
import { personPicture } from '@edforge/ui/avatar'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Pager, cn } from '@edforge/ui'
import { dayLabel, pageOf, PAGE_SIZES, type CalendarKind } from '../../../lib/finance'
import { feeTypeLabel } from '../../shared/fee-types'
import { TermBar } from '../agreements-shared/TermBar'
import { termTone } from '../agreements-shared/term-tone'
import type { AgreementRow } from './agreement-view'
import { PILL, firstNames, standingLabel } from './standing-label'

export interface AgreementsListProps {
  rows: readonly AgreementRow[]
  view: 'list' | 'map'
  calendar: CalendarKind
  lang: 'en' | 'ne'
  money: (n: number) => string
  selectedId?: string
  onOpen: (row: AgreementRow) => void
  page?: number
  size: number
  onPage: (page: number) => void
  onSize: (size: number) => void
  emptyText: string
  onClear?: () => void
  /** The quick look is open beside the list: below 2xl, Replaces and Term give way to it. */
  compact?: boolean
}

const TH = 'px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const TD = 'px-3 py-3 align-middle'

export function AgreementsList(p: AgreementsListProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`agreementsList.${key}`, o)
  const slice = pageOf(p.rows, p.page, p.size)
  const side = p.compact ? 'hidden 2xl:table-cell' : ''
  const day = (iso: string) => dayLabel(iso, p.calendar, p.lang)
  const onKey = (e: KeyboardEvent<HTMLElement>, r: AgreementRow) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      p.onOpen(r)
    }
  }

  if (p.rows.length === 0) {
    return (
      <div className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-6 py-12 text-center text-sm text-[rgb(var(--text-secondary))]">
        <p>{p.emptyText}</p>
        {p.onClear && (
          <button type="button" className="mt-3 font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline" onClick={p.onClear}>
            {k('empty.clear')}
          </button>
        )}
      </div>
    )
  }

  const pager = (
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
        range: (from, to, total) => k('footer.range', { from, to, total }),
        rowsPerPage: k('footer.rowsPerPage'),
        previous: k('footer.previous'),
        next: k('footer.next'),
        page: (n) => k('footer.page', { page: n }),
        nav: k('footer.nav'),
      }}
    />
  )

  if (p.view === 'map') {
    return (
      <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
        <ul className="flex flex-col gap-1 p-3">
          {slice.rows.map((r) => {
            const st = standingLabel(r, k)
            return (
              <li key={r.agreement.id}>
                <button
                  type="button"
                  onClick={() => p.onOpen(r)}
                  aria-label={k('table.rowAria', { title: r.agreement.title, children: k('table.children', { count: r.kids.length }), agreed: p.money(r.agreed), standing: st.text })}
                  className={cn(
                    'grid w-full grid-cols-[240px_minmax(0,1fr)_120px] items-center gap-4 rounded-xl px-3 py-2 text-left hover:bg-[rgb(var(--background-primary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
                    p.selectedId === r.agreement.id && 'bg-[rgb(var(--crayon-teal-soft)/0.45)]',
                  )}
                >
                  <span className="min-w-0">
                    <b className="block truncate text-sm text-[rgb(var(--text-primary))]">{r.agreement.title}</b>
                    <span className="block truncate text-xs text-[rgb(var(--text-secondary))]">{firstNames(r, k('table.unnamed'))}</span>
                  </span>
                  <TermBar term={r.term} tone={termTone(r.standing.standing, r.standing.ending)} label={`${day(r.agreement.effectiveFrom)} – ${day(r.agreement.effectiveTo)}`} size="lg" />
                  <span className="text-right text-sm font-bold tabular-nums text-[rgb(var(--text-primary))]">{p.money(r.agreed)}</span>
                </button>
              </li>
            )
          })}
        </ul>
        <p className="px-6 pb-3 text-xs text-[rgb(var(--text-secondary))]">{k('map.legend')}</p>
        {pager}
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-max xl:min-w-0 table-fixed">
          <colgroup>
            <col className="w-[22%]" />
            <col className="w-[18%]" />
            <col className="w-[14%]" />
            <col className="w-[16%]" />
            <col className="w-[10%]" />
            <col className="w-[12%]" />
            <col className="w-[8%]" />
          </colgroup>
          <thead className="bg-[rgb(var(--background-primary))]">
            <tr>
              <th scope="col" className={TH}>{k('table.agreement')}</th>
              <th scope="col" className={TH}>{k('table.children')}</th>
              <th scope="col" className={cn(TH, side)}>{k('table.replaces')}</th>
              <th scope="col" className={cn(TH, side)}>{k('table.term')}</th>
              <th scope="col" className={cn(TH, 'text-right')}>{k('table.agreed')}</th>
              <th scope="col" className={TH}>{k('table.collected')}</th>
              <th scope="col" className={TH}>{k('table.standing')}</th>
            </tr>
          </thead>
          <tbody>
            {slice.rows.map((r) => {
              const a = r.agreement
              const st = standingLabel(r, k)
              const pct = r.billed > 0 ? Math.min(100, Math.round((r.collected / r.billed) * 100)) : 0
              const fees = a.coveredFeeTypes
              const left = r.standing.standing === 'draft' || r.standing.standing === 'upcoming' ? k('table.startsOn', { date: day(a.effectiveFrom) }) : r.standing.standing === 'ended' ? k(`standing.${r.standing.ended ?? 'expired'}`) : k('table.daysLeft', { count: r.standing.daysLeft })
              return (
                <tr
                  key={a.id}
                  data-row-id={a.id}
                  tabIndex={0}
                  onClick={() => p.onOpen(r)}
                  onKeyDown={(e) => onKey(e, r)}
                  aria-selected={p.selectedId === a.id || undefined}
                  aria-label={k('table.rowAria', { title: a.title, children: k('table.children', { count: r.kids.length }), agreed: p.money(r.agreed), standing: st.text })}
                  className={cn(
                    'cursor-pointer border-t border-[rgb(var(--border-secondary))] text-sm hover:bg-[rgb(var(--background-primary)/0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--border-focus))]',
                    p.selectedId === a.id && 'bg-[rgb(var(--crayon-teal-soft)/0.45)] shadow-[inset_3px_0_0_rgb(var(--crayon-teal))]',
                  )}
                >
                  <td className={TD}>
                    <span className={cn('block truncate font-semibold', r.standing.standing === 'ended' ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--text-primary))]')}>{a.title}</span>
                    <span className="block truncate text-xs text-[rgb(var(--text-secondary))]">{[a.payer?.name, a.payer?.phone].filter(Boolean).join(' · ')}</span>
                    {r.standing.test && <span className="block text-xs italic text-[rgb(var(--text-tertiary))]">{k('table.test')}</span>}
                  </td>
                  <td className={TD}>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="flex flex-none -space-x-2">
                        {r.kids.slice(0, 3).map((kid) => (
                          <Avatar key={kid.studentId} name={kid.name || '?'} src={personPicture('student', kid.studentId)} size="sm" className="ring-2 ring-[rgb(var(--background-secondary))]" />
                        ))}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-[rgb(var(--text-primary))]">{firstNames(r, k('table.unnamed'))}</span>
                        <span className="block text-xs text-[rgb(var(--text-secondary))]">{k('table.children', { count: r.kids.length })}</span>
                      </span>
                    </span>
                  </td>
                  <td className={cn(TD, side)}>
                    <span className="flex flex-wrap gap-1">
                      {fees.slice(0, 2).map((f) => (
                        <span key={f} className="inline-flex h-6 items-center rounded-md bg-[rgb(var(--crayon-gold-soft))] px-2 text-xs font-semibold text-[rgb(var(--crayon-gold-ink))]">{feeTypeLabel(t, f)}</span>
                      ))}
                      {fees.length > 2 && <span className="inline-flex h-6 items-center rounded-md bg-[rgb(var(--background-tertiary))] px-2 text-xs font-semibold text-[rgb(var(--text-secondary))]">+{fees.length - 2}</span>}
                    </span>
                  </td>
                  <td className={cn(TD, side)}>
                    <TermBar term={r.term} tone={termTone(r.standing.standing, r.standing.ending)} label={`${day(a.effectiveFrom)} – ${day(a.effectiveTo)}`} />
                    <span className="mt-1 flex justify-between gap-2 text-xs text-[rgb(var(--text-secondary))]">
                      <span className="truncate">{day(a.effectiveFrom)}</span>
                      <span className="truncate">{day(a.effectiveTo)}</span>
                    </span>
                    <span className={cn('block text-xs font-semibold', r.standing.ending ? 'text-[rgb(var(--crayon-orange-ink))]' : 'text-[rgb(var(--text-secondary))]')}>{left}</span>
                  </td>
                  <td className={cn(TD, 'whitespace-nowrap text-right font-bold tabular-nums text-[rgb(var(--text-primary))]')}>{p.money(r.agreed)}</td>
                  <td className={TD}>
                    {r.billed > 0 ? (
                      <>
                        <span className="flex h-1.5 overflow-hidden rounded-full bg-[rgb(var(--crayon-gold-soft))]" aria-hidden="true">
                          <span className="block h-full bg-[rgb(var(--crayon-teal))]" style={{ width: `${pct}%` }} />
                        </span>
                        <span className="mt-1 block text-xs tabular-nums text-[rgb(var(--text-secondary))]">{k('table.paidOf', { collected: p.money(r.collected), billed: p.money(r.billed) })}</span>
                      </>
                    ) : (
                      <span className="text-xs text-[rgb(var(--text-secondary))]">{k('table.nothingBilled')}</span>
                    )}
                    {r.outstanding > 0 && r.standing.standing !== 'ended' ? (
                      <span className={cn('block text-xs font-semibold', r.standing.behind ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--crayon-gold-ink))]')}>{k('table.owed', { owed: p.money(r.outstanding) })}</span>
                    ) : r.toBill > 0 && r.billed > 0 ? (
                      <span className="block text-xs font-semibold text-[rgb(var(--crayon-gold-ink))]">{k('table.toBill', { amount: p.money(r.toBill) })}</span>
                    ) : null}
                  </td>
                  <td className={TD}>
                    <span className={cn('inline-flex h-6 items-center rounded-full px-2.5 text-xs font-bold', PILL[st.tone])}>{st.text}</span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {pager}
    </div>
  )
}
