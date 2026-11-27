/**
 * The staff rows, as on the canvas: person (with a red line when something
 * is missing), today (a chip and when it ends), classrooms and students, set
 * up, login (and how long ago the invite went). A row opens the quick look
 * (`?sel=`); the box selects it for the dock. Fifteen at a time, then
 * "Show N more". Cards (or a phone) show the same people as cards.
 */
import type { KeyboardEvent } from 'react'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { cn, useMediaQuery } from '@edforge/ui'
import { Checkbox } from '@edforge/ui/forms'
import type { PersonRow } from '../../lib/people'
import { Chip, LoginChip, PersonCell, ReadyDots, TodayChip } from '../people-ui/parts'
import { daysAgo } from './quick-action'

const TH = 'px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const TD = 'px-3 py-3 align-middle'
export const STAFF_PAGE = 15

function Warning({ row }: { row: PersonRow }) {
  const { t } = useTranslation('people')
  if (row.flag === 'nophone') return <span className="mt-0.5 block text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{t('staffList.row.noPhone')}</span>
  if (row.flag === 'leftlogin') return <span className="mt-0.5 block text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{t('staffList.row.stillSignsIn')}</span>
  return null
}

function Classrooms({ row }: { row: PersonRow }) {
  const { t, i18n } = useTranslation('people')
  const n = row.teaching.classrooms.length
  if (n > 0) {
    return (
      <span className="flex flex-col">
        <span className="text-[rgb(var(--text-primary))]"><b className="font-semibold tabular-nums">{localDigits(n, i18n.language)}</b> {t('staffList.row.classrooms', { count: n })}</span>
        {row.teaching.students > 0 && <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('staffList.row.students', { count: row.teaching.students, n: localDigits(row.teaching.students, i18n.language) })}</span>}
      </span>
    )
  }
  if (row.readiness.classrooms === false && row.today.kind === 'long') {
    return (
      <span className="flex flex-col">
        <span className="text-[rgb(var(--text-primary))]">{t('staffList.row.none')}</span>
        <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('staffList.row.coveredAway')}</span>
      </span>
    )
  }
  if (row.readiness.classrooms === false) return <Chip hue="violet">{t('staffList.row.noClassroom')}</Chip>
  return <span className="text-[rgb(var(--text-tertiary))]">—</span>
}

function Login({ row, today }: { row: PersonRow; today: string }) {
  const { t, i18n } = useTranslation('people')
  const sub =
    row.login === 'invited'
      ? daysAgo(t, row.account?.lastInvitedAt, today, i18n.language)
      : row.flag === 'leftlogin' && row.account?.lastLoginAt
        ? t('staffList.row.lastSeen', { when: daysAgo(t, row.account.lastLoginAt, today, i18n.language) })
        : undefined
  return (
    <span className="flex flex-col items-start gap-0.5">
      <LoginChip login={row.login} />
      {sub && <span className="text-xs text-[rgb(var(--text-tertiary))]">{sub}</span>}
    </span>
  )
}

function SetUp({ row }: { row: PersonRow }) {
  const { t } = useTranslation('people')
  if (row.today.kind === 'suspended') return <span className="text-sm text-[rgb(var(--text-secondary))]">{t('staffList.row.paused')}</span>
  if (row.today.kind === 'left') return <span className="text-[rgb(var(--text-tertiary))]">—</span>
  return <ReadyDots row={row} />
}

