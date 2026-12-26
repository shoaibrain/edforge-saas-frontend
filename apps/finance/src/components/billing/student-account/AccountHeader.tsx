/**
 * Account page header: who, which grade, since when, a link to the student's
 * profile, the one filled action (take what is owed) and a menu. The other
 * jobs sit under the balance.
 */

import { carryName } from '@edforge/config/carried-name'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowUpRight, Link2, Pencil, Receipt, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, buttonVariants, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { appLinkClick } from '@edforge/config/school-context-channel'
import { formatSchoolDate } from '@edforge/date-utils'
import { schoolDateOptions } from '../../../utils/format-date'
import { ActionsMenu, type ActionsMenuItem } from '../../shared'
import { personPicture } from '@edforge/ui/avatar'

function Dot() {
  return <span className="h-0.5 w-0.5 rounded-full bg-[rgb(var(--text-disabled))]" aria-hidden="true" />
}

export interface AccountHeaderProps {
  studentId: string
  name: string
  gradeLevel?: string
  openedAt?: string
  /** Show Take as the filled action: there is something to collect and the viewer takes it here. */
  canCollect: boolean
  /** What Take says it takes. */
  amount: string
  /** The viewer takes payments at the counter, not from the record: Take is in the menu. */
  payInMenu?: boolean
  settings: ResolvedSettings
  onSetDues?: () => void
  /** The viewer bills students: billing this one is in the menu. */
  canBill?: boolean
}

export function AccountHeader({
  studentId,
  name,
  gradeLevel,
  openedAt,
  canCollect,
  amount,
  payInMenu,
  settings,
  onSetDues,
  canBill,
}: AccountHeaderProps) {
  const { t, i18n } = useTranslation('payments')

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
  const navigate = useNavigate()
  const menu: ActionsMenuItem[] = [
    ...(canBill ? [{ label: t('accountPage.bill'), icon: <Receipt className="h-4 w-4" />, onClick: () => void navigate({ to: '/invoices/generate', search: { studentId }, state: carryName(name) }) }] : []),
    ...(payInMenu ? [{ label: t('accountPage.pay'), icon: <Wallet className="h-4 w-4" />, onClick: () => void navigate({ to: '/payments/record', search: { studentId }, state: carryName(name) }) }] : []),
    ...(onSetDues ? [{ label: t('accountPage.dues.menu'), icon: <Pencil className="h-4 w-4" />, onClick: onSetDues }] : []),
    { label: t('studentAccount.page.copyLink'), icon: <Link2 className="h-4 w-4" />, onClick: copyLink },
  ]

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar decorative name={name} size="lg" src={personPicture('student', studentId)} />
      <div className="min-w-64 flex-1">
        <h1 className="text-2xl font-semibold tracking-tight text-[rgb(var(--text-primary))]">{name}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
          {gradeLevel && (
            <>
              <span>{t('studentAccount.page.grade', { grade: gradeLevel })}</span>
              <Dot />
            </>
          )}
          {openedAt && (
            <>
              <span>{t('studentAccount.page.opened', { date: formatSchoolDate(openedAt, 'medium', schoolDateOptions(settings, i18n.language)) })}</span>
              <Dot />
            </>
          )}
          <a
            href={`/academics/students/${studentId}`}
            onClick={appLinkClick(`/academics/students/${studentId}`)}
            className="inline-flex items-center gap-0.5 font-semibold text-[rgb(var(--state-success-fg))] hover:underline"
          >
            {t('studentAccount.page.studentProfile')}
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {canCollect && (
          <Link to="/payments/record" search={{ studentId }} state={carryName(name)} className={cn(buttonVariants({ size: 'md' }))}>
            <Wallet className="h-4 w-4" aria-hidden="true" />
            {t('accountPage.take', { amount })}
          </Link>
        )}
        <ActionsMenu items={menu} label={t('studentAccount.page.moreActions')} />
      </div>
    </div>
  )
}
