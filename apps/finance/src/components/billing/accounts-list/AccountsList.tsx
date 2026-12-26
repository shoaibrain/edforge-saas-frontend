/**
 * The Student accounts rows, as the server pages them (S4-07), in the
 * Student accounts ListSpec's columns (S8-05, `accounts-list-spec`): the
 * child, what they owe (with the previous dues inside it, the school's
 * carried-forward balance), what of it is past due when the server says
 * (`overdueAmount`), and the last payment, which gives way to Quick look.
 * The list is most owed first, and Owed shows the arrow. Each row is a link
 * to this page with `?sel=` (S6-05, L-5), so a new tab or a copied link
 * lands on the same quick look. The footer says how many are loaded and
 * loads the next page.
 */
import type { ReactNode } from 'react'
import { ArrowDown } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { ROW_LINK_ROW, Table, cn, type FieldSpec } from '@edforge/ui'
import type { AccountRow } from './accounts-view'

const TH = 'px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const TD = 'px-3 py-3 align-middle'

export function AccountsList(p: {
  rows: readonly AccountRow[]
  /** The ListSpec's columns for this width and Quick look. */
  fields: readonly FieldSpec<AccountRow>[]
  selectedId?: string
  emptyText: string
  onClear?: () => void
  /** How many are loaded, and the button that loads more. */
  footer?: ReactNode
  /** The server gave no order, so no column claims one. */
  unordered?: boolean
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountsList.${key}`, o)
  if (p.rows.length === 0) {
    return (
      <div className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-6 py-12 text-center text-sm text-[rgb(var(--text-secondary))]">
        <p>{p.emptyText}</p>
        {p.onClear && <button type="button" className="mt-3 font-semibold text-[rgb(var(--tint-ink))] hover:underline" onClick={p.onClear}>{k('empty.clear')}</button>}
        {p.footer && <div className="mt-3">{p.footer}</div>}
      </div>
    )
  }
  const end = (f: FieldSpec<AccountRow>) => f.column?.align === 'end' && 'text-right'
  return (
    <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <Table className="w-full min-w-max text-sm xl:min-w-0">
        <thead className="border-b border-[rgb(var(--border-secondary))]">
          <tr>
            {p.fields.map((f) => (
              <th key={f.id} aria-sort={f.id === 'owed' && !p.unordered ? 'descending' : undefined} className={cn(TH, end(f))}>
                {f.label}
                {f.id === 'owed' && !p.unordered && <ArrowDown className="ml-1 inline h-3 w-3 align-[-1px]" aria-hidden="true" />}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[rgb(var(--border-secondary))]">
          {p.rows.map((r) => (
            <tr
              key={r.account.id}
              aria-selected={p.selectedId === r.account.studentId}
              className={cn(ROW_LINK_ROW, 'cursor-pointer hover:bg-[rgb(var(--background-tertiary)/0.6)]', p.selectedId === r.account.studentId && 'bg-[rgb(var(--tint-soft)/0.5)]')}
            >
              {p.fields.map((f) => (
                <td key={f.id} className={cn(TD, end(f), f.id === 'late' && 'w-44', f.column?.className)}>
                  {f.value(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </Table>
      {p.footer && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[rgb(var(--border-secondary))] px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{p.footer}</div>}
    </div>
  )
}
