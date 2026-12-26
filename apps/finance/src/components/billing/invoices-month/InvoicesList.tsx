/**
 * The invoice list as the list board draws it (S8-04): the columns are the
 * Invoices ListSpec's (`invoices-list-spec`): invoice and period, student and
 * grade, a paid meter (dropped on a tablet and beside Quick look), what is
 * still owed, the due date (BS first for BS schools) with days late, and the
 * status in words. The sorted column shows the arrow. Each row is a link to
 * this page with `?sel=` (S6-05, L-5): a click or Enter opens the quick look,
 * and a new tab or a copied link lands on it. "By student" groups rows under
 * each student with what they owe. The rows are the server pages loaded so
 * far: while more are left, a student's sum says it covers the loaded
 * invoices only (S4-08, L-19), and the footer loads the next page.
 */
import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { ROW_LINK_CONTROL, ROW_LINK_ROW, TABLET_HIDDEN, cn, type FieldSpec } from '@edforge/ui'
import { Checkbox } from '@edforge/ui/forms'
import type { Invoice } from '@edforge/types'
import { groupByStudent } from './invoice-view'

export interface InvoicesListProps {
  rows: readonly Invoice[]
  /** The ListSpec's columns for this width and Quick look. */
  fields: readonly FieldSpec<Invoice>[]
  /** The sorted column and its direction. */
  /** Undefined while not every row is loaded: no column claims an order. */
  sorted?: { id: string; dir: 'ascending' | 'descending' }
  grouped: boolean
  gradeLabel: (code: string | undefined) => string
  money: (amount: number) => string
  selectedId?: string
  emptyText: string
  onClear?: () => void
  /** Invoices loaded when more server pages are left; absent when every invoice is loaded. */
  loaded?: number
  /** Under the rows: how many are loaded, and Load more. */
  footer?: ReactNode
  selected: ReadonlySet<string>
  onToggle: (id: string) => void
  onToggleAll: (ids: string[], on: boolean) => void
}

const TH = 'px-3 py-2.5 text-left text-xs font-semibold text-[rgb(var(--text-secondary))]'
const TD = 'px-3 py-3 align-middle'
/** Column widths by field id: the full table, then a tablet or Quick look (no Paid). */
const WIDTH: Record<string, [wide: string, narrow: string]> = {
  invoice: ['w-[17%] md:max-lg:w-[22%]', 'w-[22%]'],
  student: ['w-[25%] md:max-lg:w-[30%]', 'w-[30%]'],
  paid: ['w-[21%]', 'w-[21%]'],
  owed: ['w-[11%] md:max-lg:w-[15%]', 'w-[15%]'],
  due: ['w-[14%] md:max-lg:w-[18%]', 'w-[18%]'],
  status: ['w-[12%] md:max-lg:w-[15%]', 'w-[15%]'],
}

export function InvoicesList({ rows, fields, sorted, grouped, gradeLabel, money, selectedId, emptyText, onClear, loaded, footer, selected, onToggle, onToggleAll }: InvoicesListProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, opts?: Record<string, unknown>) => t(`invoicesMonth.${key}`, opts)
  const narrow = !fields.some((f) => f.priority === 3)
  const cellClass = (f: FieldSpec<Invoice>) => cn(f.column?.align === 'end' && 'text-right', f.column?.className, f.priority === 3 && TABLET_HIDDEN)

  const row = (inv: Invoice) => (
    <tr
      key={inv.id}
      aria-selected={selectedId === inv.id || undefined}
      className={cn(
        ROW_LINK_ROW,
        'cursor-pointer border-t border-[rgb(var(--border-secondary))] text-sm hover:bg-[rgb(var(--background-primary)/0.6)]',
        selected.has(inv.id) && 'bg-[rgb(var(--tint-soft)/0.3)]',
        selectedId === inv.id && 'bg-[rgb(var(--tint-soft)/0.45)] shadow-[inset_3px_0_0_rgb(var(--tint))]',
      )}
    >
      <td className={cn(TD, ROW_LINK_CONTROL, 'pr-0')}>
        <Checkbox size="sm" checked={selected.has(inv.id)} onChange={() => onToggle(inv.id)} aria-label={k('selection.selectRow', { number: inv.invoiceNumber })} />
      </td>
      {fields.map((f) => (
        <td key={f.id} className={cn(TD, cellClass(f))}>
          {f.value(inv)}
        </td>
      ))}
    </tr>
  )

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-6 py-12 text-center text-sm text-[rgb(var(--text-secondary))]">
        <p>{emptyText}</p>
        {onClear && (
          <button type="button" className="mt-3 font-semibold text-[rgb(var(--tint-ink))] hover:underline" onClick={onClear}>
            {k('empty.clear')}
          </button>
        )}
      </div>
    )
  }

  const allOn = rows.every((r) => selected.has(r.id))
  const Arrow = sorted?.dir === 'ascending' ? ArrowUp : ArrowDown
  return (
    <div className="@container overflow-x-auto rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <table className="w-full table-fixed @max-[36rem]:table-auto @max-[36rem]:min-w-max">
        <colgroup>
          <col className="w-10" />
          {fields.map((f) => (
            <col key={f.id} className={cn(WIDTH[f.id]?.[narrow ? 1 : 0], '@max-[36rem]:w-auto!', f.priority === 3 && TABLET_HIDDEN)} />
          ))}
        </colgroup>
        <thead className="bg-[rgb(var(--background-primary))]">
          <tr>
            <th scope="col" className={cn(TH, 'pr-0')}>
              <Checkbox
                size="sm"
                checked={allOn}
                indeterminate={rows.some((r) => selected.has(r.id)) && !allOn}
                onChange={() => onToggleAll(rows.map((r) => r.id), !allOn)}
                aria-label={k('selection.selectAll')}
              />
            </th>
            {fields.map((f) => (
              <th key={f.id} scope="col" aria-sort={f.id === sorted?.id ? sorted?.dir : undefined} className={cn(TH, f.column?.align === 'end' && 'text-right', f.priority === 3 && TABLET_HIDDEN)}>
                {f.label}
                {f.id === sorted?.id && <Arrow className="ml-1 inline h-3 w-3 align-[-1px]" aria-hidden="true" />}
              </th>
            ))}
          </tr>
        </thead>
        {grouped ? (
          groupByStudent(rows).map((g) => (
            <tbody key={g.studentId}>
              <tr className="border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary)/0.6)]">
                <th scope="rowgroup" colSpan={fields.length + 1} className="px-3 py-2 text-left text-sm font-normal">
                  <b className="font-semibold text-[rgb(var(--text-primary))]">{g.studentName}</b>
                  {g.grade && <span className="ml-2 text-[rgb(var(--text-secondary))]">{gradeLabel(g.grade)}</span>}
                  <span className="ml-2 text-xs text-[rgb(var(--text-tertiary))]">{loaded !== undefined ? k('table.groupSumLoaded', { count: g.invoices.length, owed: money(g.owed), loaded }) : k('table.groupSum', { count: g.invoices.length, owed: money(g.owed) })}</span>
                </th>
              </tr>
              {g.invoices.map(row)}
            </tbody>
          ))
        ) : (
          <tbody>{rows.map(row)}</tbody>
        )}
      </table>
      {footer && <div className="border-t border-[rgb(var(--border-secondary))] px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{footer}</div>}
    </div>
  )
}
