/**
 * The owed model in words (S3-08, L-1): "Owed NPR 2.00 crore · 23% paid",
 * then late by age, then previous dues apart. Every phone surface that
 * says owed reads it from `owedSummary`, so the figures agree.
 */
import { useTranslation } from '@edforge/i18n'
import { Figure } from '@edforge/ui'
import type { OwedFigures } from '@edforge/finance-services'
import { useLocalNumbers } from '../../hooks/useLocalNumbers'

export function OwedLines({ owed, short, className = '' }: { owed: OwedFigures; short: (n: number) => string; className?: string }) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.owedModel.${key}`, vals(o))
  const rate = owed.paidSoFar.rate
  const prev = owed.previousDues
  return (
    <div className={`flex flex-col gap-1 text-sm text-[rgb(var(--text-secondary))] ${className}`}>
      <p className="m-0">
        <b className="font-semibold text-[rgb(var(--text-primary))]"><Figure name="owed" value={owed.owed}>{k('owed', { amount: short(owed.owed) })}</Figure></b>
        {rate !== null && <> · <Figure name="paidSoFar" value={Math.round(rate)}>{k('paid', { pct: Math.round(rate) })}</Figure></>}
      </p>
      {owed.late.amount > 0 && (
        <p className="m-0">
          {k('lateAges', { d1: short(owed.lateAges['1-30'].amount), d31: short(owed.lateAges['31-60'].amount), d60: short(owed.lateAges['60+'].amount) })}
        </p>
      )}
      {prev && (
        <p className="m-0">
          {prev.accounts === undefined ? k('previousAmount', { amount: short(prev.amount) }) : k('previous', { amount: short(prev.amount), count: prev.accounts })}
        </p>
      )}
    </div>
  )
}
