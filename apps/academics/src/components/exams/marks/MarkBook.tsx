/**
 * Marks on a phone (AC-10): answer-book mode. One answer book at a time with
 * a big field per part the teacher may enter, Next to the next book still
 * without marks, and the last three entered below; or the class list to jump
 * to anyone.
 */
import { useEffect, useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Avatar, SegmentedControl, cn } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import type { LedgerRow } from './ledger-model'
import { MarkResult, RowMenu } from './MarkLedger'
import { MarkSay, type LedgerActions, type LedgerWords } from './MarkSay'

export interface MarkBookProps extends LedgerActions {
  rows: readonly LedgerRow[]
  canType: boolean
  w: LedgerWords
}

function shown(r: LedgerRow, w: LedgerWords): string {
  return r.exempt ? w.t('exempt') : r.cells.map((c) => (c.value === null ? '–' : w.num(c.value))).join(' + ')
}

function MiniRow({ r, w, onOpen }: { r: LedgerRow; w: LedgerWords; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="flex min-h-14 w-full items-center gap-3 border-t border-separator py-1.5 text-left first:border-t-0">
      <Avatar decorative name={r.name} src={personPicture('student', r.studentId)} size="md" className="h-9 w-9" />
      <span className="min-w-0 flex-1 text-base font-medium leading-5 text-text-primary">
        {r.name}
        {r.number && <span className="block text-xs text-text-tertiary">{r.number}</span>}
      </span>
      <span className="text-right text-base font-semibold tabular-nums text-text-primary">{shown(r, w)}</span>
    </button>
  )
}

export function MarkBook({ rows, canType, w, ...act }: MarkBookProps) {
  const [view, setView] = useState<'books' | 'list'>('books')
  const [cur, setCur] = useState<string | null>(null)
  const [order, setOrder] = useState<string[]>([])
  const field = useRef<HTMLInputElement>(null)
  const firstOpen = rows.find((r) => !r.entered)?.id ?? rows[0]?.id ?? null
  const id = cur && rows.some((r) => r.id === cur) ? cur : firstOpen
  const row = rows.find((r) => r.id === id)

  useEffect(() => {
    if (view === 'books') field.current?.focus({ preventScroll: true })
  }, [id, view])

  const open = (next: string) => {
    if (row?.entered) setOrder((o) => [...o.filter((x) => x !== row.id), row.id])
    setCur(next)
    setView('books')
  }
  const next = () => {
    const at = rows.findIndex((r) => r.id === id)
    const after = [...rows.slice(at + 1), ...rows.slice(0, at)]
    const n = after.find((r) => !r.entered) ?? after[0]
    if (n) open(n.id)
  }
  const entered = rows.filter((r) => r.entered && r.id !== id)
  const recent = [...order.filter((x) => x !== id).map((x) => rows.find((r) => r.id === x)).filter((r): r is LedgerRow => !!r?.entered), ...entered]
    .filter((r, i, all) => all.findIndex((x) => x.id === r.id) === i)
    .slice(0, 3)

  return (
    <div className="flex flex-col">
      <SegmentedControl aria-label={w.t('show')} value={view} onChange={(v) => setView(v as 'books' | 'list')} tabs={[{ id: 'books', label: w.t('books') }, { id: 'list', label: w.t('list') }]} className="mb-3.5 self-start" />
      {view === 'list' ? (
        <div className="rounded-2xl bg-background-secondary px-4 py-1">
          {rows.map((r) => <MiniRow key={r.id} r={r} w={w} onOpen={() => open(r.id)} />)}
        </div>
      ) : row ? (
        <>
          <div data-clarity-mask="true" className="rounded-3xl bg-background-secondary p-4.5">
            <div className="flex items-center gap-3">
              <Avatar decorative name={row.name} src={personPicture('student', row.studentId)} size="xl" />
              <div className="min-w-0">
                <b className="block text-lg font-semibold leading-5.5 text-text-primary">{row.name}</b>
                {row.number && <span className="text-sm text-text-secondary">{row.number}</span>}
              </div>
            </div>
            {!row.exempt &&
              row.cells.map((c, j) =>
                canType ? (
                  <label key={c.code || 'all'} className="my-2.5 flex flex-col gap-1">
                    <span className="text-sm text-text-secondary">{w.t('outOf', { part: c.label, full: w.num(c.full) })}</span>
                    <input
                      ref={j === 0 ? field : undefined}
                      type="text"
                      inputMode="decimal"
                      enterKeyHint="next"
                      autoComplete="off"
                      value={c.text}
                      onChange={(e) => act.onType(row.id, c.code, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter') return
                        e.preventDefault()
                        const fields = Array.from(e.currentTarget.closest('[data-clarity-mask]')?.querySelectorAll('input') ?? [])
                        const after = fields[fields.indexOf(e.currentTarget) + 1]
                        if (after) after.focus()
                        else next()
                      }}
                      aria-label={w.t('cellAria', { part: c.label, name: row.name, full: w.num(c.full) })}
                      aria-invalid={c.bad ? true : undefined}
                      className={cn(
                        'h-16 w-full rounded-2xl border bg-background-primary text-center text-3xl font-semibold tabular-nums text-text-primary outline-none focus:border-tint focus:ring-3 focus:ring-tint-soft',
                        c.bad ? 'border-state-danger-fg' : 'border-border-primary',
                      )}
                    />
                  </label>
                ) : (
                  <div key={c.code || 'all'} className="flex justify-between px-0.5 py-2.5">
                    <span className="text-sm text-text-secondary">{w.t('outOf', { part: c.label, full: w.num(c.full) })}</span>
                    <b className="tabular-nums">{c.value === null ? '–' : w.num(c.value)}</b>
                  </div>
                ),
              )}
            <MarkSay row={row} w={w} canType={canType} onFix={act.onFix} onKeep={act.onKeep} onOther={act.onOther} />
            <div className="mt-3 flex items-center gap-2">
              <span className="text-sm">
                <MarkResult row={row} w={w} />
              </span>
              <span className="flex-1" />
              {canType && (
                <RowMenu row={row} w={w} onExempt={act.onExempt}>
                  {({ toggle, props }) => (
                    <button type="button" {...props} onClick={toggle} className="inline-flex h-11 items-center rounded-full px-3 text-base font-semibold text-tint-ink">
                      {row.exempt ? w.t('exempt') : w.t('exemptMenu')}
                    </button>
                  )}
                </RowMenu>
              )}
              <button type="button" onClick={next} className="inline-flex h-11 items-center gap-1 rounded-full bg-background-tertiary px-4 text-base font-semibold text-text-primary">
                {w.t('next')}
                <ChevronRight aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          </div>
          {recent.length > 0 && (
            <>
              <h2 className="m-0 mx-1 mb-1 mt-5 text-lg font-semibold text-text-primary">{w.t('recent')}</h2>
              <div className="rounded-2xl bg-background-secondary px-4 py-1">
                {recent.map((r) => <MiniRow key={r.id} r={r} w={w} onOpen={() => open(r.id)} />)}
              </div>
            </>
          )}
        </>
      ) : (
        <p className="text-sm text-text-secondary">{w.t('noStudents')}</p>
      )}
    </div>
  )
}
