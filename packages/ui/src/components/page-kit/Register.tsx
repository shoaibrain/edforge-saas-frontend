/**
 * Register: a school's classes at a glance, grades down and sections across,
 * with ink only on the exceptions (the Academics overview's "Attendance
 * today", the review's `.rcb` and `.ovb`). An ordinary cell is quiet; a cell
 * below the line is drawn in ink with its note ("3 away"); a cell still
 * waiting says so in the warning colour and carries its one action (Remind).
 *
 * `table` (an upright phone): a real table, one row per grade, one column per
 * section. `board` (iPad and desktop): the grades across the width, one card
 * per grade holding its sections, a waiting grade ringed. `auto` picks by
 * width. The numbers are the caller's, in the reader's digits.
 */
import type { ReactNode } from 'react'
import { cn } from '../../utils'
import { useIsPhone } from '../../hooks/useBreakpoint'
import { Table, TableCell, TableHead, TableHeader, TableRow } from '../Table'

export interface RegisterCell {
  /** The column it sits in: the section ("A"). */
  column: string
  /** The figure, e.g. present today. */
  value?: ReactNode
  /** Out of, drawn quietly after a slash: enrolled. */
  total?: ReactNode
  /** Below the line: the figure is drawn in ink, with `note` beside it. */
  exception?: boolean
  /** Beside an exception: "3 away". */
  note?: ReactNode
  /** Nothing in yet: `waiting` words in the warning colour instead of the figure. */
  waiting?: ReactNode
  /** The one thing to do about a waiting cell, e.g. a Remind button. */
  action?: ReactNode
}

export interface RegisterRow {
  id: string
  /** The grade: "Grade 4", "LKG". */
  label: ReactNode
  cells: RegisterCell[]
}

export interface RegisterColumn {
  key: string
  /** The table's head: "Section A". */
  label: ReactNode
  /** The board's short mark before a figure: "A". */
  short?: ReactNode
}

export interface RegisterProps {
  /** What the register is, for assistive tech: "Attendance today". */
  label: string
  /** The table's first head: "Grade". */
  rowHeader: ReactNode
  columns: RegisterColumn[]
  rows: RegisterRow[]
  /** Read for a grade with no such section: "No section B". */
  noCell: (column: RegisterColumn) => string
  /** @default 'auto' */
  layout?: 'auto' | 'table' | 'board'
  className?: string
}

function Figure({ cell, board }: { cell: RegisterCell; board: boolean }) {
  if (cell.waiting) {
    return (
      <>
        <span className="font-semibold text-[rgb(var(--state-warning-fg))]">{cell.waiting}</span>
        {cell.action && <span className={cn('flex-none', board && 'ms-auto')}>{cell.action}</span>}
      </>
    )
  }
  return (
    <>
      <span
        className={cn(
          'tabular-nums',
          board || cell.exception ? 'font-semibold text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-secondary))]',
        )}
      >
        {cell.value}
        {cell.total !== undefined && <span className="font-normal text-[rgb(var(--text-tertiary))]">/{cell.total}</span>}
      </span>
      {cell.exception && cell.note && <span className="text-xs leading-4 text-[rgb(var(--text-secondary))]">{cell.note}</span>}
    </>
  )
}

function RegisterTable({ label, rowHeader, columns, rows, noCell, className }: RegisterProps) {
  return (
    <Table aria-label={label} className={cn('w-full border-collapse text-sm leading-5', className)}>
      <TableHeader>
        <TableRow className="border-b-0 hover:bg-transparent">
          <TableHead scope="col" className="h-auto w-[34%] px-0 pb-1.5 pt-2.5 text-start text-xs font-semibold leading-4 text-[rgb(var(--text-secondary))]">
            {rowHeader}
          </TableHead>
          {columns.map((c) => (
            <TableHead key={c.key} scope="col" className="h-auto px-0 pb-1.5 pt-2.5 text-start text-xs font-semibold leading-4 text-[rgb(var(--text-secondary))]">
              {c.label}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <tbody>
        {rows.map((row) => (
          <TableRow key={row.id} data-register-row={row.id} className="border-b-0 border-t-[0.5px] border-[rgb(var(--separator))] hover:bg-transparent">
            <TableHead scope="row" className="h-11 px-0 py-2 text-start font-semibold text-[rgb(var(--text-primary))]">
              {row.label}
            </TableHead>
            {columns.map((c) => {
              const cell = row.cells.find((x) => x.column === c.key)
              return (
                <TableCell key={c.key} aria-label={cell ? undefined : noCell(c)} data-waiting={cell?.waiting ? '' : undefined} data-exception={cell?.exception ? '' : undefined} className="h-11 px-0 py-2">
                  {cell && (
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <Figure cell={cell} board={false} />
                    </span>
                  )}
                </TableCell>
              )
            })}
          </TableRow>
        ))}
      </tbody>
    </Table>
  )
}

function RegisterBoard({ label, columns, rows, className }: RegisterProps) {
  return (
    <ul aria-label={label} className={cn('m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-2 p-0', className)}>
      {rows.map((row) => {
        const waiting = row.cells.some((c) => c.waiting)
        const several = row.cells.length > 1
        return (
          <li
            key={row.id}
            data-register-row={row.id}
            data-waiting={waiting ? '' : undefined}
            className={cn(
              'flex min-h-21 flex-col gap-1.5 rounded-[14px] bg-[rgb(var(--background-secondary))] px-3.5 py-3',
              waiting && 'shadow-[inset_0_0_0_1.5px_rgb(var(--state-warning-fg))]',
            )}
          >
            <span className="text-[0.9375rem] font-semibold leading-5 text-[rgb(var(--text-primary))]">{row.label}</span>
            {row.cells.map((cell) => {
              const column = columns.find((c) => c.key === cell.column)
              return (
                <span
                  key={cell.column}
                  data-exception={cell.exception ? '' : undefined}
                  className="flex min-h-6 flex-wrap items-center gap-1.5 text-[0.9375rem] leading-5"
                >
                  {several && <span className="w-4.5 flex-none font-semibold text-[rgb(var(--text-secondary))]">{column?.short ?? cell.column}</span>}
                  <Figure cell={cell} board />
                </span>
              )
            })}
          </li>
        )
      })}
    </ul>
  )
}

export function Register(props: RegisterProps) {
  const phone = useIsPhone()
  const layout = props.layout === 'auto' || props.layout === undefined ? (phone ? 'table' : 'board') : props.layout
  return layout === 'table' ? <RegisterTable {...props} /> : <RegisterBoard {...props} />
}
