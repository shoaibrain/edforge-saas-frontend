/**
 * Student Account page
 *
 * Route: /finance/accounts/:studentId (router-local `/accounts/$studentId`).
 *
 * Keyed by the student, not the account id: every page that links here
 * (invoice, receipt, Record Payment, the accounts list) knows the student,
 * and `GET student-accounts?studentId=` resolves this school's account with
 * one key lookup and returns the academics name and grade with it.
 *
 * Search params: `tab` (`ledger` | `invoices`) and `studentName`, which links
 * pass so the page can name a student who has no account here yet. With no
 * account, the student is looked up: an id that is no student of this school
 * (404, and no invoices) reads as not found, not as a student without one.
 *
 * The page is design 2.0's family record (finance-accounts-statement): the
 * balance, what of it is late, the jobs under it and the statement; beside
 * them the open bills, the family and this year's totals. Fees billed twice
 * are said before anyone takes money.
 * Phones get PhoneAccount: the balance, what is owed, optional fees and
 * Take a payment (#717 spec §5.2).
 */

import { useEffect, useRef, useState } from 'react'
import { useFinanceFlag, useIsConcessionApprover } from '@edforge/abac'
import { Link, useParams, useSearch } from '@tanstack/react-router'
import { AlertTriangle, ArrowLeft, UserX } from 'lucide-react'
import { Avatar, Button, EmptyState, Skeleton, buttonVariants, useIsPhone } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { readApiError } from '@edforge/api-client/errors'
import { useTranslation } from '@edforge/i18n'
import { appLinkClick } from '@edforge/config/school-context-channel'
import {
  useAccountStatement,
  useCurrentAcademicYear,
  useFamilySummary,
  useFeeStructures,
  useStudent,
  useStudentAccounts,
  useStudentFamily,
  useStudentInvoiceHistory,
} from '@edforge/finance-services'
import { formatCurrency } from '@aibrains/shared-types/utils/currency'
import { hasFraction, normalizeCurrencyLocale, useCurrency } from '@edforge/types/use-currency'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import {
  AccountAside,
  AccountFamily,
  AccountHeader,
  AccountInvoices,
  AccountLedger,
  AccountOwedCard,
  StatementDownload,
  openInvoicesOf,
  owedItems,
  previousBalanceOf,
  statementPeriods,
  type PeriodKey,
} from '../../../components/billing/student-account'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { calendarKind, dayLabel } from '../../../lib/finance'
import { FollowUpHistory } from '../../../components/billing/follow-up/FollowUpHistory'
import { collapseFees } from '../../../components/billing/generate-invoice/catalog'
import { useCanMoney } from '../../../lib/money/useCanMoney'
import { carryName, useCarriedName } from '@edforge/config/carried-name'
import { AccountRepeats } from '../../../components/billing/student-account/AccountRepeats'
import { PreviousDuesDialog } from '../../../components/billing/student-account/PreviousDuesDialog'
import { accountFigures } from '../../../components/billing/student-account/account-model'
import { PhoneAccount } from '../../../components/billing/student-account/PhoneAccount'
import { ReadFailed } from '../../../components/shared/ReadFailed'

type AccountTab = 'ledger' | 'invoices'

function BackLink() {
  const { t } = useTranslation('payments')
  return (
    <Link
      to="/accounts"
      className="hidden items-center gap-1.5 text-sm text-[rgb(var(--text-secondary))] transition-colors hover:text-[rgb(var(--text-primary))] phone:inline-flex print:hidden"
    >
      <ArrowLeft className="h-4 w-4" />
      {t('studentAccount.page.back')}
    </Link>
  )
}

function PageSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-4 p-6" aria-busy="true">
      <Skeleton className="h-4 w-32" />
      <div className="flex items-center gap-4">
        <Skeleton className="h-12 w-12 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-6 w-64" />
          <Skeleton className="h-3 w-48" />
        </div>
      </div>
      <Skeleton className="h-24 w-full rounded-xl" />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-72 w-full rounded-xl" />
        <Skeleton className="h-56 w-full rounded-xl" />
      </div>
    </div>
  )
}

