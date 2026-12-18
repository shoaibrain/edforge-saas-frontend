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
 * With an account, every device renders the review screen "A student's
 * account" (AccountStatement): the statement, the open bills and the family;
 * a phone reads the same statement in one column.
 */

import { useCarriedName } from '@edforge/config/carried-name'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { AlertTriangle, ArrowLeft, UserX } from 'lucide-react'
import { Avatar, Button, EmptyState, GroupedList, ListRow, MobilePageFrame, Skeleton, buttonVariants, useIsPhone } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { readApiError } from '@edforge/api-client/errors'
import { useTranslation } from '@edforge/i18n'
import { appLinkClick } from '@edforge/config/school-context-channel'
import { useStudent, useStudentAccounts, useStudentInvoiceHistory } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { AccountInvoices } from '../../../components/billing/student-account'
import { AccountStatement } from '../../../components/billing/student-account/statement/AccountStatement'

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
  return <StudentAccount key={`${schoolId}:${studentId}`} phone={isPhone} schoolId={schoolId} studentId={studentId} carried={carried} />
}

function PhoneNoAccount({ name, state, onRetry }: { name: string; state: 'loading' | 'error' | 'ready'; onRetry: () => void }) {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  return (
    <MobilePageFrame
      title={name}
      back={{ label: t('accountStatement.back'), onPress: () => void navigate({ to: '/accounts' }) }}
      state={state}
      errorTitle={t('studentAccount.page.loadFailed')}
      onRetry={onRetry}
    >
      <GroupedList footer={t('studentAccount.page.noAccountBody')}>
        <ListRow title={t('studentAccount.page.noAccount')} />
      </GroupedList>
    </MobilePageFrame>
  )
}

function StudentAccount({ phone, schoolId, studentId, carried }: { phone: boolean; schoolId: string; studentId: string; carried?: string }) {
  const { t, i18n } = useTranslation('payments')
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings, { platformLanguage: i18n.language })
  const accounts = useStudentAccounts(schoolId, { studentId })
  const history = useStudentInvoiceHistory(schoolId, studentId)
  const hasAccount = !!accounts.data?.some((a) => a.studentId === studentId)
  const student = useStudent(schoolId, studentId, { enabled: !accounts.isLoading && !accounts.error && !hasAccount })

  if (!schoolId) {
    return (
      <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('studentAccount.selectSchool')}</div>
    )
  }

  const account = accounts.data?.find((a) => a.studentId === studentId) ?? null
  if (phone && !account) {
    return (
      <PhoneNoAccount
        name={accounts.isLoading ? t('studentAccount.phone.loading') : (carried ?? t('studentAccount.page.unknownStudent'))}
        state={accounts.isLoading ? 'loading' : accounts.error ? 'error' : 'ready'}
        onRetry={() => void accounts.refetch()}
      />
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

  if (account) return <AccountStatement schoolId={schoolId} studentId={studentId} account={account} phone={phone} />

  const invoices = history.data ?? []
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
      {invoices.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
          <h2 className="border-b border-[rgb(var(--border-primary))] px-4 py-3 text-sm font-semibold text-[rgb(var(--text-primary))]">
            {t('studentAccount.ledger.invoicesTab')}
          </h2>
          <AccountInvoices
            invoices={invoices}
            loading={history.isLoading}
            failed={history.isError}
            onRetry={() => void history.refetch()}
            settings={settings}
            format={format}
          />
        </section>
      )}
    </div>
  )
}
