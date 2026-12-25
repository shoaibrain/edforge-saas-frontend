/**
 * The family and the statement on a phone (finance-accounts-statement): each
 * brother or sister with what they owe, then this year's lines newest first
 * with the balance after each.
 */
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { GroupedList, ListRow } from '@edforge/ui'
import { useAccountStatement, useCurrentAcademicYear, useFamilySummary, useStudentFamily } from '@edforge/finance-services'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { formatDateMedium } from '../../../utils/format-date'
import { AccountFamily } from './AccountFamily'
import { ledgerRows } from './ledger-rows'
import { statementPeriods } from './statement-periods'

const FIRST = 10

export function PhoneStatement({ schoolId, studentId, accountId, settings, money }: { schoolId: string; studentId: string; accountId: string; settings: ResolvedSettings; money: (n: number) => string }) {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  const family = useFamilySummary(schoolId, useStudentFamily(schoolId, studentId).data?.family?.id).data ?? null
  const today = useSchoolToday()
  const { data: academicYear } = useCurrentAcademicYear(schoolId)
  const periods = statementPeriods({ today, calendarSystem: settings.calendarSystem, academicYear })
  const period = periods.find((p) => p.key === 'academicYear') ?? periods[0]
  const statement = useAccountStatement(schoolId, accountId, { from: period.from, to: period.to })
  const rows = statement.data?.lines ? ledgerRows(statement.data.lines).slice(0, FIRST) : []

  return (
    <>
      {family && <AccountFamily summary={family} studentId={studentId} money={money} />}
      {rows.length > 0 && (
        <GroupedList header={t('studentAccount.ledger.tab')}>
          {rows.map((row) => {
            const open = row.link
              ? () =>
                  void (row.link!.to === 'invoice'
                    ? navigate({ to: '/invoices/$invoiceId', params: { invoiceId: row.link!.id } })
                    : navigate({ to: '/payments/$paymentId/receipt', params: { paymentId: row.link!.id } }))
              : undefined
            return (
              <ListRow
                key={row.key}
                title={t(`studentAccount.ledger.kinds.${row.kind}`)}
                subtitle={formatDateMedium(row.date, settings).primary}
                value={
                  <span data-clarity-mask="true" className="flex flex-col items-end tabular-nums">
                    <span className={row.amount < 0 ? 'text-[rgb(var(--state-success-fg))]' : 'text-[rgb(var(--text-primary))]'}>{`${row.amount < 0 ? '−' : '+'}${money(Math.abs(row.amount))}`}</span>
                    <span className="text-xs">{t('studentAccount.ledger.balanceAfter', { amount: money(row.balance) })}</span>
                  </span>
                }
                onPress={open}
              />
            )
          })}
        </GroupedList>
      )}
    </>
  )
}
