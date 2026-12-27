/**
 * The panels under the Finance band (S10-02, P-3 board 2), in the band's
 * surface and head row (`OverviewPanel`):
 *
 * - Today: today's payments summary (the same read Today makes), the split
 *   by method from `cashToday`, and today's latest payments, each opening
 *   its receipt.
 *
 * Then two quiet link rows: the money lists (Student accounts, Invoices,
 * Payments), which not every role's sidebar carries, with the pages that are
 * links, not places (Agreements, Credit notes, Fees billed twice), and Set up.
 */
import { useNavigate } from '@tanstack/react-router'
import { CreditCard, FileMinus, FileSignature, Files, Percent, Receipt, SlidersHorizontal, UsersRound, Wallet } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, Figure, GroupedList, GroupedListSkeleton, IconChip, ListRow, OverviewLinks, OverviewPanel, RowInitials, type OverviewLink } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useLocalNumbers } from '../../hooks/useLocalNumbers'
import { paymentMoment, type PaymentMethod } from '../../lib/finance'
import { phoneMethodLabel } from '../../lib/phone-list-filters'
import { gradeLabelOf } from '../billing/generate-invoice/labels'
import { LATEST_PAYMENTS, type FinanceOverview } from './useFinanceOverview'
import { PHONE_SURFACE } from './overview-view'

function timeOf(iso: string, timeZone: string | undefined): string {
  const at = new Date(iso)
  if (!iso || Number.isNaN(at.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone }).format(at)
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
  const more = { label: k('todayPanel.more'), href: '/finance/payments?show=today', onClick: () => void navigate({ to: '/payments', search: { show: 'today' } }) }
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
                leading={who ? <RowInitials name={who} src={personPicture('student', pay.targets?.length === 1 ? pay.targets[0]?.studentId : undefined)} /> : <IconChip icon={Receipt} tone="teal" />}
                title={title}
                subtitle={meta.filter(Boolean).join(' · ')}
                value={<span className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{money(pay.amount)}</span>}
                href={`/finance/payments/${pay.id}/receipt`}
                onPress={() => void navigate({ to: '/payments/$paymentId/receipt', params: { paymentId: pay.id } })}
              />
            )
          })}
        </GroupedList>
      ) : (
        <GroupedList aria-label={k('todayPanel.label')}>
          <ListRow title={received.count > 0 ? <Figure name="paymentsToday" value={received.count}>{portrait('paymentsToday', { count: received.count })}</Figure> : t('overviewPage.phone.todayNone')} href={received.count > 0 ? more.href : undefined} onPress={received.count > 0 ? more.onClick : undefined} />
        </GroupedList>
      )}
    </OverviewPanel>
  )
}

export function FinanceLinks({ data }: { data: FinanceOverview }) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const navigate = useNavigate()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.hero.${key}`, vals(o))
  const link = (id: string, to: string, label: string, icon: OverviewLink['icon'], tone: OverviewLink['tone'], count?: number | null, search?: Record<string, string>): OverviewLink => ({
    id,
    label,
    icon,
    tone,
    count,
    href: `/finance${to}${search ? `?${new URLSearchParams(search)}` : ''}`,
    onClick: () => void navigate({ to, search: search as never }),
  })
  const coverage = data.server?.agreementCoverage
  const also: OverviewLink[] = [
    link('accounts', '/accounts', k('links.accounts'), UsersRound, 'blue'),
    link('invoices', '/accounts', k('links.invoices'), CreditCard, 'violet', undefined, { view: 'bills' }),
    link('payments', '/payments', k('links.payments'), Wallet, 'teal'),
    link('agreements', '/agreements', k('links.agreements'), FileSignature, 'teal', typeof coverage?.activeAgreements === 'number' ? coverage.activeAgreements : null),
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
