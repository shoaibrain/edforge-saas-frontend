/**
 * The expanded row on Student Accounts: what is overdue, the next three
 * things to collect (in the order Record Payment fills them), and the
 * actions — Record payment, Statement, Open account.
 *
 * Bounded by design: it never lists more than three items however long the
 * account's history grows. The account page holds the rest.
 *
 * The Balance column already shows `account.balance`, so the panel leads with
 * what is overdue instead of repeating it.
 */

import { Link } from '@tanstack/react-router'
import { ArrowRight, Wallet } from 'lucide-react'
import { Button, Skeleton, buttonVariants, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useStudentPayables } from '@edforge/finance-services'
import type { StudentAccount } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { formatDate } from '../../../utils/format-date'
import { openInvoicesOf, owedBreakdown, owedItems, previousBalanceOf } from './account-figures'
import { OwedBar } from './OwedBar'
import { OwedItemLine } from './OwedItemLine'
import { StatementDownload } from './StatementDownload'

const NEXT_COUNT = 3

export function AccountOwedPanel({ account, schoolId }: { account: StudentAccount; schoolId: string }) {
  const { t } = useTranslation('payments')
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings)
  const payables = useStudentPayables(schoolId, account.studentId)
  const name = account.studentFullName ?? account.studentName

  const previous = previousBalanceOf(account)
  const open = payables.data ? openInvoicesOf(payables.data.openInvoices, schoolId) : []
  const previousForPayables = payables.data
    ? previous && { ...previous, remaining: payables.data.previousBalanceRemaining }
    : null
  const items = owedItems(open, previousForPayables)
  const breakdown = owedBreakdown(open, previousForPayables)
  const inCredit = account.balance < 0
  const nothingOwed = payables.isSuccess && items.length === 0
  // Nothing open explains a balance due: say so rather than "nothing".
  const unexplained = nothingOwed && account.balance > 0.01
  const nextDue = items.find((i) => i.kind === 'invoice' && i.state !== 'late' && i.dueDate)

  const lead = (() => {
    if (inCredit) {
      return (
        <>
          <p className="text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
            {t('studentAccount.row.inCredit')}
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-[rgb(var(--state-success-fg))]">
            {format(-account.balance)}
          </p>
          <p className="mt-0.5 text-xs text-[rgb(var(--text-tertiary))]">{t('studentAccount.row.inCreditSub')}</p>
        </>
      )
    }
    if (payables.isError || unexplained) {
      return (
        <>
          <p className="text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
            {t('studentAccount.row.balance')}
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-[rgb(var(--text-primary))]">
            {format(account.balance)}
          </p>
        </>
      )
    }
    if (nothingOwed) {
      return (
        <>
          <p className="text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
            {t('studentAccount.row.owedNow')}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-[rgb(var(--state-success-fg))]">
            {t('studentAccount.row.nothing')}
          </p>
        </>
      )
    }
    return (
      <>
        <p className="text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
          {t('studentAccount.row.overdue')}
        </p>
        {payables.isLoading ? (
          <>
            <Skeleton className="mt-2 h-6 w-36" />
            <Skeleton className="mt-3 h-2 w-full rounded-full" />
            <Skeleton className="mt-3 h-3 w-3/4" />
          </>
        ) : (
          <>
            <p
              className={cn(
                'mt-1.5 text-2xl font-bold tabular-nums',
                breakdown.overdue > 0 ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-primary))]',
              )}
            >
              {breakdown.overdue > 0 ? format(breakdown.overdue) : t('studentAccount.row.nothing')}
            </p>
            <p className="mt-0.5 text-xs text-[rgb(var(--text-tertiary))]">
              {breakdown.overdue > 0
                ? t('studentAccount.row.lateSub', { count: breakdown.overdueCount, days: breakdown.oldestDaysLate })
                : nextDue?.dueDate
                  ? t('studentAccount.row.nextDue', { date: formatDate(nextDue.dueDate, settings) })
                  : null}
            </p>
            <OwedBar breakdown={breakdown} format={format} className="mt-3" />
          </>
        )}
      </>
    )
  })()

  const middle = (() => {
    if (payables.isLoading) {
      return (
        <div className="flex flex-col gap-3.5 px-2.5 py-2" aria-hidden="true">
          <Skeleton className="h-2.5 w-1/3" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-5/6" />
        </div>
      )
    }
    if (payables.isError) {
      return (
        <div role="alert" className="flex flex-wrap items-center gap-2.5 px-2.5 py-2 text-sm text-[rgb(var(--state-danger-fg))]">
          <span className="flex-1">{t('studentAccount.row.loadFailed')}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void payables.refetch()}>
            {t('studentAccount.row.tryAgain')}
          </Button>
        </div>
      )
    }
    if (inCredit || nothingOwed) {
      return (
        <p className="px-2.5 py-2 text-sm text-[rgb(var(--text-secondary))]">
          {inCredit
            ? t('studentAccount.row.inCreditBody')
            : unexplained
              ? t('studentAccount.owed.unexplained', { balance: format(account.balance) })
              : t('studentAccount.row.nothingOwed')}
        </p>
      )
    }
    const more = items.length - NEXT_COUNT
    return (
      <>
        <p className="px-2.5 pb-1 pt-1.5 text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
          {t('studentAccount.row.nextToCollect')}
        </p>
        <ul>
          {items.slice(0, NEXT_COUNT).map((item) => (
            <li key={item.key} className="rounded-lg px-2.5 py-1.5 hover:bg-[rgb(var(--background-secondary))]">
              <OwedItemLine item={item} format={format} settings={settings} note={previous?.note} />
            </li>
          ))}
        </ul>
        {more > 0 && (
          <Link
            to="/accounts/$studentId"
            params={{ studentId: account.studentId }}
            search={{ studentName: name }}
            className="mx-2.5 mt-1 inline-block text-sm font-semibold text-[rgb(var(--state-success-fg))] hover:underline"
          >
            {t('studentAccount.row.more', { count: more })}
          </Link>
        )}
      </>
    )
  })()

  const canCollect = !inCredit && !nothingOwed

  return (
    <div className="px-4 pb-4">
      <div className="flex flex-wrap overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
        <div className="min-w-0 flex-[1_1_16rem] border-[rgb(var(--border-primary))] px-4.5 py-4 sm:border-r">
          {lead}
        </div>
        <div className="min-w-0 flex-[2_1_24rem] border-[rgb(var(--border-primary))] p-2.5 sm:border-r">
          {middle}
        </div>
        <div className="flex flex-[0_1_14rem] flex-col gap-2 px-4.5 py-4">
          {canCollect && (
            <Link
              to="/payments/record"
              search={{ studentId: account.studentId, studentName: name }}
              className={cn(buttonVariants({ size: 'sm' }), 'w-full')}
            >
              <Wallet className="h-4 w-4" aria-hidden="true" />
              {t('studentAccount.row.recordPayment')}
            </Link>
          )}
          <StatementDownload
            schoolId={schoolId}
            accountId={account.id}
            studentName={name}
            size="sm"
            short
          />
          <Link
            to="/accounts/$studentId"
            params={{ studentId: account.studentId }}
            search={{ studentName: name }}
            className="inline-flex h-8 items-center justify-center gap-1 text-sm font-semibold text-[rgb(var(--state-success-fg))] hover:underline"
          >
            {t('studentAccount.row.openAccount')}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  )
}
