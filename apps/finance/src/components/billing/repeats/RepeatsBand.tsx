/**
 * The Review repeats band: how many students carry a fee more than once, the
 * unpaid copies that can be cancelled, and the copies that stay and why.
 * The year sits in the head with Cancel all unpaid copies.
 */
import { useTranslation } from '@edforge/i18n'
import { Button, PulseBand, PulseSection, YearChip, type YearOption } from '@edforge/ui'
import type { RepeatsReview } from './repeats-view'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

export interface RepeatsBandProps {
  review: RepeatsReview
  years: readonly YearOption[]
  yearId: string
  yearName: string
  onYear: (yearId: string) => void
  money: (n: number) => string
  loading: boolean
  /** Absent when the person may not cancel invoices. */
  onCancelAll?: () => void
}

export function RepeatsBand({ review: r, years, yearId, yearName, onYear, money, loading, onCancelAll }: RepeatsBandProps) {
  const { t } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`repeatsPage.band.${key}`, vals(o))
  const cancellable = r.cancellable.length
  const held = r.held.paid + r.held.otherFees + r.held.approver
  const heldWhy = [
    r.held.paid > 0 ? k('held.paid', { count: r.held.paid }) : '',
    r.held.otherFees > 0 ? k('held.otherFees', { count: r.held.otherFees }) : '',
    r.held.approver > 0 ? k('held.approver', { count: r.held.approver }) : '',
  ].filter(Boolean)

  return (
    <PulseBand
      label={t('repeatsPage.title')}
      head={
        <>
          {years.length > 0 && (
            <YearChip
              years={years}
              value={yearId}
              onChange={onYear}
              hue="gold"
              labels={{ label: k('year.label'), current: k('year.current'), closed: k('year.closed'), change: (y, state) => k('year.change', { year: y, state }) }}
            />
          )}
          <span>
            <b className="font-semibold text-[rgb(var(--text-primary))]">{k('head', { year: yearName })}</b>
          </span>
          <span className="text-xs text-[rgb(var(--text-tertiary))]">{k('counted')}</span>
          <span className="flex-1" />
          {onCancelAll && !loading && cancellable > 0 && (
            <Button variant="outline" onClick={onCancelAll}>
              {k('cancelAll', { count: cancellable })}
            </Button>
          )}
        </>
      }
    >
      <PulseSection
        tone="gold"
        label={k('students.label')}
        value={loading ? '—' : num(r.students)}
        unit={k('students.unit', { count: r.students })}
        caption={loading || r.students === 0 ? undefined : [k('students.fees', { count: r.pairs.length }), k('students.copies', { count: r.extras })].join(' · ')}
      />
      <PulseSection
        tone="red"
        label={k('cancel.label')}
        value={loading ? '—' : num(cancellable)}
        unit={k('cancel.unit', { count: cancellable })}
        caption={loading ? undefined : cancellable > 0 ? k('cancel.caption', { amount: money(r.cancellable.reduce((n, i) => n + i.grandTotal, 0)) }) : k('cancel.none')}
      />
      <PulseSection
        tone="violet"
        label={k('held.label')}
        value={loading ? '—' : num(held)}
        unit={k('held.unit', { count: held })}
        caption={loading ? undefined : heldWhy.length > 0 ? heldWhy.join(' · ') : k('held.none')}
      />
    </PulseBand>
  )
}
