/**
 * What the agreement replaces, child by child and fee by fee: the standard
 * rate, how many times it would bill over the term, the standard for the
 * term, what was agreed instead and the difference.
 */
import { Fragment } from 'react'
import { useTranslation } from '@edforge/i18n'
import { cn } from '@edforge/ui'
import { feeTypeLabel } from '../../shared/fee-types'
import type { PageStandard } from './page-model'

export function AgreementReplaces({ standard, money, gradeLabel }: { standard: PageStandard; money: (n: number) => string; gradeLabel: (c: string | undefined) => string }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`agreementPage.${key}`, o)
  const offText = (off: number, percent: number | null) => (percent === null ? '—' : off >= 0 ? `−${money(off)} · ${percent}%` : `+${money(-off)}`)
  const TH = 'px-3 py-2 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
  const TD = 'px-3 py-2.5 align-middle border-t border-[rgb(var(--border-secondary))]'
  return (
    <section aria-labelledby="ag-rep" className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <div className="flex flex-wrap items-center gap-2 border-b border-[rgb(var(--border-secondary))] px-4 py-3">
        <h2 id="ag-rep" className="text-base font-bold text-[rgb(var(--text-primary))]">{k('replacesCard.title')}</h2>
        <span className="flex-1" />
        <span className="text-sm text-[rgb(var(--text-secondary))]">{k('replacesCard.sub')}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th scope="col" className={TH}>{k('replacesCard.child')}</th>
              <th scope="col" className={TH}>{k('replacesCard.fee')}</th>
              <th scope="col" className={cn(TH, 'text-right')}>{k('replacesCard.rate')}</th>
              <th scope="col" className={cn(TH, 'text-right')}>{k('replacesCard.term')}</th>
              <th scope="col" className={cn(TH, 'text-right')}>{k('replacesCard.agreed')}</th>
              <th scope="col" className={cn(TH, 'text-right')}>{k('replacesCard.off')}</th>
            </tr>
          </thead>
          <tbody>
            {standard.children.map((c) => {
              const lines = c.lines.length ? c.lines : null
              const span = lines ? lines.length : 1
              return (
                <Fragment key={c.studentId}>
                  {(lines ?? [null]).map((l, i) => (
                    <tr key={l?.feeStructureId ?? 'none'}>
                      {i === 0 && (
                        <td rowSpan={span} className={TD}>
                          <b className="text-[rgb(var(--text-primary))]">{c.name.split(' ')[0] || '—'}</b> <span className="text-[rgb(var(--text-secondary))]">· {gradeLabel(c.grade)}</span>
                        </td>
                      )}
                      <td className={TD}>{l ? `${feeTypeLabel(t, l.feeType)}${l.name && l.name !== feeTypeLabel(t, l.feeType) ? ` · ${l.name}` : ''}` : <span className="text-[rgb(var(--text-tertiary))]">{k('replacesCard.noFee')}</span>}</td>
                      <td className={cn(TD, 'text-right tabular-nums text-[rgb(var(--text-secondary))]')}>{l ? k('replacesCard.rateLine', { rate: money(l.rate), cycles: l.cycles }) : ''}</td>
                      <td className={cn(TD, 'text-right tabular-nums')}>{l ? money(l.amount) : ''}</td>
                      {i === 0 && (
                        <>
                          <td rowSpan={span} className={cn(TD, 'text-right font-bold tabular-nums text-[rgb(var(--text-primary))]')}>{money(c.share)}</td>
                          <td rowSpan={span} className={cn(TD, 'text-right font-bold tabular-nums text-[rgb(var(--area-academics-ink))]')}>{offText(c.off.off, c.off.percent)}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </Fragment>
              )
            })}
            <tr className="font-bold text-[rgb(var(--text-primary))]">
              <td className={TD} colSpan={3}>{k('replacesCard.whole')}</td>
              <td className={cn(TD, 'text-right tabular-nums text-[rgb(var(--text-tertiary))] line-through')}>{money(standard.standard)}</td>
              <td className={cn(TD, 'text-right tabular-nums')}>{money(standard.agreed)}</td>
              <td className={cn(TD, 'text-right tabular-nums text-[rgb(var(--area-academics-ink))]')}>{offText(standard.off.off, standard.off.percent)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="px-4 pb-3 pt-1 text-xs text-[rgb(var(--text-secondary))]">{k('replacesCard.estimate')}</p>
    </section>
  )
}
