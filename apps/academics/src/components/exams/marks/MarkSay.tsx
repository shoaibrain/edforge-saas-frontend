/**
 * The line under a student on the ledger (AC-10): a mark that cannot be (out
 * of the part's range, or not a whole or half mark), the "7 or 70?" catch
 * against last term with both answers as buttons, a save someone else made
 * while this one was typed, or what Exempt means.
 */
import { cn } from '@edforge/ui'
import type { LedgerRow } from './ledger-model'

export interface LedgerWords {
  t: (key: string, o?: Record<string, unknown>) => string
  num: (v: number) => string
  time: (iso: string) => string
}

export interface LedgerActions {
  onType: (id: string, code: string, text: string) => void
  onExempt: (id: string, on: boolean) => void
  onFix: (id: string, code: string, value: number) => void
  onKeep: (id: string) => void
  onOther: (id: string, keep: 'theirs' | 'mine') => void
}

const LINE = 'mt-1.5 flex flex-wrap items-center gap-2 text-sm leading-4.5'
const SMALL = 'inline-flex h-8 items-center rounded-full px-3 text-sm font-semibold'

function firstName(name: string): string {
  return name.split(' ')[0] ?? name
}

export function MarkSay({ row, w, canType, onFix, onKeep, onOther }: { row: LedgerRow; w: LedgerWords; canType: boolean } & Pick<LedgerActions, 'onFix' | 'onKeep' | 'onOther'>) {
  if (row.other) {
    const show = (e: typeof row.other.mine) => row.cells.map((c) => (c.code ? e.components?.[c.code] : e.text) || '–').join(' + ')
    const theirs = show(row.other.theirs)
    const mine = show(row.other.mine)
    return (
      <div role="status" className={cn(LINE, 'text-state-warning-fg')}>
        {w.t('other', { theirs, mine, time: row.other.at ? w.time(row.other.at) : '' })}
        <button type="button" className={cn(SMALL, 'bg-background-tertiary text-text-primary')} onClick={() => onOther(row.id, 'theirs')}>{w.t('keep', { value: theirs })}</button>
        <button type="button" className={cn(SMALL, 'text-tint-ink')} onClick={() => onOther(row.id, 'mine')}>{w.t('use', { value: mine })}</button>
      </div>
    )
  }
  if (row.exempt) return <div className={cn(LINE, 'text-text-secondary')}>{w.t('exemptSay')}</div>
  const bad = row.cells.filter((c) => c.bad)
  if (bad.length)
    return (
      <>
        {bad.map((c) => (
          <div key={c.code || 'all'} className={cn(LINE, 'text-state-danger-fg')}>
            {c.bad === 'over' ? w.t('over', { part: c.label, full: w.num(c.full) }) : w.t('half')}
          </div>
        ))}
      </>
    )
  if (row.typo) {
    const { value, last, tenfold } = row.typo
    const lead = row.cells[0]
    return (
      <div className={cn(LINE, 'text-state-warning-fg')}>
        {tenfold !== null
          ? w.t('typo', { name: firstName(row.name), last: w.num(last), value: w.num(value), tenfold: w.num(tenfold) })
          : w.t('typoAsk', { name: firstName(row.name), last: w.num(last), value: w.num(value) })}
        {canType && tenfold !== null && lead && (
          <button type="button" className={cn(SMALL, 'bg-background-tertiary text-text-primary')} onClick={() => onFix(row.id, lead.code, tenfold)}>{w.t('makeIt', { value: w.num(tenfold) })}</button>
        )}
        {canType && <button type="button" className={cn(SMALL, 'text-tint-ink')} onClick={() => onKeep(row.id)}>{w.t('isRight', { value: w.num(value) })}</button>}
      </div>
    )
  }
  return null
}
