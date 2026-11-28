/**
 * The permission matrix on Roles & permissions: one role's defaults grouped
 * by area, or two roles side by side, where each cell says which of them may.
 */

import { Fragment } from 'react'
import { Check } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { cn } from '@/lib/utils'
import { MATRIX_ACTIONS, type MatrixArea, type Mark } from '@/lib/role-matrix'
import { useMatrixNames } from './matrix-names'

const MARK_CLASS: Record<Mark, string> = {
  yes: 'text-[rgb(var(--crayon-teal-ink))]',
  no: 'text-[rgb(var(--text-disabled))]',
  plus: 'rounded-md bg-[rgb(var(--crayon-teal-soft))] px-1.5 text-[rgb(var(--crayon-teal-ink))]',
  minus: 'rounded-md bg-[rgb(var(--background-tertiary))] px-1.5 text-[rgb(var(--text-secondary))]',
  na: '',
}

const MARK_GLYPH: Record<Exclude<Mark, 'yes' | 'na'>, string> = { no: '–', plus: '+', minus: '−' }

export function MarkGlyph({ mark, label }: { mark: Mark; label?: string }) {
  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn('inline-flex h-5.5 min-w-5.5 items-center justify-center text-xs font-semibold', MARK_CLASS[mark])}
    >
      {mark === 'yes' ? <Check className="h-4 w-4" aria-hidden="true" /> : mark === 'na' ? null : MARK_GLYPH[mark]}
    </span>
  )
}

export function RoleMatrixTable({ areas, roleName, otherName }: { areas: MatrixArea[]; roleName: string; otherName: string | null }) {
  const { t } = useTranslation('settings')
  const names = useMatrixNames()
  const cellLabel = (mark: Mark, resource: string, action: string) =>
    t(`rolesPage.cell.${mark}`, { resource: names.resource(resource), action: names.action(action), role: roleName, other: otherName ?? '' })
  const head = 'bg-[rgb(var(--background-primary))] px-2.5 py-2.5 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
  const cell = 'border-t border-[rgb(var(--border-secondary))] px-2.5 py-2'

  return (
    <div className="overflow-x-auto rounded-xl border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))]">
      <table className="w-full border-collapse whitespace-nowrap text-sm">
        <caption className="sr-only">{t('rolesPage.table.caption', { role: roleName })}</caption>
        <thead>
          <tr>
            <th scope="col" className={cn(head, 'text-left')}>
              {t('rolesPage.table.area')}
            </th>
            {MATRIX_ACTIONS.map((a) => (
              <th key={a} scope="col" className={cn(head, 'text-center')}>
                {names.action(a)}
              </th>
            ))}
            <th scope="col" className={cn(head, 'text-left')}>
              {t('rolesPage.table.also')}
            </th>
          </tr>
        </thead>
        <tbody>
          {areas.map((area) => (
            <Fragment key={area.category}>
              <tr>
                <th scope="rowgroup" colSpan={MATRIX_ACTIONS.length + 2} className={cn(cell, 'bg-[rgb(var(--background-primary))] text-left font-normal text-[rgb(var(--text-secondary))]')}>
                  <b className="font-semibold text-[rgb(var(--text-primary))]">{names.category(area.category)}</b>
                  <span className="text-[rgb(var(--text-tertiary))]"> · {t(`rolesPage.summary.${area.summary}`)}</span>
                </th>
              </tr>
              {area.rows.map((row) => (
                <tr key={row.resource}>
                  <th scope="row" title={row.description} className={cn(cell, 'text-left font-medium text-[rgb(var(--text-primary))]')}>
                    {names.resource(row.resource)}
                  </th>
                  {row.cells.map((mark, i) => (
                    <td key={MATRIX_ACTIONS[i]} className={cn(cell, 'text-center')}>
                      <MarkGlyph mark={mark} label={cellLabel(mark, row.resource, MATRIX_ACTIONS[i])} />
                    </td>
                  ))}
                  <td className={cn(cell, 'text-left text-xs')}>
                    <span className="flex flex-wrap gap-x-2.5">
                      {row.extras.map(({ action, mark }) => (
                        <span
                          key={action}
                          role="img"
                          aria-label={cellLabel(mark, row.resource, action)}
                          className={cn(mark === 'no' ? 'text-[rgb(var(--text-disabled))]' : 'font-semibold text-[rgb(var(--crayon-teal-ink))]', mark === 'minus' && 'text-[rgb(var(--text-secondary))]')}
                        >
                          {mark === 'plus' ? '+ ' : mark === 'minus' ? '− ' : ''}
                          {names.action(action)}
                        </span>
                      ))}
                    </span>
                  </td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}
