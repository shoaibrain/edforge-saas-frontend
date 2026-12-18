/**
 * Beside the ledger (AC-10): the lead part's marks so far, one dot per
 * student on 0 to full marks with the pass line and last term's middle mark,
 * and the marks worth a look before they go (above full marks, far under last
 * term, changed by someone else). Each name in the list goes to its row.
 */
import { Avatar, cn } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { SHAPE_BINS, middleMark, shapeBin } from '../../../lib/exams/mark-look'
import type { LedgerPart, LedgerRow } from './ledger-model'
import type { LedgerWords } from './MarkSay'

const CARD = 'rounded-2xl bg-background-secondary p-4'
const HEAD = 'm-0 mb-1 text-lg font-semibold leading-5.5 text-text-primary'

export function ShapeCard({ rows, part, lastMiddle, w, className }: { rows: readonly LedgerRow[]; part: LedgerPart; lastMiddle: number | null; w: LedgerWords; className?: string }) {
  const marks = rows.flatMap((r) => (!r.exempt && r.cells[0]?.value != null ? [{ id: r.id, name: r.name, v: r.cells[0].value }] : []))
  const bins = new Map<number, typeof marks>()
  for (const m of marks) {
    const b = shapeBin(m.v, part.full)
    bins.set(b, [...(bins.get(b) ?? []), m])
  }
  const mid = middleMark(marks.map((m) => m.v))
  const under = marks.filter((m) => m.v < part.pass).length
  const at = (v: number) => `${Math.min(100, (v / part.full) * 100)}%`
  return (
    <section className={cn(CARD, className)}>
      <h2 className={HEAD}>{w.t('shapeTitle', { part: part.label })}</h2>
      <div role="img" aria-label={w.t('shapeAria', { count: marks.length, part: part.label, mid: mid === null ? '–' : w.num(mid), under: w.num(under) })} className="relative mb-1 mt-7 h-30 border-b border-separator">
        {[...bins.entries()].map(([b, list]) => (
          <span key={b} className="absolute bottom-0 flex w-2.5 -translate-x-1/2 flex-col-reverse gap-0.5" style={{ left: `${((b + 0.5) / SHAPE_BINS) * 100}%` }}>
            {list.map((m) => (
              <i key={m.id} title={`${m.name} ${w.num(m.v)}`} className={cn('block h-2.5 w-2.5 rounded-full', m.v < part.pass ? 'bg-state-danger-mark' : 'bg-text-secondary')} />
            ))}
          </span>
        ))}
        <span className="absolute -top-1.5 bottom-0 border-l-2 border-dashed border-text-tertiary" style={{ left: at(part.pass) }}>
          <b className="absolute -top-4 left-1 whitespace-nowrap text-xs font-normal text-text-tertiary">{w.t('pass', { pass: w.num(part.pass) })}</b>
        </span>
        {lastMiddle !== null && <span title={w.t('lastMiddle')} className="absolute -bottom-1 h-2.5 w-0.5 bg-text-primary" style={{ left: at(lastMiddle) }} />}
      </div>
      <div className="flex justify-between text-xs tabular-nums text-text-tertiary">
        <span>{w.num(0)}</span>
        <span>{w.num(part.full)}</span>
      </div>
      <p className="m-0 mt-2.5 text-sm leading-4.5 text-text-secondary">
        {mid === null
          ? w.t('shapeEmpty')
          : `${lastMiddle !== null ? w.t('middleLast', { mid: w.num(mid), last: w.num(lastMiddle) }) : w.t('middle', { mid: w.num(mid) })} ${under ? w.t('under', { count: under, n: w.num(under) }) : w.t('nobodyUnder')}`}
      </p>
    </section>
  )
}

function lookOf(r: LedgerRow, w: LedgerWords): string | null {
  if (r.other) return w.t('lookOther')
  if (r.cells.some((c) => c.bad === 'over')) return w.t('lookOver')
  if (r.typo) return w.t('lookTypo', { value: w.num(r.typo.value), part: r.cells[0]?.label ?? '', last: w.num(r.typo.last) })
  return null
}

export function LooksCard({ rows, w, onGo, className }: { rows: readonly LedgerRow[]; w: LedgerWords; onGo: (id: string) => void; className?: string }) {
  const looks = rows.flatMap((r) => {
    const why = lookOf(r, w)
    return why ? [{ r, why }] : []
  })
  if (looks.length === 0) return null
  return (
    <section className={cn(CARD, className)}>
      <h2 className={HEAD}>{w.t('looks')}</h2>
      {looks.map(({ r, why }, i) => (
        <div key={r.id} className={cn('flex items-start gap-2.5 py-2.5 text-sm leading-5', i > 0 && 'border-t border-separator')}>
          <Avatar decorative name={r.name} src={personPicture('student', r.studentId)} size="sm" />
          <div className="min-w-0 flex-1">
            <button type="button" className="min-h-7 text-left text-sm font-semibold text-tint-ink" onClick={() => onGo(r.id)}>{r.name}</button>
            <div className="text-sm leading-4.5 text-text-secondary">{why}</div>
          </div>
        </div>
      ))}
    </section>
  )
}
