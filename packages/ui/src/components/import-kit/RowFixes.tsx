import { useId, useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn, focusRing } from '../../utils'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { buttons, card, sectionTitle } from './styles'
import { useImportNumber } from './number'
import { PlainInput } from '../forms/Plain'

export interface RowFixColumn {
  id: string
  label: string
}

/** A one-off problem the questions can't answer, on its own row of the file. */
export interface RowFix {
  /** The row's number in the file, as the school sees it in Excel. */
  rowNumber: number
  /** The values as sent, by column id. */
  cells: Readonly<Record<string, string>>
  problem: { columnId: string; message: string }
  /** The name lists show, when it differs from the first column as sent ("Angelina Porter" for a cell that says "Angelina"). */
  label?: string
}

export interface RowFixesProps {
  rows: readonly RowFix[]
  /** In the file's order; the first one names the row in lists. */
  columns: readonly RowFixColumn[]
  onFix: (rowNumber: number, columnId: string, value: string) => void
  onLeaveOut: (rowNumber: number) => void
  onLeaveAllOut: () => void
  /** Every row that needs a fix, when the list shows only the first few ("Leave all 14 out"). */
  total?: number
  /** `sheet` types over cells (desktop), `split` puts the chosen row beside the list (iPad), `list` opens a row (phone). */
  layout?: 'sheet' | 'split' | 'list'
  /** The chosen row, for `split` and `list`. */
  selectedRow?: number | null
  onSelectRow?: (rowNumber: number) => void
  className?: string
}

export function RowFixes({ rows, total, columns, onFix, onLeaveOut, onLeaveAllOut, layout, selectedRow, onSelectRow, className }: RowFixesProps) {
  const { t } = useTranslation('common')
  const n = useImportNumber()
  const breakpoint = useBreakpoint()
  const shape = layout ?? (breakpoint === 'phone' ? 'list' : breakpoint === 'tablet' ? 'split' : 'sheet')
  const chosen = rows.find((r) => r.rowNumber === selectedRow) ?? (shape === 'split' ? rows[0] : undefined)
  if (rows.length === 0) return null

  return (
    <section className={cn('flex flex-col gap-2', className)}>
      <div className="flex items-center gap-3 px-1">
        <h2 className={cn(sectionTitle, 'flex-1 px-0')}>{t('importKit.check.rowsToFix')}</h2>
        <button type="button" className={cn(buttons.plain, 'min-h-8')} onClick={onLeaveAllOut}>
          {t('importKit.check.leaveAllOut', { count: total ?? rows.length, n: n(total ?? rows.length) })}
        </button>
      </div>
      {shape === 'sheet' && <RowFixSheet rows={rows} columns={columns} onFix={onFix} onLeaveOut={onLeaveOut} />}
      {shape === 'split' && (
        <div className="grid grid-cols-[2fr_3fr] items-start gap-5">
          <RowFixList rows={rows} columns={columns} selectedRow={chosen?.rowNumber} onSelectRow={onSelectRow} />
          {chosen && <RowFixDetail key={chosen.rowNumber} row={chosen} columns={columns} onFix={onFix} onLeaveOut={onLeaveOut} />}
        </div>
      )}
      {shape === 'list' && <RowFixList rows={rows} columns={columns} selectedRow={selectedRow ?? undefined} onSelectRow={onSelectRow} />}
    </section>
  )
}

