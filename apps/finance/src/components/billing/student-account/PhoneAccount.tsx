/**
 * A student's account on a phone (#717 spec §5.2): the balance as one figure
 * with a plain status line under it, what is owed oldest first, the optional
 * fees, and "Take a payment" at the bottom. Two blocking reads: the account
 * by student and the student's invoices; the family and this year's statement
 * arrive under them. Statement PDF stays on the larger screens.
 */
import { carryName } from '@edforge/config/carried-name'
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { useCanMoney } from '../../../lib/money/useCanMoney'
import { GroupedList, ListRow, MobileCardList, MobileCardRow, MobilePageFrame, OfflineBanner, StickySaveBar } from '@edforge/ui'
import { useStudentAccounts, useStudentInvoiceHistory } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { calendarKind, dayLabel } from '../../../lib/finance'
import { useFinanceFlag } from '@edforge/abac'
import { FollowUpHistory } from '../follow-up/FollowUpHistory'
import { gradeLabelOf } from '../generate-invoice/labels'
import { lateText } from '../../shared/late-tone'
import { openInvoicesOf, owedItems, previousBalanceOf, type OwedItem } from './account-figures'
import { PhoneOptionalFees } from './PhoneOptionalFees'
import { PhoneStatement } from './PhoneStatement'

const FIRST = 5

export function PhoneAccount({ schoolId, studentId, studentName }: { schoolId: string; studentId: string; studentName?: string }) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`studentAccount.phone.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const followUpOn = useFinanceFlag('finS6Contracts')
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const calendar = calendarKind(settings.calendarSystem)
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const can = useCanMoney(schoolId)
  const accounts = useStudentAccounts(schoolId, { studentId })
  const history = useStudentInvoiceHistory(schoolId, studentId)
  const [showAll, setShowAll] = useState(false)

  const account = accounts.data?.find((a) => a.studentId === studentId) ?? null
  const name = account?.studentFullName || account?.studentName || studentName || t('studentAccount.page.unknownStudent')
  const back = { label: k('back'), onPress: () => void navigate({ to: '/accounts' }) }

  if (accounts.isLoading || accounts.error || !account) {
    return (
      <MobilePageFrame
        title={accounts.isLoading ? k('loading') : name}
        back={back}
        state={accounts.isLoading ? 'loading' : accounts.error ? 'error' : 'ready'}
        errorTitle={t('studentAccount.page.loadFailed')}
        onRetry={() => void accounts.refetch()}
      >
        <GroupedList footer={t('studentAccount.page.noAccountBody')}>
          <ListRow title={t('studentAccount.page.noAccount')} />
        </GroupedList>
      </MobilePageFrame>
    )
  }

  const items = history.isSuccess ? owedItems(openInvoicesOf(history.data ?? [], schoolId), previousBalanceOf(account)) : []
  const late = items.filter((i) => i.state === 'late')
  const lateAmount = late.reduce((n, i) => n + i.amountDue, 0)
  const lateDays = late.reduce((n, i) => Math.max(n, i.daysLate), 0)
  const shown = showAll ? items : items.slice(0, FIRST)

  const statusLine =
    account.balance > 0
      ? lateAmount > 0
        ? <span className={lateText(lateDays)}>{k('late', { amount: formatWhole(lateAmount), count: lateDays })}</span>
        : null
      : account.balance < 0
        ? <span className="text-[rgb(var(--state-success-fg))]">{k('inCredit', { amount: formatWhole(-account.balance) })}</span>
        : <span className="text-[rgb(var(--state-success-fg))]">{k('paidUp')}</span>

  const metaOf = (item: OwedItem) => {
    const due = item.dueDate ? k('due', { date: dayLabel(item.dueDate, calendar, lang) }) : ''
    const late = item.state === 'late'
    const text = late ? [due, k('daysLate', { count: item.daysLate })].filter(Boolean).join(' · ') : due
    // Wraps: a cut-off due date is worse than a second line.
    return text ? <span className={`whitespace-normal ${late ? lateText(item.daysLate) : ''}`}>{text}</span> : undefined
  }

  return (
    <>
      <OfflineBanner />
      <MobilePageFrame
        title={name}
        subtitle={account.gradeLevel ? gradeLabelOf(account.gradeLevel, t) : undefined}
        back={back}
        bottomBar={
          account.balance > 0 && can('take-payment-from-family-record') ? (
            <StickySaveBar
              primary={{
                label: k('takePayment'),
                onPress: () => void navigate({ to: '/payments/record', search: { studentId }, state: carryName(name) }),
              }}
            />
          ) : undefined
        }
      >
        <section aria-label={k('balance')} className="flex flex-col gap-0.5">
          <p className="m-0 text-3xl font-bold tabular-nums text-[rgb(var(--text-primary))]">
            {account.balance > 0 ? k('owed', { amount: formatWhole(account.balance) }) : formatWhole(Math.abs(account.balance))}
          </p>
          {statusLine && <p className="m-0 text-base">{statusLine}</p>}
        </section>

        {(history.isLoading || items.length > 0 || history.isError) && (
          <MobileCardList
            header={k('whatIsOwed')}
            items={shown}
            getKey={(i) => i.key}
            state={history.isLoading ? 'loading' : history.isError ? 'error' : 'ready'}
            errorTitle={k('owedFailed')}
            onRetry={() => void history.refetch()}
            empty={{ title: k('paidUp') }}
            hasMore={!showAll && items.length > FIRST}
            onLoadMore={() => setShowAll(true)}
            pageSize={items.length - FIRST}
            renderRow={(item) => (
              <MobileCardRow
                title={item.kind === 'previous' ? k('previousDues') : item.label || item.invoiceNumber}
                meta={metaOf(item)}
                trailing={formatWhole(item.amountDue)}
                href={item.invoiceId ? `/finance/invoices/${item.invoiceId}` : undefined}
                onPress={item.invoiceId ? () => void navigate({ to: '/invoices/$invoiceId', params: { invoiceId: item.invoiceId! } }) : undefined}
              />
            )}
          />
        )}

        <PhoneStatement schoolId={schoolId} studentId={studentId} accountId={account.id} settings={settings} money={formatWhole} />
        <PhoneOptionalFees schoolId={schoolId} studentId={studentId} money={formatWhole} />
        {followUpOn && (
          <div className="px-4 pb-4">
            <FollowUpHistory schoolId={schoolId} studentId={studentId} dayLabel={(iso) => dayLabel(iso, calendar, lang)} money={formatWhole} canEdit />
          </div>
        )}
      </MobilePageFrame>
    </>
  )
}
