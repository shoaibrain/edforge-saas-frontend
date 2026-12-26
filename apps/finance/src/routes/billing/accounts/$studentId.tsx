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

import { useState } from 'react'
import { useFinanceFlag, useIsConcessionApprover } from '@edforge/abac'
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { AlertTriangle, ArrowLeft, Receipt, UserX } from 'lucide-react'
import { Avatar, Button, EmptyState, Skeleton, Tabs, buttonVariants, useIsPhone } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { readApiError } from '@edforge/api-client/errors'
import { useTranslation } from '@edforge/i18n'
import { appLinkClick } from '@edforge/config/school-context-channel'
import {
  useCurrentAcademicYear,
  useFamilySummary,
  useFeeStructures,
  useStudent,
  useStudentAccounts,
  useStudentFamily,
  useStudentInvoiceHistory,
} from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import {
  AccountAside,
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
import { useYearLabel } from '../../../hooks/useYearLabel'
import { calendarKind, dayLabel } from '../../../lib/finance'
import { FollowUpHistory } from '../../../components/billing/follow-up/FollowUpHistory'
import { collapseFees } from '../../../components/billing/generate-invoice/catalog'
import { useCanMoney } from '../../../lib/money/useCanMoney'
import { carryName, useCarriedName } from '@edforge/config/carried-name'
import { AccountRepeats } from '../../../components/billing/student-account/AccountRepeats'
import { PreviousDuesDialog } from '../../../components/billing/student-account/PreviousDuesDialog'
import { accountFigures } from '../../../components/billing/student-account/account-model'
import { PhoneAccount } from '../../../components/billing/student-account/PhoneAccount'
import { ReadFailed, readFailed } from '../../../components/shared/ReadFailed'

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
  const navigate = useNavigate()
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
  const structuresRead = useFeeStructures(schoolId)
  const structures = structuresRead.data
  const studentFamilyRead = useStudentFamily(schoolId, studentId)
  const familyRead = useFamilySummary(schoolId, studentFamilyRead.data?.family?.id)
  const family = familyRead.data ?? null
  const [settingDues, setSettingDues] = useState(false)
  const can = useCanMoney(schoolId)
  const approver = useIsConcessionApprover(schoolId)

  const accounts = useStudentAccounts(schoolId, { studentId })
  const history = useStudentInvoiceHistory(schoolId, studentId)
  const hasAccount = !!accounts.data?.some((a) => a.studentId === studentId)
  const student = useStudent(schoolId, studentId, { enabled: !accounts.isLoading && !accounts.error && !hasAccount })
  const yearRead = useCurrentAcademicYear(schoolId)
  const academicYear = yearRead.data
  const { label: yearLabel } = useYearLabel()

  const today = useSchoolToday()
  const periods = statementPeriods({ today, calendarSystem: settings.calendarSystem, academicYear })
  // The ledger opens on this year; a month alone often reads empty.
  const [picked, setPeriodKey] = useState<PeriodKey | null>(null)
  const periodKey: PeriodKey = picked ?? (periods.some((p) => p.key === 'academicYear') ? 'academicYear' : 'thisMonth')
  // Set from the shown period when the cashier switches to a custom one.
  const [custom, setCustom] = useState({ from: '', to: '' })
  const preset = periods.find((p) => p.key === periodKey) ?? periods[0]
  const activeKey: PeriodKey = periodKey === 'custom' ? 'custom' : preset.key
  const period = periodKey === 'custom' ? custom : { from: preset.from, to: preset.to }

  const tab: AccountTab = search.tab === 'invoices' ? 'invoices' : 'ledger'
  const setTab = (next: string) =>
    void navigate({
      to: '/accounts/$studentId',
      params: { studentId },
      search: { ...search, tab: next === 'invoices' ? 'invoices' : undefined },
      replace: true,
    })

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

  const account = accounts.data?.find((a) => a.studentId === studentId) ?? null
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
              {can('bill-students') && (
                <Link to="/invoices/generate" search={{ studentId }} state={carryName(name)} className={buttonVariants({ variant: 'secondary', size: 'md' })}>
                  <Receipt className="h-4 w-4" aria-hidden="true" />
                  {t('accountPage.bill')}
                </Link>
              )}
              {approver && (
                <Link to="/credit-notes/new" search={{ studentId }} state={carryName(name)} className={buttonVariants({ variant: 'secondary', size: 'md' })}>
                  {t('accountPage.creditNote')}
                </Link>
              )}
              <StatementDownload schoolId={schoolId} accountId={account.id} studentName={name} initial={{ key: activeKey, from: period.from, to: period.to }} />
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
            <Tabs
              tabs={[
                { id: 'ledger', label: t('studentAccount.ledger.tab') },
                {
                  id: 'invoices',
                  label: t('studentAccount.ledger.invoicesTab'),
                  count: history.isSuccess ? invoices.length : undefined,
                },
              ]}
              value={tab}
              onChange={setTab}
              aria-label={t('studentAccount.page.history')}
              className="border-b border-[rgb(var(--border-primary))] px-4"
            />
            {tab === 'ledger' ? (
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
                format={format}
              />
            ) : (
              invoicesTab
            )}
          </section>
          {followUpOn && (
            <FollowUpHistory schoolId={schoolId} studentId={studentId} dayLabel={(iso) => dayLabel(iso, calendarKind(settings.calendarSystem), lang)} money={money} canEdit />
          )}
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
          <AccountAside schoolId={schoolId} account={account} previous={previous} name={name} settings={settings} format={money} family={family} />
          <ReadFailed reads={[studentFamilyRead, familyRead]} title={t('loadFailed.family')} />
          <ReadFailed reads={[yearRead]} title={t('loadFailed.year')} />
          {figures && !readFailed(yearRead) && (
            <section aria-labelledby="account-year" className="rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-4 py-3">
              <h2 id="account-year" className="text-sm font-semibold text-[rgb(var(--text-primary))]">{academicYear ? t('accountPage.band.year', { year: yearLabel(academicYear) }) : t('accountPage.band.yearNone')}</h2>
              <dl className="mt-2 grid grid-cols-3 gap-2 text-sm text-[rgb(var(--text-secondary))]">
                {([['billed', figures.year.billed], ['paid', figures.year.paid], ['owes', Math.max(0, account.balance)]] as const).map(([key, value]) => (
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
