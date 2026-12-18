/**
 * Account page header (review screen "A student's account"): the student's
 * photo, name, grade and since when, the family with what each child owes,
 * and what the account owes at hero size. Bill and Take are the page actions
 * (the bar on a phone or a tablet in the hand, the head on a desktop); the
 * Statement PDF and a menu with Set previous dues and Copy link stay beside.
 */

import { carryName } from '@edforge/config/carried-name'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowUpRight, Link2, Pencil, Receipt, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, buttonVariants, cn, usePageActions } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { appLinkClick } from '@edforge/config/school-context-channel'
import type { FamilySummaryResponse } from '@edforge/types'
import { formatSchoolDate } from '@edforge/date-utils'
import { schoolDateOptions } from '../../../utils/format-date'
import { ActionsMenu, type ActionsMenuItem } from '../../shared'
import { personPicture } from '@edforge/ui/avatar'
import { RecordHero } from '../records'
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
  family?: FamilySummaryResponse | null
  money?: (n: number) => string
  /** What the account owes; below zero it is in credit. */
  balance?: number
  onSetDues?: () => void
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
  family,
  money,
  balance,
  onSetDues,
}: AccountHeaderProps) {
  const { t, i18n } = useTranslation('payments')
  const navigate = useNavigate()
  const take = canCollect && balance !== undefined && balance > 0 && money ? t('accountPage.take', { amount: money(balance) }) : t('accountPage.pay')
  const inBar = usePageActions([
    { label: t('accountPage.bill'), icon: Receipt, onPress: () => void navigate({ to: '/invoices/generate', search: { studentId } as never, state: carryName(name) as never }) },
    ...(canCollect ? [{ label: take, icon: Wallet, kind: 'filled' as const, onPress: () => void navigate({ to: '/payments/record', search: { studentId } as never, state: carryName(name) as never }) }] : []),
  ])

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
    ...(onSetDues ? [{ label: t('accountPage.dues.menu'), icon: <Pencil className="h-4 w-4" />, onClick: onSetDues }] : []),
    { label: t('studentAccount.page.copyLink'), icon: <Link2 className="h-4 w-4" />, onClick: copyLink },
  ]
  const siblings = (family?.members ?? []).filter((m) => m.studentId !== studentId)

  return (
    <div className="flex flex-col gap-4">
    <div className="flex flex-wrap items-center gap-4">
      <Avatar decorative name={name} size="lg" src={personPicture('student', studentId)} />
      <div className="min-w-64 flex-1" data-title>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="m-0 text-2xl font-semibold leading-8 text-[rgb(var(--text-primary))]">{name}</h1>
          {gradeLevel && (
            <span className="inline-grid h-6 min-w-8 place-items-center rounded-lg bg-[rgb(var(--area-academics-mark)/0.12)] px-2 text-xs font-semibold tabular-nums text-[rgb(var(--area-academics-ink))]">
              {t('studentAccount.page.grade', { grade: gradeLevel })}
            </span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
          <span>{t('studentAccount.page.kind')}</span>
          {openedAt && (
            <>
              <Dot />
              <span>{t('studentAccount.page.opened', { date: formatSchoolDate(openedAt, 'medium', schoolDateOptions(settings, i18n.language)) })}</span>
            </>
          )}
          <Dot />
          <a
            href={`/academics/students/${studentId}`}
            onClick={appLinkClick(`/academics/students/${studentId}`)}
            className="inline-flex items-center gap-0.5 font-semibold text-[rgb(var(--state-success-fg))] hover:underline"
          >
            {t('studentAccount.page.studentProfile')}
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
        {family && siblings.length > 0 && (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-[rgb(var(--text-secondary))]">
            <span>{t('accountPage.family.with', { name: family.familyName })}</span>
            {siblings.map((m) => (
              <Link key={m.studentId} to="/accounts/$studentId" params={{ studentId: m.studentId }} className="font-semibold text-[rgb(var(--tint-ink))] hover:underline">
                {m.studentName.split(' ')[0]} {money && m.balance > 0 ? money(m.balance) : ''}
              </Link>
            ))}
          </p>
        )}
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
        {!inBar && (
          <>
            <Link to="/invoices/generate" search={{ studentId }} state={carryName(name)} className={cn(buttonVariants({ variant: 'ghost', size: 'md' }))}>
              <Receipt className="h-4 w-4" aria-hidden="true" />
              {t('accountPage.bill')}
            </Link>
            {canCollect && (
              <Link to="/payments/record" search={{ studentId }} state={carryName(name)} className={cn(buttonVariants({ size: 'md' }))}>
                <Wallet className="h-4 w-4" aria-hidden="true" />
                {take}
              </Link>
            )}
          </>
        )}
        <ActionsMenu items={menu} label={t('studentAccount.page.moreActions')} />
      </div>
    </div>
    {balance !== undefined && money && (
      <section aria-label={t('accountPage.owes')}>
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{balance < 0 ? t('accountPage.inCredit') : t('accountPage.owes')}</p>
        <RecordHero money={money(Math.abs(balance))} />
      </section>
    )}
    </div>
  )
}
