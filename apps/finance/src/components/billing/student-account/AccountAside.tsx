/**
 * The account page's side column: the family (when there is one), the
 * previous balance (when one was set), the agreements that apply to the
 * student and, for people who manage billing, every agreement that ever named
 * them; the student's credit notes, the student, and the account record.
 */

import type { ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { Avatar, cn } from '@edforge/ui'
import { UuidBadge } from '@edforge/archetype'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import type { StudentAccount } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { appLinkClick } from '@edforge/config/school-context-channel'
import { formatSchoolDate } from '@edforge/date-utils'
import { personPicture } from '@edforge/ui/avatar'
import { formatDateMedium, schoolDateOptions } from '../../../utils/format-date'
import type { PreviousBalance } from './account-figures'
import { AccountAgreementCard } from './AccountAgreementCard'
import { AccountAgreementHistory } from './AccountAgreementHistory'
import { AccountCreditNotes } from './AccountCreditNotes'
import { AccountFamily } from './AccountFamily'
import { AccountOptionalFees } from './AccountOptionalFees'
import type { FamilySummaryResponse } from '@edforge/types'

function Card({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
      <div className="flex items-center gap-2 border-b border-[rgb(var(--border-primary))] px-4 py-3">
        <h2 className="flex-1 text-sm font-semibold text-[rgb(var(--text-primary))]">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

function Kv({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-sm first:border-t-0">
      <dt className="text-[rgb(var(--text-tertiary))]">{label}</dt>
      <dd className="min-w-0 text-right font-medium text-[rgb(var(--text-primary))]">{children}</dd>
    </div>
  )
}

export function AccountAside({
  schoolId,
  account,
  previous,
  name,
  settings,
  format,
  family,
}: {
  schoolId: string
  account: StudentAccount
  previous: PreviousBalance | null
  name: string
  settings: ResolvedSettings
  format: (amount: number) => string
  family?: FamilySummaryResponse | null
}) {
  const { t, i18n } = useTranslation('payments')
  const managesBilling = usePermission('manage', 'billing', schoolId)
  const settled = previous ? Math.max(0, previous.amount - previous.remaining) : 0
  const settledPct = previous && previous.amount > 0 ? Math.min(100, (settled / previous.amount) * 100) : 0

  return (
    <div className="flex flex-col gap-4">
      {family && <AccountFamily summary={family} studentId={account.studentId} money={format} />}
      {previous && (
        <Card
          title={t('studentAccount.aside.previousBalance')}
          aside={
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-xs font-medium',
                previous.remaining > 0
                  ? 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]'
                  : 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]',
              )}
            >
              {previous.remaining > 0 ? t('studentAccount.aside.unpaid') : t('studentAccount.aside.paid')}
            </span>
          }
        >
          <div className="px-4 pb-2 pt-3.5">
            <p className="text-xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{format(previous.remaining)}</p>
            <p className="mt-0.5 text-sm text-[rgb(var(--text-tertiary))]">
              {t('studentAccount.aside.leftOf', { amount: format(previous.amount) })}
            </p>
            <div
              role="img"
              aria-label={t('studentAccount.aside.paidShare', { amount: format(settled) })}
              className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]"
            >
              <span
                className="block h-full rounded-full bg-[rgb(var(--state-success-fg))]"
                // allow-presentation-style: the share of the previous balance paid so far
                style={{ width: `${settledPct}%` }}
              />
            </div>
          </div>
          <dl className="mt-1.5">
            {previous.asOf && <Kv label={t('studentAccount.aside.asOf')}>{formatDateMedium(previous.asOf, settings).primary}</Kv>}
            {previous.note && <Kv label={t('studentAccount.aside.note')}>{previous.note}</Kv>}
            {account.openingBalanceLastSetAt && (
              <Kv label={t('studentAccount.aside.lastChanged')}>
                {formatDateMedium(account.openingBalanceLastSetAt, settings).primary}
              </Kv>
            )}
          </dl>
        </Card>
      )}

      <AccountAgreementCard schoolId={schoolId} studentId={account.studentId} settings={settings} format={format} />

      <AccountOptionalFees schoolId={schoolId} studentId={account.studentId} settings={settings} format={format} />

      {managesBilling && <AccountAgreementHistory schoolId={schoolId} studentId={account.studentId} settings={settings} />}

      <AccountCreditNotes schoolId={schoolId} studentId={account.studentId} name={name} settings={settings} format={format} />

      <Card title={t('studentAccount.aside.student')}>
        <div className="flex items-center gap-3 px-4 py-3.5">
          <Avatar decorative name={name} size="sm" src={personPicture('student', account.studentId)} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[rgb(var(--text-primary))]">{name}</p>
            {account.gradeLevel && (
              <p className="text-sm text-[rgb(var(--text-tertiary))]">
                {t('studentAccount.page.grade', { grade: account.gradeLevel })}
              </p>
            )}
          </div>
        </div>
        <a
          href={`/academics/students/${account.studentId}`}
          onClick={appLinkClick(`/academics/students/${account.studentId}`)}
          className="flex items-center gap-2 border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-sm font-semibold text-[rgb(var(--state-success-fg))] hover:bg-[rgb(var(--background-tertiary))]"
        >
          {t('studentAccount.page.studentProfile')}
          <ArrowUpRight className="ml-auto h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </Card>

      <Card title={t('studentAccount.aside.account')}>
        <dl>
          <Kv label={t('studentAccount.aside.opened')}>{formatSchoolDate(account.createdAt, 'medium', schoolDateOptions(settings, i18n.language))}</Kv>
          <Kv label={t('studentAccount.aside.updated')}>{formatSchoolDate(account.updatedAt, 'medium', schoolDateOptions(settings, i18n.language))}</Kv>
          <Kv label={t('studentAccount.aside.accountId')}>
            <UuidBadge value={account.id} />
          </Kv>
        </dl>
      </Card>
    </div>
  )
}