export default function StudentAccountPage() {
  const isPhone = useIsPhone()
  const { studentId } = useParams({ strict: false }) as { studentId: string }
  const carried = useCarriedName()
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  if (isPhone && schoolId) return <PhoneAccount key={`${schoolId}:${studentId}`} schoolId={schoolId} studentId={studentId} studentName={carried} />
  return <DesktopStudentAccount />
}

function DesktopStudentAccount() {
  const { t, i18n } = useTranslation('payments')
  const { studentId } = useParams({ strict: false }) as { studentId: string }
  const search = useSearch({ strict: false }) as { tab?: AccountTab }
  const carried = useCarriedName()
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const followUpOn = useFinanceFlag('finS6Contracts')
  const { format } = useCurrency(settings, { platformLanguage: i18n.language })
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  // Paisa only where there are any.
  const money = (n: number) => format(n, { decimals: Math.round(n * 100) % 100 === 0 ? 0 : 2 })
  // A column of money reads without the currency beside every figure.
  const figure = (n: number) => formatCurrency(n, settings.currency, { showSymbol: false, decimals: hasFraction(n) ? 2 : 0, locale: normalizeCurrencyLocale(i18n.language) })
  const structuresRead = useFeeStructures(schoolId)
  const structures = structuresRead.data
  const studentFamilyRead = useStudentFamily(schoolId, studentId)
  const familyRead = useFamilySummary(schoolId, studentFamilyRead.data?.family?.id)
  const family = familyRead.data ?? null
  const [settingDues, setSettingDues] = useState(false)
  const can = useCanMoney(schoolId)
  const approver = useIsConcessionApprover(schoolId)

  const accounts = useStudentAccounts(schoolId, { studentId })
  const studentAccount = accounts.data?.find((a) => a.studentId === studentId) ?? null
  const history = useStudentInvoiceHistory(schoolId, studentId)
  const hasAccount = !!accounts.data?.some((a) => a.studentId === studentId)
  const student = useStudent(schoolId, studentId, { enabled: !accounts.isLoading && !accounts.error && !hasAccount })
  const yearRead = useCurrentAcademicYear(schoolId)
  const academicYear = yearRead.data

  const today = useSchoolToday()
  const periods = statementPeriods({ today, calendarSystem: settings.calendarSystem, academicYear })
  // The ledger opens on the last three months, as drawn.
  const [picked, setPeriodKey] = useState<PeriodKey | null>(null)
  const periodKey: PeriodKey = picked ?? 'last3Months'
  // Set from the shown period when the cashier switches to a custom one.
  const [custom, setCustom] = useState({ from: '', to: '' })
  const preset = periods.find((p) => p.key === periodKey) ?? periods[0]
  const activeKey: PeriodKey = periodKey === 'custom' ? 'custom' : preset.key
  const period = periodKey === 'custom' ? custom : { from: preset.from, to: preset.to }

  const validPeriod = !!period.from && !!period.to && period.from <= period.to
  // The same read the ledger shows: the totals beside it are its totals.
  const statementRead = useAccountStatement(schoolId, studentAccount?.id ?? '', period, { enabled: !!studentAccount && validPeriod })
  // A failed read is said by the statement itself; the totals beside it stay away.
  const statement = statementRead.error ? undefined : statementRead.data
  const invoicesRef = useRef<HTMLElement>(null)
  // A link to a student's bills (?tab=invoices) lands on them.
  const toInvoices = search.tab === 'invoices' && !!studentAccount && history.isSuccess
  useEffect(() => {
    if (toInvoices) invoicesRef.current?.scrollIntoView?.({ block: 'start' })
  }, [toInvoices])

  if (!schoolId) {
    return (
      <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('studentAccount.selectSchool')}</div>
    )
  }

  if (accounts.isLoading) return <PageSkeleton />

  if (accounts.error) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 p-6">
        <BackLink />
        <div role="alert" className="py-16 text-center">
          <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-[rgb(var(--state-danger-fg))]" />
          <p className="text-sm font-medium text-[rgb(var(--text-primary))]">{t('studentAccount.page.loadFailed')}</p>
          <Button type="button" className="mt-4" onClick={() => void accounts.refetch()}>
            {t('actions.retry')}
          </Button>
        </div>
      </div>
    )
  }

  const account = studentAccount
  const invoices = history.data ?? []
  const invoicesTab = (
    <AccountInvoices
      invoices={invoices}
      loading={history.isLoading}
      failed={history.isError}
      onRetry={() => void history.refetch()}
      settings={settings}
      format={format}
    />
  )

  if (!account) {
    if (student.isLoading || (student.isError && history.isLoading)) return <PageSkeleton />
    if (readApiError(student.error).status === 404 && invoices.length === 0) {
      return (
        <div className="mx-auto max-w-7xl p-6">
          <EmptyState
            size="page"
            icon={<UserX className="h-6 w-6" aria-hidden="true" />}
            title={t('studentAccount.page.notFound')}
            description={t('studentAccount.page.notFoundBody')}
            action={
              <Link to="/accounts" className={buttonVariants({ variant: 'outline' })}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {t('studentAccount.page.back')}
              </Link>
            }
          />
        </div>
      )
    }
    const found = student.data
    const foundName = found?.fullName || [found?.firstName, found?.lastName].filter(Boolean).join(' ')
    const name = carried ?? (foundName || invoices[0]?.studentName) ?? t('studentAccount.page.unknownStudent')
    return (
      <div className="mx-auto max-w-7xl space-y-4 p-6">
        <BackLink />
        <div className="flex flex-wrap items-center gap-4">
          <Avatar decorative name={name} src={personPicture('student', studentId)} size="lg" />
          <h1 className="text-2xl font-semibold tracking-tight text-[rgb(var(--text-primary))]">{name}</h1>
        </div>
        <section className="rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] p-6">
          <p className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('studentAccount.page.noAccount')}</p>
          <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">{t('studentAccount.page.noAccountBody')}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <a
              href={`/academics/students/${studentId}`}
              onClick={appLinkClick(`/academics/students/${studentId}`)}
              className="inline-flex h-9 items-center rounded-lg border border-[rgb(var(--border-primary))] px-3 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]"
            >
              {t('studentAccount.page.studentProfile')}
            </a>
          </div>
        </section>
        {(invoices.length > 0 || history.isError) && (
          <section className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
            <h2 className="border-b border-[rgb(var(--border-primary))] px-4 py-3 text-sm font-semibold text-[rgb(var(--text-primary))]">
              {t('studentAccount.ledger.invoicesTab')}
            </h2>
            {invoicesTab}
          </section>
        )}
      </div>
    )
  }

  const takesHere = can('take-payment-from-family-record')
  const name = account.studentFullName ?? account.studentName
  const previous = previousBalanceOf(account)
  const open = openInvoicesOf(invoices, schoolId)
  const items = history.isSuccess ? owedItems(open, previous) : []
  const onceFees = new Set(collapseFees((Array.isArray(structures) ? structures : []).filter((f) => f.isActive !== false), today).filter((r) => r.fee.frequency === 'one_time' || r.fee.frequency === 'annual').flatMap((r) => r.copyIds))
  const figures = history.isSuccess
    ? accountFigures({ invoices, previousDues: previous?.remaining ?? 0, lastPaymentDate: account.lastPaymentDate, balance: account.balance, yearName: academicYear?.name, onceFees, today })
    : null
  const repeatIds = new Set(figures?.repeats.invoiceIds ?? [])

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-6">
      <BackLink />

      <AccountHeader
        studentId={studentId}
        name={name}
        gradeLevel={account.gradeLevel}
        openedAt={account.createdAt}
        canCollect={account.balance > 0 && takesHere}
        amount={money(Math.max(0, account.balance))}
        payInMenu={account.balance > 0 && !takesHere && can('take-payment')}
        settings={settings}
        onSetDues={() => setSettingDues(true)}
        canBill={can('bill-students')}
      />

      {figures && <AccountRepeats repeats={figures.repeats} studentId={studentId} name={name} money={money} />}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          <section aria-label={t('accountPage.hero.label')} className="space-y-1">
            <p className="text-sm text-[rgb(var(--text-secondary))]">{account.balance < 0 ? t('accountPage.band.credit') : t('accountPage.band.owed')}</p>
            <p data-clarity-mask="true" className="text-4xl font-bold tabular-nums tracking-tight text-[rgb(var(--text-primary))]">{money(Math.abs(account.balance))}</p>
            {figures && account.balance > 0 && (
              <p className={figures.age.oldestDaysLate > 0 ? 'text-sm font-semibold text-[rgb(var(--state-danger-fg))]' : 'text-sm text-[rgb(var(--text-secondary))]'}>
                {figures.age.oldestDaysLate > 0 ? t('accountPage.band.late', { count: figures.age.oldestDaysLate, amount: money(figures.age.late) }) : t('accountPage.band.noneLate')}
              </p>
            )}
            <div className="flex flex-wrap gap-2 pt-2 print:hidden">
              {approver && (
                <Link to="/credit-notes/new" search={{ studentId }} state={carryName(name)} className={buttonVariants({ variant: 'secondary', size: 'md' })}>
                  {t('accountPage.creditNote')}
                </Link>
              )}
              <StatementDownload schoolId={schoolId} accountId={account.id} studentName={name} initial={{ key: activeKey, from: period.from, to: period.to }} />
            </div>
          </section>

          <AccountLedger
            schoolId={schoolId}
            accountId={account.id}
            studentName={name}
            periods={periods}
            periodKey={activeKey}
            period={period}
            onPeriodKeyChange={(key) => {
              if (key === 'custom' && periodKey !== 'custom') setCustom({ from: period.from, to: period.to })
              setPeriodKey(key)
            }}
            onCustomChange={setCustom}
            today={today}
            settings={settings}
            format={figure}
              titles={new Map(invoices.map((i) => [i.id, i.lineItems?.[0]?.description ?? i.billingPeriod]))}
          />
          {followUpOn && (
            <FollowUpHistory schoolId={schoolId} studentId={studentId} dayLabel={(iso) => dayLabel(iso, calendarKind(settings.calendarSystem), lang)} money={money} canEdit />
          )}
          <section ref={invoicesRef} aria-labelledby="account-bills" className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
            <h2 id="account-bills" className="border-b border-[rgb(var(--border-primary))] px-4 py-3 text-sm font-semibold text-[rgb(var(--text-primary))]">
              {t('studentAccount.ledger.invoicesTab')}
            </h2>
            {invoicesTab}
          </section>
          <AccountAside schoolId={schoolId} account={account} previous={previous} name={name} settings={settings} format={money} />
        </div>

        <div className="min-w-0 space-y-4">
          <ReadFailed reads={[structuresRead]} title={t('loadFailed.repeats')} />
          <AccountOwedCard
            items={items}
            balance={account.balance}
            loading={history.isLoading}
            failed={history.isError}
            onRetry={() => void history.refetch()}
            note={previous?.note}
            settings={settings}
            format={money}
            repeatIds={repeatIds}
          />
          {family && <AccountFamily summary={family} studentId={account.studentId} money={money} />}
          <ReadFailed reads={[studentFamilyRead, familyRead]} title={t('loadFailed.family')} />
          <ReadFailed reads={[yearRead]} title={t('loadFailed.year')} />
          {statement && (
            <section aria-labelledby="account-since" className="space-y-2">
              <h2 id="account-since" className="text-sm font-semibold text-[rgb(var(--text-primary))]">
                {periodKey === 'all' ? t('studentAccount.ledger.periods.allSub') : t('accountPage.band.since', { date: dayLabel(period.from, calendarKind(settings.calendarSystem), lang) })}
              </h2>
              <dl className="grid grid-cols-3 gap-2 rounded-xl bg-[rgb(var(--background-primary))] px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">
                {([['billed', statement.periodCharges], ['paid', statement.periodPayments], ['owes', statement.closingBalance]] as const).map(([key, value]) => (
                  <div key={key}>
                    <dt>{t(`accountPage.totals.${key}`)}</dt>
                    <dd data-clarity-mask="true" className="text-base font-semibold tabular-nums text-[rgb(var(--text-primary))]">{money(value)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>
      </div>

      {settingDues && (
        <PreviousDuesDialog account={account} schoolId={schoolId} today={today} calendarSystem={settings.calendarSystem} money={money} onClose={() => setSettingDues(false)} />
      )}
    </div>
  )
}