export function StaffList(p: {
  rows: readonly PersonRow[]
  today: string
  selectedId?: string
  onOpen: (row: PersonRow) => void
  /** Ticked rows; absent hides the boxes. */
  checked?: ReadonlySet<string>
  onCheck?: (id: string, on: boolean) => void
  onCheckAll?: (ids: string[], on: boolean) => void
  shown: number
  onShowMore: () => void
  emptyText: string
  onClear?: () => void
  /** The quick look is open beside the list: Login gives way below 2xl. */
  compact?: boolean
  /** Readiness and login are not the caller's to see (directory view). */
  directory?: boolean
  cards?: boolean
}) {
  const { t, i18n } = useTranslation('people')
  const phone = useMediaQuery('(max-width: 767px)')
  const n = (v: number) => localDigits(v, i18n.language)
  const visible = p.rows.slice(0, p.shown)
  const more = p.rows.length - visible.length
  const side = p.compact ? 'hidden 2xl:table-cell' : ''
  const onKey = (e: KeyboardEvent<HTMLElement>, r: PersonRow) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      p.onOpen(r)
    }
  }
  if (p.rows.length === 0) {
    return (
      <div className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-6 py-12 text-center text-sm text-[rgb(var(--text-secondary))]">
        <p className="text-base font-semibold text-[rgb(var(--text-primary))]">{p.emptyText}</p>
        {p.onClear && (
          <p className="mt-1">
            {t('staffList.empty.tryAnother')}{' '}
            <button type="button" className="font-semibold text-[rgb(var(--text-primary))] hover:underline" onClick={p.onClear}>{t('staffList.empty.clear').toLowerCase()}</button>
          </p>
        )}
      </div>
    )
  }
  const footer = (
    <div className="flex items-center justify-between gap-3 border-t border-[rgb(var(--border-secondary))] px-4 py-3 first:border-t-0 text-sm text-[rgb(var(--text-secondary))]">
      <span>{t('staffList.footer.showing', { shown: n(visible.length), total: n(p.rows.length) })}</span>
      {more > 0 && (
        <button type="button" onClick={p.onShowMore} className="inline-flex h-9 items-center rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-3 font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]">
          {t('staffList.footer.showMore', { n: n(more) })}
        </button>
      )}
    </div>
  )
  if (p.cards || phone) {
    return (
      <div className="flex flex-col gap-3">
        <ul className={cn('grid gap-3 text-sm', phone ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2 2xl:grid-cols-3')} aria-label={t('staffList.table.caption')}>
          {visible.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                data-row-id={r.id}
                onClick={() => p.onOpen(r)}
                aria-current={p.selectedId === r.id || undefined}
                className={cn(
                  'flex h-full min-h-11 w-full flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-4 py-3.5 text-left hover:border-[rgb(var(--border-primary)/0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
                  p.selectedId === r.id && 'border-[rgb(var(--crayon-teal))] bg-[rgb(var(--crayon-teal-soft)/0.45)]',
                )}
              >
                <span className="flex flex-col">
                  <PersonCell row={r} />
                  {(r.flag === 'nophone' || r.flag === 'leftlogin') && <span className="pl-13"><Warning row={r} /></span>}
                </span>
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <TodayChip today={r.today} compact />
                  {!p.directory && <SetUp row={r} />}
                </span>
                {!p.directory && !phone && (
                  <span className="flex items-center justify-between gap-2 border-t border-[rgb(var(--border-secondary))] pt-2.5">
                    <Classrooms row={r} />
                    <LoginChip login={r.login} />
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
        <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">{footer}</div>
      </div>
    )
  }
  const ids = visible.map((r) => r.id)
  const all = !!p.checked && ids.length > 0 && ids.every((id) => p.checked!.has(id))
  return (
    <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-max text-sm xl:min-w-0">
          <caption className="sr-only">{t('staffList.table.caption')}</caption>
          <thead className="border-b border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))]">
            <tr>
              {p.checked && (
                <th className="w-10 pl-4">
                  <Checkbox size="sm" aria-label={t('staffList.table.selectPage')} checked={all} onChange={(e) => p.onCheckAll?.(ids, e.target.checked)} />
                </th>
              )}
              <th className={TH}>{t('staffList.table.person')}</th>
              <th className={TH}>{t('staffList.table.today')}</th>
              {!p.directory && <th className={TH}>{t('staffList.table.classrooms')}</th>}
              {!p.directory && <th className={TH}>{t('staffList.table.setUp')}</th>}
              {!p.directory && <th className={cn(TH, side)}>{t('staffList.table.login')}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[rgb(var(--border-secondary))]">
            {visible.map((r) => {
              const on = p.selectedId === r.id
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
                      <Checkbox size="sm" aria-label={t('staffList.table.select', { name: r.name })} checked={p.checked.has(r.id)} onChange={(e) => p.onCheck?.(r.id, e.target.checked)} onKeyDown={(e) => e.stopPropagation()} />
                    </td>
                  )}
                  <td className={TD}>
                    <PersonCell row={r} />
                    {(r.flag === 'nophone' || r.flag === 'leftlogin') && <span className="block pl-13"><Warning row={r} /></span>}
                  </td>
                  <td className={TD}><TodayChip today={r.today} /></td>
                  {!p.directory && <td className={TD}><Classrooms row={r} /></td>}
                  {!p.directory && <td className={TD}><SetUp row={r} /></td>}
                  {!p.directory && <td className={cn(TD, side)}><Login row={r} today={p.today} /></td>}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  )
}
