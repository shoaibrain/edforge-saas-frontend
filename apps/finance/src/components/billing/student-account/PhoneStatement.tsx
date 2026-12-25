/**
 * The family and the statement on a phone (finance-accounts-statement): each
 * brother or sister with what they owe, then this year's lines newest first
 * with the balance after each. A statement cut short says so and shows no
 * balances, since they would be partial.
 */
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Button, GroupedList, MobileCardRow } from '@edforge/ui'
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
      {statement.isError && (
        <div role="alert" className="flex items-center gap-3 px-4 py-3 text-sm text-[rgb(var(--state-danger-fg))]">
          <span className="flex-1">{t('studentAccount.ledger.loadFailed')}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void statement.refetch()}>
            {t('actions.retry')}
          </Button>
        </div>
      )}
      {!statement.isError && statement.data?.truncated && (
        <p role="status" className="mx-4 mb-2 rounded-lg bg-[rgb(var(--state-warning-bg))] px-3 py-2 text-sm text-[rgb(var(--state-warning-fg))]">
          {t('studentAccount.ledger.truncated')}
        </p>
      )}
      {!statement.isError && rows.length > 0 && (
        <GroupedList header={t('studentAccount.ledger.tab')}>
          {rows.map((row) => {
            const open = row.link
              ? () =>
                  void (row.link!.to === 'invoice'
                    ? navigate({ to: '/invoices/$invoiceId', params: { invoiceId: row.link!.id } })
                    : navigate({ to: '/payments/$paymentId/receipt', params: { paymentId: row.link!.id } }))
              : undefined
            return (
              // Not ListRow: at large text this row drops the amounts under the name.
              <MobileCardRow
                key={row.key}
                title={t(`studentAccount.ledger.kinds.${row.kind}`)}
                meta={
                  row.receivedDate ? (
                    <span className="block whitespace-normal">
                      <span className="block">{formatDateMedium(row.date, settings).primary}</span>
                      {t('studentAccount.ledger.receivedRecorded', { received: formatDateMedium(row.receivedDate, settings).primary, recorded: formatDateMedium(row.date, settings).primary })}
                    </span>
                  ) : (
                    formatDateMedium(row.date, settings).primary
                  )
                }
                trailing={
                  <span data-clarity-mask="true" className="flex flex-col items-end text-sm font-normal tabular-nums">
                    <span className={row.amount < 0 ? 'text-[rgb(var(--state-success-fg))]' : 'text-[rgb(var(--text-primary))]'}>{`${row.amount < 0 ? '−' : '+'}${money(Math.abs(row.amount))}`}</span>
                    {!statement.data?.truncated && <span className="text-xs text-[rgb(var(--text-secondary))]">{t('studentAccount.ledger.balanceAfter', { amount: money(row.balance) })}</span>}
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
