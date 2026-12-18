/**
 * The mark ledger on an iPad and a computer (AC-10, `classes/marks.html`):
 * one row per answer book, a field per part, the total with its 2078 letter
 * grade, and ⋯ at the end of the row for Exempt. What is wrong with a mark is
 * said under the student's name, with the fix as a button. Enter moves down
 * a column, Tab across.
 */
import type { KeyboardEvent } from 'react'
import { ChevronDown, MoreHorizontal } from 'lucide-react'
import { Avatar, Button, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, cn } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import type { LedgerPart, LedgerRow } from './ledger-model'
import { MarkMenu } from './MarkMenu'
import { MarkSay, type LedgerActions, type LedgerWords } from './MarkSay'

export interface MarkLedgerProps extends LedgerActions {
  rows: readonly LedgerRow[]
  parts: readonly LedgerPart[]
  full: number
  canType: boolean
  w: LedgerWords
}

const MARK_FIELD = 'h-11 w-18 rounded-xl border bg-background-primary text-center text-lg font-semibold tabular-nums text-text-primary outline-none focus:border-tint focus:ring-3 focus:ring-tint-soft'

export function MarkResult({ row, w }: { row: LedgerRow; w: LedgerWords }) {
  if (row.exempt) return null
  const g = row.grade
  if (!g) return <span className="text-base font-semibold text-text-secondary">–</span>
  const ng = g.letter === 'NG'
  return (
    <span className={cn('whitespace-nowrap text-base font-semibold leading-5 tabular-nums', ng ? 'text-state-danger-fg' : 'text-text-primary')}>
      {w.num(g.total)} · {g.letter}
      <small className="block text-sm font-normal leading-4.5 text-text-secondary">{g.failed ? w.t('ngPart', { part: g.failed.label, pct: w.num(g.failed.passPercent) }) : w.t('gp', { gp: w.num(Number(g.gp.toFixed(1))) })}</small>
    </span>
  )
}

export function RowMenu({ row, w, onExempt, children }: { row: LedgerRow; w: LedgerWords; onExempt: LedgerActions['onExempt']; children: (p: { toggle: () => void; props: Record<string, unknown> }) => React.ReactNode }) {
  return (
    <MarkMenu
      label={w.t('moreFor', { name: row.name })}
      items={[
        { id: 'marks', label: w.t('hasMarks'), hint: w.t('hasMarksHint'), checked: !row.exempt, onSelect: () => onExempt(row.id, false) },
        { id: 'exempt', label: w.t('exempt'), hint: w.t('exemptHint'), checked: row.exempt, onSelect: () => onExempt(row.id, true) },
      ]}
      trigger={children}
    />
  )
}

