/**
 * The panels under the Finance band (S10-02, P-3 board 2), in the band's
 * surface and head row (`OverviewPanel`):
 *
 * - Collected: what was paid on this year's bills (the owed model's
 *   collected, the band's figure), the payments that brought it and the
 *   split by method, as the year's summary gives them. The board's bars by
 *   month are left out: no summary counts a school month's collections;
 * - Today: today's payments summary (the same read Today makes), the split
 *   by method from `cashToday`, and today's latest payments, each opening
 *   its receipt.
 *
 * Then two quiet link rows: the pages that are links, not places
 * (Agreements, Credit notes, Fees billed twice), and Set up.
 */
import { useNavigate } from '@tanstack/react-router'
import { FileMinus, FileSignature, Files, Percent, Receipt, SlidersHorizontal } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, GroupedList, GroupedListSkeleton, IconChip, ListRow, OverviewLinks, OverviewPanel, RowInitials, encodeFilters, type OverviewLink } from '@edforge/ui'
import { useLocalNumbers } from '../../hooks/useLocalNumbers'
import { paymentMoment, type PaymentMethod } from '../../lib/finance'
import { phoneMethodLabel } from '../../lib/phone-list-filters'
import { timeOf } from '../billing/payments-month/payments-list-spec'
import { gradeLabelOf } from '../billing/generate-invoice/labels'
import { LATEST_PAYMENTS, type FinanceOverview } from './useFinanceOverview'
import { PHONE_SURFACE } from './overview-view'

const TODAY_FILTERS = encodeFilters({ day: ['today'] })

export function CollectedPanel({ data }: { data: FinanceOverview }) {
  const { t } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  const navigate = useNavigate()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.hero.${key}`, vals(o))
  const owed = data.owed?.ok ? data.owed : null
  if (!owed) return null
  const short = data.currency.formatShort
  return (
    <OverviewPanel
      className={PHONE_SURFACE}
      title={k('collectedPanel.title', { amount: short(owed.paidSoFar.collected) })}
      note={data.payments !== null ? k('collectedPanel.note', { count: data.payments }) : k('collectedPanel.noteYear')}
      more={{ label: k('collectedPanel.more'), href: '/finance/payments', onClick: () => void navigate({ to: '/payments' }) }}
    >
      {data.methods ? (
        <span className="flex flex-wrap gap-x-3.5 gap-y-1 text-phone-footnote text-[rgb(var(--text-secondary))]">
          {data.methods.map((m) => (
            <span key={m.method}>
              {t(`overviewPage.methods.${m.method}`)} <b className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{num(m.pct)}%</b>
            </span>
          ))}
        </span>
      ) : (
        <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">{k('collectedPanel.onBills')}</span>
      )}
    </OverviewPanel>
  )
}

export function TodayPanel({ data }: { data: FinanceOverview }) {
  const { t } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  const navigate = useNavigate()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.hero.${key}`, vals(o))
  const portrait = (key: string, o?: Record<string, unknown>) => t(`overviewPage.portrait.${key}`, vals(o))
  const { received, todaySummary } = data
  const money = data.currency.formatWhole
  const byMethod = data.todayMethods
  const methods = byMethod ? (Object.keys(byMethod) as PaymentMethod[]).filter((m) => byMethod[m] > 0) : []
  const note = received
    ? [k('todayPanel.count', { count: received.count }), ...methods.map((m) => `${t(`overviewPage.methods.${m}`).toLowerCase()} ${money(byMethod![m])}`)].join(' · ')
    : undefined
  const more = { label: k('todayPanel.more'), href: `/finance/payments?filters=${TODAY_FILTERS}`, onClick: () => void navigate({ to: '/payments', search: { filters: TODAY_FILTERS } as never }) }
  const title = received ? k('todayPanel.title', { amount: money(received.net) }) : k('todayPanel.label')
  return (
    <OverviewPanel className={PHONE_SURFACE} title={title} note={note} more={more}>
      {todaySummary.isError ? (
        <div role="alert" className="flex flex-col items-start gap-2 text-phone-subhead text-[rgb(var(--text-secondary))]">
          {t('overviewPage.phone.todayFailed')}
          <Button variant="secondary" onClick={() => void todaySummary.refetch()}>{t('overviewPage.retry')}</Button>
        </div>
      ) : !received ? (
        <GroupedListSkeleton label={k('todayPanel.label')} rows={LATEST_PAYMENTS} />
      ) : data.latest.length > 0 ? (
        <GroupedList aria-label={k('todayPanel.label')}>
          {data.latest.map((pay) => {
            const who = data.studentOf(pay)
            const title = who ?? (pay.receiptNumber ? t('overviewPage.portrait.receiptTitle', vals({ receipt: pay.receiptNumber })) : t('overviewPage.portrait.paymentTitle'))
            // The grade snapshotted on the payment (edforge#1612); older payments have none, so it is left out.
            const meta = [...(pay.gradeLevel ? [num(gradeLabelOf(pay.gradeLevel, t))] : []), phoneMethodLabel(t, pay.gateway), num(timeOf(paymentMoment({ paidAt: pay.paidAt ?? null, createdAt: pay.createdAt }), data.timeZone))]
            return (
              <ListRow
                key={pay.id}
                leading={who ? <RowInitials name={who} /> : <IconChip icon={Receipt} tone="teal" />}
                title={title}
                subtitle={meta.join(' · ')}
                value={<span className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{money(pay.amount)}</span>}
                href={`/finance/payments/${pay.id}/receipt`}
                onPress={() => void navigate({ to: '/payments/$paymentId/receipt', params: { paymentId: pay.id } })}
              />
            )
          })}
        </GroupedList>
      ) : (
        <GroupedList aria-label={k('todayPanel.label')}>
          <ListRow title={received.count > 0 ? portrait('paymentsToday', { count: received.count }) : t('overviewPage.phone.todayNone')} href={received.count > 0 ? more.href : undefined} onPress={received.count > 0 ? more.onClick : undefined} />
        </GroupedList>
      )}
    </OverviewPanel>
  )
}

export function FinanceLinks({ data, managesBilling }: { data: FinanceOverview; managesBilling: boolean }) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const navigate = useNavigate()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.hero.${key}`, vals(o))
  const link = (id: string, to: string, label: string, icon: OverviewLink['icon'], tone: OverviewLink['tone'], count?: number | null): OverviewLink => ({
    id,
    label,
    icon,
    tone,
    count,
    href: `/finance${to}`,
    onClick: () => void navigate({ to }),
  })
  const coverage = data.server?.agreementCoverage
  const also: OverviewLink[] = [
    ...(managesBilling ? [link('agreements', '/agreements', k('links.agreements'), FileSignature, 'teal', typeof coverage?.activeAgreements === 'number' ? coverage.activeAgreements : null)] : []),
    link('creditNotes', '/credit-notes', k('links.creditNotes'), FileMinus, 'orange'),
    link('repeats', '/invoices/repeats', k('links.repeats'), Files, 'violet'),
  ]
  const setUp: OverviewLink[] = [
    link('fees', '/configuration/fee-structures', k('links.fees'), SlidersHorizontal, 'gold'),
    link('discounts', '/configuration/discount-rules', k('links.discounts'), Percent, 'blue'),
  ]
  return (
    <div className="flex flex-col gap-3">
      <OverviewLinks label={k('links.also')} items={also} />
      <OverviewLinks label={k('links.setUp')} items={setUp} />
    </div>
  )
}
