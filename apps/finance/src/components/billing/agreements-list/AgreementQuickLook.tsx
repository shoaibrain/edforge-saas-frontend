/**
 * The agreement beside the list: who pays for which children, what was
 * agreed, how each child's share is being paid, what needs doing, and the
 * way into the agreement, a payment or a bill.
 */
import { useTranslation } from '@edforge/i18n'
import { personPicture } from '@edforge/ui/avatar'
import { Avatar, Button, QuickLookPanel, cn } from '@edforge/ui'
import { sharesOf, dayLabel, type CalendarKind } from '../../../lib/finance'
import { feeTypeLabel } from '../../shared/fee-types'
import { usePayerReach } from '../../../hooks/usePayerReach'
import type { AgreementRow } from './agreement-view'
import { PILL, standingLabel } from './standing-label'

export interface AgreementQuickLookProps {
  schoolId: string
  row: AgreementRow
  calendar: CalendarKind
  lang: 'en' | 'ne'
  money: (n: number) => string
  approverName?: string
  onClose: () => void
  returnFocus?: () => void
  onOpen: () => void
  onPay?: () => void
  onBill?: () => void
}

export function AgreementQuickLook({ schoolId, row, calendar, lang, money, approverName, onClose, returnFocus, onOpen, onPay, onBill }: AgreementQuickLookProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`agreementsList.${key}`, o)
  const a = row.agreement
  const payerReach = usePayerReach(schoolId, a.studentIds, a.familyId)
  const st = standingLabel(row, k)
  const shares = sharesOf(a.terms)
  const s = row.standing
  const warn = s.standing === 'draft'
    ? [k('quick.draftTitle'), k('quick.draftText')]
    : s.behind && s.standing !== 'ended'
      ? [k('quick.behindTitle', { owed: money(row.outstanding) }), k('quick.behindText')]
      : s.notBilledYet
        ? [k('quick.notBilledTitle'), k('quick.notBilledText')]
        : null
  // Older agreements have no approval date; the day they became active is the same fact.
  const approvedOn = a.approvedAt ?? a.statusHistory?.find((h) => h.to === 'active')?.changedAt
  const live = s.standing === 'in_force' || s.standing === 'upcoming'
  return (
    <QuickLookPanel
      label={k('quick.label')}
      title={<span className="truncate font-semibold text-[rgb(var(--text-primary))]">{a.title}</span>}
      status={<span className={cn('inline-flex h-6 items-center rounded-full px-2.5 text-xs font-bold', PILL[st.tone])}>{st.text}</span>}
      onClose={onClose}
      closeLabel={k('quick.close')}
      returnFocus={returnFocus}
      top={
        <>
          <span className="flex items-center gap-3">
            <span className="flex -space-x-2">
              {row.kids.slice(0, 3).map((kid) => (
                <Avatar decorative key={kid.studentId} name={kid.name || '?'} size="md" src={personPicture('student', kid.studentId)} />
              ))}
            </span>
            <span className="min-w-0">
              <b className="block truncate text-[rgb(var(--text-primary))]">{a.payer?.name}</b>
              <span className="block truncate text-xs text-[rgb(var(--text-secondary))]">{[k('quick.payer', { count: row.kids.length }), a.payer && payerReach(a.payer) ? a.payer.phone : undefined].filter(Boolean).join(' · ')}</span>
            </span>
          </span>
          <span className="flex items-baseline gap-2">
            <b className="text-2xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{money(row.agreed)}</b>
            <span className="text-sm text-[rgb(var(--text-secondary))]">{k('quick.agreed')}</span>
          </span>
        </>
      }
      actions={
        <div className="flex flex-wrap gap-2">
          <Button onClick={onOpen} className="flex-1">{k('quick.open')}</Button>
          {onPay && live && row.outstanding > 0 && <Button variant="secondary" onClick={onPay}>{k('quick.pay')}</Button>}
          {onBill && s.notBilledYet && <Button variant="secondary" onClick={onBill}>{k('quick.bill')}</Button>}
        </div>
      }
    >
      {warn && (
        <div role="note" className="rounded-xl bg-[rgb(var(--state-warning-bg))] px-3 py-2.5 text-sm text-[rgb(var(--state-warning-fg))]">
          <b>{warn[0]}</b> {warn[1]}
        </div>
      )}
      <div>
        <p className="mb-1.5 text-xs font-semibold text-[rgb(var(--text-secondary))]">{k('quick.eachChild')}</p>
        <ul className="flex flex-col gap-1.5 text-sm">
          {row.kids.map((kid) => (
            <li key={kid.studentId} className="flex justify-between gap-3">
              <span className="truncate text-[rgb(var(--text-primary))]">{kid.name || k('table.unnamed')}</span>
              <span className="tabular-nums text-[rgb(var(--text-secondary))]">{money(shares.get(kid.studentId) ?? 0)}</span>
            </li>
          ))}
        </ul>
      </div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-[rgb(var(--text-secondary))]">{k('quick.term')}</dt>
        <dd className="text-right text-[rgb(var(--text-primary))]">{dayLabel(a.effectiveFrom, calendar, lang)} – {dayLabel(a.effectiveTo, calendar, lang)}</dd>
        <dt className="text-[rgb(var(--text-secondary))]">{k('quick.replaces')}</dt>
        <dd className="text-right text-[rgb(var(--text-primary))]">{a.coveredFeeTypes.map((f) => feeTypeLabel(t, f)).join(', ')}</dd>
        <dt className="text-[rgb(var(--text-secondary))]">{k('quick.approved')}</dt>
        <dd className="text-right text-[rgb(var(--text-primary))]">{s.standing === 'draft' ? k('quick.waiting') : [approverName, approvedOn ? dayLabel(approvedOn, calendar, lang) : ''].filter(Boolean).join(' · ') || '—'}</dd>
      </dl>
    </QuickLookPanel>
  )
}