export function MarkLedger({ rows, parts, full, canType, w, ...act }: MarkLedgerProps) {
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const down = e.key === 'Enter' || e.key === 'ArrowDown'
    if (!down && e.key !== 'ArrowUp') return
    e.preventDefault()
    const col = e.currentTarget.dataset.col
    const all = Array.from(e.currentTarget.closest('table')?.querySelectorAll<HTMLInputElement>(`input[data-col="${col}"]`) ?? [])
    const next = all[all.indexOf(e.currentTarget) + (down && !e.shiftKey ? 1 : -1)]
    if (next) {
      next.focus()
      next.select()
    }
  }
  return (
    <Table data-clarity-mask="true" className="w-full border-separate border-spacing-0 overflow-hidden rounded-2xl bg-background-secondary">
      <TableHeader>
        <TableRow className="border-b-0 hover:bg-transparent">
          <TableHead scope="col" className="sticky top-0 z-2 border-b border-separator bg-background-secondary px-3 py-2.5 text-left text-sm font-semibold text-text-secondary">{w.t('student')}</TableHead>
          {parts.map((p) => (
            <TableHead key={p.code || 'all'} scope="col" className="sticky top-0 z-2 w-28 border-b border-separator bg-background-secondary px-3 py-2.5 text-center text-sm font-semibold text-text-secondary">
              {p.label}
              <span className="ml-1 font-normal text-text-tertiary">/{w.num(p.full)}</span>
            </TableHead>
          ))}
          <TableHead scope="col" className="sticky top-0 z-2 w-24 border-b border-separator bg-background-secondary py-2.5 pl-3 pr-4 text-right text-sm font-semibold text-text-secondary">
            {w.t('total')}
            <span className="ml-1 font-normal text-text-tertiary">/{w.num(full)}</span>
          </TableHead>
          {canType && (
            <TableHead scope="col" className="sticky top-0 z-2 w-10 border-b border-separator bg-background-secondary">
              <span className="sr-only">{w.t('more')}</span>
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r, i) => (
          <TableRow key={r.id} data-row={r.id} className="border-b-0 hover:bg-transparent [&:last-child>td]:border-b-0">
            <TableCell className="border-b border-separator px-3 py-2 align-middle">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar decorative name={r.name} src={personPicture('student', r.studentId)} size="md" />
                <div className="min-w-0">
                  <div className="text-base font-semibold leading-5 text-text-primary">{r.name}</div>
                  {r.number && <div className="text-sm leading-4.5 text-text-secondary">{r.number}</div>}
                  <MarkSay row={r} w={w} canType={canType} {...act} />
                </div>
              </div>
            </TableCell>
            {r.exempt ? (
              <TableCell colSpan={parts.length} className="border-b border-separator px-3 py-2 text-center align-middle">
                {canType ? (
                  <RowMenu row={r} w={w} onExempt={act.onExempt}>
                    {({ toggle, props }) => (
                      <button type="button" {...props} onClick={toggle} aria-label={w.t('exemptChange', { name: r.name })} className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-background-tertiary px-3 text-sm font-semibold text-text-primary">
                        {w.t('exempt')}
                        <ChevronDown aria-hidden="true" className="h-4 w-4" />
                      </button>
                    )}
                  </RowMenu>
                ) : (
                  <span className="text-base font-semibold text-text-secondary">{w.t('exempt')}</span>
                )}
              </TableCell>
            ) : (
              r.cells.map((c, j) => (
                <TableCell key={c.code || 'all'} className="border-b border-separator px-3 py-2 text-center align-middle">
                  {canType ? (
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      data-col={j}
                      data-row={i}
                      value={c.text}
                      onChange={(ev) => act.onType(r.id, c.code, ev.target.value)}
                      onFocus={(ev) => ev.currentTarget.select()}
                      onKeyDown={onKey}
                      aria-label={w.t('cellAria', { part: c.label, name: r.name, full: w.num(c.full) })}
                      aria-invalid={c.bad ? true : undefined}
                      className={cn(MARK_FIELD, c.bad ? 'border-state-danger-fg' : j === 0 && r.typo ? 'border-state-warning-fg' : 'border-border-primary')}
                    />
                  ) : (
                    <span className="inline-flex min-w-18 justify-center text-lg font-semibold leading-5.5 tabular-nums text-text-primary">{c.text ? w.num(Number(c.text) || 0) : <span className="text-text-secondary">–</span>}</span>
                  )}
                </TableCell>
              ))
            )}
            <TableCell className="border-b border-separator py-2 pl-3 pr-4 text-right align-middle">
              <MarkResult row={r} w={w} />
            </TableCell>
            {canType && (
              <TableCell className="w-10 border-b border-separator p-0 align-middle">
                <RowMenu row={r} w={w} onExempt={act.onExempt}>
                  {({ toggle, props }) => (
                    <Button variant="ghost" size="sm" {...props} onClick={toggle} aria-label={w.t('moreFor', { name: r.name })} className="min-h-8 px-1.5 text-text-secondary">
                      <MoreHorizontal aria-hidden="true" className="h-4 w-4" />
                    </Button>
                  )}
                </RowMenu>
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
