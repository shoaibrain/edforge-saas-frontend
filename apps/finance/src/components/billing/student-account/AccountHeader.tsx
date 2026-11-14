/**
 * Account page header: who, which grade, since when, a link to the student's
 * profile, and the actions — Download statement, Record payment, and a menu
 * with Copy link.
 */

import { Link } from '@tanstack/react-router'
import { ArrowUpRight, Link2, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, buttonVariants, cn } from '@edforge/ui'
import { getStudentAvatar } from '@edforge/ui/avatar'
import { useTranslation } from '@edforge/i18n'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { formatDate } from '../../../utils/format-date'
import { ActionsMenu, type ActionsMenuItem } from '../../shared'
import { StatementDownload } from './StatementDownload'
import type { PeriodKey } from './statement-periods'

function Dot() {
  return <span className="h-0.5 w-0.5 rounded-full bg-[rgb(var(--text-disabled))]" aria-hidden="true" />
}

export interface AccountHeaderProps {
  studentId: string
  name: string
  gradeLevel?: string
  openedAt?: string
  schoolId: string
  /** Absent when the student has no account at this school yet. */
  accountId?: string
  /** Show Record payment: there is something to collect. */
  canCollect: boolean
  statementPeriod?: { key: PeriodKey; from: string; to: string }
  settings: ResolvedSettings
}

export function AccountHeader({
  studentId,
  name,
  gradeLevel,
  openedAt,
  schoolId,
  accountId,
  canCollect,
  statementPeriod,
  settings,
}: AccountHeaderProps) {
  const { t } = useTranslation('payments')

  const copyLink = () => {
    const copied = navigator.clipboard?.writeText(window.location.href)
    if (!copied) {
      toast.error(t('studentAccount.page.copyFailed'))
      return
    }
    copied.then(
      () => toast.success(t('studentAccount.page.linkCopied')),
      () => toast.error(t('studentAccount.page.copyFailed')),
    )
  }
  const menu: ActionsMenuItem[] = [
    { label: t('studentAccount.page.copyLink'), icon: <Link2 className="h-4 w-4" />, onClick: copyLink },
  ]

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar name={name} src={getStudentAvatar(studentId)} size="lg" />
      <div className="min-w-64 flex-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-tight text-[rgb(var(--text-primary))]">{name}</h1>
          {gradeLevel && (
            <span className="inline-grid h-6 min-w-8 place-items-center rounded-lg bg-[rgb(var(--accent-academics)/0.12)] px-2 text-xs font-semibold tabular-nums text-[rgb(var(--accent-academics-text))]">
              {t('studentAccount.page.grade', { grade: gradeLevel })}
            </span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
          <span>{t('studentAccount.page.kind')}</span>
          {openedAt && (
            <>
              <Dot />
              <span>{t('studentAccount.page.opened', { date: formatDate(openedAt, settings) })}</span>
            </>
          )}
          <Dot />
          <a
            href={`/academics/students/${studentId}`}
            className="inline-flex items-center gap-0.5 font-semibold text-[rgb(var(--state-success-fg))] hover:underline"
          >
            {t('studentAccount.page.studentProfile')}
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {accountId && (
          <StatementDownload
            schoolId={schoolId}
            accountId={accountId}
            studentName={name}
            initial={statementPeriod}
          />
        )}
        {canCollect && (
          <Link
            to="/payments/record"
            search={{ studentId, studentName: name }}
            className={cn(buttonVariants({ size: 'md' }))}
          >
            <Wallet className="h-4 w-4" aria-hidden="true" />
            {t('studentAccount.page.recordPayment')}
          </Link>
        )}
        <ActionsMenu items={menu} label={t('studentAccount.page.moreActions')} />
      </div>
    </div>
  )
}