function RowFixSheet({ rows, columns, onFix, onLeaveOut }: Pick<RowFixesProps, 'rows' | 'columns' | 'onFix' | 'onLeaveOut'>) {
  const { t } = useTranslation('common')
  const n = useImportNumber()
  const th = 'border-b border-[rgb(var(--separator))] px-3 py-2.5 text-start text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]'
  return (
    <div className={cn(card, 'overflow-auto')}>
      <table className="w-full border-collapse text-sm leading-5.5">
        <thead>
          <tr>
            <th scope="col" className={th}>{t('importKit.check.row')}</th>
            {columns.map((c) => (
              <th key={c.id} scope="col" className={th}>{c.label}</th>
            ))}
            <th scope="col" className={th}>
              <span className="sr-only">{t('importKit.check.leaveOut')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const td = cn('px-3 py-2.5 align-top', i < rows.length - 1 && 'border-b border-[rgb(var(--separator))]')
            return (
              <tr key={r.rowNumber}>
                <td className={cn(td, 'text-[rgb(var(--text-secondary))] tabular-nums')}>{n(r.rowNumber)}</td>
                {columns.map((c) =>
                  c.id === r.problem.columnId ? (
                    <td key={c.id} className={cn(td, 'bg-[rgb(var(--state-warning-bg))]')}>
                      <CellFix row={r} column={c} onFix={onFix} />
                    </td>
                  ) : (
                    <td key={c.id} className={cn(td, 'tabular-nums text-[rgb(var(--text-primary))]')}>{r.cells[c.id]}</td>
                  ),
                )}
                <td className={td}>
                  <button
                    type="button"
                    className={cn(buttons.plain, 'min-h-8 px-2')}
                    aria-label={t('importKit.check.leaveRowOut', { n: n(r.rowNumber) })}
                    onClick={() => onLeaveOut(r.rowNumber)}
                  >
                    {t('importKit.check.leaveOut')}
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** The value as sent, typed over in place (desktop sheet): no box, a dashed warning line under it. */
function CellFix({ row, column, onFix }: { row: RowFix; column: RowFixColumn; onFix: RowFixesProps['onFix'] }) {
  const { t } = useTranslation('common')
  const n = useImportNumber()
  const whyId = useId()
  const sent = row.cells[column.id] ?? ''
  const ref = useRef<HTMLSpanElement>(null)
  const commit = () => {
    const value = ref.current?.textContent ?? ''
    if (value !== sent) onFix(row.rowNumber, column.id, value)
  }
  return (
    <>
      <span
        ref={ref}
        role="textbox"
        tabIndex={0}
        contentEditable
        suppressContentEditableWarning
        aria-label={t('importKit.check.cellLabel', { column: column.label, n: n(row.rowNumber) })}
        aria-describedby={whyId}
        aria-invalid="true"
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            commit()
          }
          if (e.key === 'Escape' && ref.current) ref.current.textContent = sent
        }}
        className="block min-h-5 border-b border-dashed border-[rgb(var(--state-warning-fg))] text-[rgb(var(--text-primary))] tabular-nums outline-none"
      >
        {sent}
      </span>
      <span id={whyId} className="mt-0.5 block text-xs leading-5.5 text-[rgb(var(--state-warning-fg))]">
        {row.problem.message}
      </span>
    </>
  )
}

function RowFixList({ rows, columns, selectedRow, onSelectRow }: { rows: readonly RowFix[]; columns: readonly RowFixColumn[]; selectedRow?: number; onSelectRow?: (rowNumber: number) => void }) {
  const { t } = useTranslation('common')
  const n = useImportNumber()
  const name = columns[0]?.id
  return (
    <ul className="m-0 list-none overflow-hidden rounded-[12px] bg-[rgb(var(--background-secondary))] p-0">
      {rows.map((r, i) => {
        const on = r.rowNumber === selectedRow
        return (
          <li key={r.rowNumber} className={cn(i > 0 && 'border-t-[0.5px] border-[rgb(var(--separator))]')}>
            <button
              type="button"
              aria-current={on || undefined}
              onClick={() => onSelectRow?.(r.rowNumber)}
              className={cn(
                'flex min-h-14 w-full items-center gap-3 px-4 py-2 text-start',
                on ? 'bg-[rgb(var(--background-tertiary))]' : 'hover:bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_50%,rgb(var(--background-secondary)))]',
                focusRing,
              )}
            >
              <span className="w-16 shrink-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))] tabular-nums">
                {t('importKit.check.rowN', { n: n(r.rowNumber) })}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-phone-subhead leading-5 font-semibold text-[rgb(var(--text-primary))]">{r.label ?? (name ? r.cells[name] : '')}</span>
                <span className="block text-phone-footnote leading-4.5 text-[rgb(var(--state-warning-fg))]">{r.problem.message}</span>
              </span>
              <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-[rgb(var(--text-tertiary))]" />
            </button>
          </li>
        )
      })}
    </ul>
  )
}

export interface RowFixDetailProps {
  row: RowFix
  columns: readonly RowFixColumn[]
  onFix: RowFixesProps['onFix']
  onLeaveOut: RowFixesProps['onLeaveOut']
  /** In a phone sheet: no card, and the sheet's own head names the row. */
  bare?: boolean
  className?: string
}

/** One row with its values as sent and the problem field to fix; the iPad's right column and the phone's sheet. */
export function RowFixDetail({ row, columns, onFix, onLeaveOut, bare, className }: RowFixDetailProps) {
  const { t } = useTranslation('common')
  const n = useImportNumber()
  const [name, ...fields] = columns
  const problem = columns.find((c) => c.id === row.problem.columnId)
  const [value, setValue] = useState(problem ? (row.cells[problem.id] ?? '') : '')
  const hintId = useId()
  const baseId = useId()
  const shown = problem && problem.id === name?.id ? [name, ...fields] : fields
  return (
    <div className={cn(!bare && cn(card, 'p-4 md:p-5'), className)}>
      {!bare && (
        <>
          <div className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{t('importKit.check.rowAsSent', { n: n(row.rowNumber) })}</div>
          <h3 className="m-0 mt-1 mb-4 text-base leading-6 font-semibold">{row.label ?? (name ? row.cells[name.id] : '')}</h3>
        </>
      )}
      <div className="flex flex-col gap-3">
        {shown.map((c) => {
          const bad = c.id === row.problem.columnId
          const id = `${baseId}-${c.id}`
          return (
            <div key={c.id} className="flex flex-col gap-1.5">
              <label htmlFor={id} className="text-phone-footnote leading-5.5 font-semibold text-[rgb(var(--text-secondary))]">
                {c.label}
              </label>
              <PlainInput
                id={id}
                readOnly={!bad}
                value={bad ? value : (row.cells[c.id] ?? '')}
                onChange={bad ? (e) => setValue(e.target.value) : undefined}
                aria-invalid={bad || undefined}
                aria-describedby={bad ? hintId : undefined}
                className={cn(
                  'min-h-11 w-full rounded-[12px] border bg-[rgb(var(--background-secondary))] px-3 py-2.5 text-base leading-5.5 text-[rgb(var(--text-primary))] tabular-nums outline-none focus:outline-2 focus:outline-solid focus:-outline-offset-1 focus:outline-[rgb(var(--tint))]',
                  bad ? 'border-[rgb(var(--state-warning-fg))]' : 'border-[rgb(var(--border-primary))]',
                )}
              />
              {bad && (
                <div id={hintId} className="text-phone-footnote leading-5.5 text-[rgb(var(--state-warning-fg))]">
                  {row.problem.message}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={buttons.gray} disabled={!problem} onClick={() => problem && onFix(row.rowNumber, problem.id, value)}>
          {t('importKit.check.saveFix')}
        </button>
        <button type="button" className={buttons.plain} onClick={() => onLeaveOut(row.rowNumber)}>
          {t('importKit.check.leaveThisRowOut')}
        </button>
      </div>
    </div>
  )
}
