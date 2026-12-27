/**
 * The family and the statement on a phone (finance-accounts-statement): each
 * brother or sister with what they owe, then the period's lines under what was
 * brought forward, newest first with the balance after each. A statement cut
 * short says so and shows no balances, since they would be partial.
 */
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Button, GroupedList, MobileCardRow, NativeSelect, PdfAction } from '@edforge/ui'
import { STATEMENT_PDF_MAX_LINES, useAccountStatement, useCurrentAcademicYear, useDownloadStatementPdf, useFamilySummary, useStudentFamily } from '@edforge/finance-services'
import { StatementTooLong, statementTooLong } from './StatementTooLong'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { formatDateMedium } from '../../../utils/format-date'
import { AccountFamily } from './AccountFamily'
import { ledgerRows } from './ledger-rows'
import { ledgerWords } from './ledger-words'
import { statementPeriods, type PeriodKey } from './statement-periods'
import { ReadFailed } from '../../shared/ReadFailed'

const STEP = 10

export function PhoneStatement({ schoolId, studentId, accountId, studentName, settings, money, figure, titles }: { schoolId: string; studentId: string; accountId: string; studentName: string; settings: ResolvedSettings; money: (n: number) => string; figure: (n: number) => string; titles: ReadonlyMap<string, string> }) {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  const studentFamilyRead = useStudentFamily(schoolId, studentId)
  const familyRead = useFamilySummary(schoolId, studentFamilyRead.data?.family?.id)
  const family = familyRead.data ?? null
  const today = useSchoolToday()
  const yearRead = useCurrentAcademicYear(schoolId)
  const academicYear = yearRead.data
  const periods = statementPeriods({ today, calendarSystem: settings.calendarSystem, academicYear })
  const [periodKey, setPeriodKey] = useState<PeriodKey>('last3Months')
  const [shown, setShown] = useState(STEP)
  const period = periods.find((p) => p.key === periodKey) ?? periods[0]
  const statement = useAccountStatement(schoolId, accountId, { from: period.from, to: period.to })
  const all = statement.data?.lines ? ledgerRows(statement.data.lines) : []
  const rows = all.slice(0, shown)
  const download = useDownloadStatementPdf()
  const tooLong = statementTooLong(period, download, statement.data?.lines?.length, STATEMENT_PDF_MAX_LINES)
  const truncated = !!statement.data?.truncated
  // What the period opened on; not said over a list that stops short of it.
  const forward = statement.data && !truncated && period.key !== 'all' && rows.length === all.length ? statement.data.previousBalance : null
  const dayOf = (iso: string) => formatDateMedium(iso, settings).primary

  return (
    <>
      {family && <AccountFamily summary={family} studentId={studentId} money={money} />}
      <ReadFailed reads={[studentFamilyRead, familyRead]} title={t('loadFailed.family')} />
      <ReadFailed reads={[yearRead]} title={t('loadFailed.year')} />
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
      {!statement.isError && statement.data && (
        <section aria-labelledby="phone-statement" className="flex flex-col">
          <div className="flex flex-wrap items-center gap-2 px-4 pb-1.5">
            <h2 id="phone-statement" className="ef-hig-section-header m-0 flex-1 font-semibold">{t('studentAccount.ledger.title')}</h2>
            <NativeSelect
              size="sm"
              value={period.key}
              onChange={(key) => {
                setShown(STEP)
                setPeriodKey((key as PeriodKey | null) ?? 'last3Months')
              }}
              options={periods.map((p) => ({ value: p.key, label: t(`studentAccount.ledger.periods.${p.key}`) }))}
              aria-label={t('studentAccount.ledger.period')}
            />
          </div>
          <GroupedList>
            {forward !== null && (
              <MobileCardRow
                title={t('studentAccount.ledger.broughtForward')}
                meta={dayOf(statement.data.periodFrom)}
                trailing={<span data-clarity-mask="true" className="text-sm font-normal tabular-nums">{figure(forward)}</span>}
              />
            )}
            {rows.map((row) => {
              const open = row.link
                ? () =>
                    void (row.link!.to === 'invoice'
                      ? navigate({ to: '/invoices/$invoiceId', params: { invoiceId: row.link!.id } })
                      : navigate({ to: '/payments/$paymentId/receipt', params: { paymentId: row.link!.id } }))
                : undefined
              const { title, number } = ledgerWords(row, titles, t)
              return (
                // Not ListRow: at large text this row drops the amounts under the name.
                <MobileCardRow
                  key={row.key}
                  title={title}
                  meta={[dayOf(row.date), number].filter(Boolean).join(' · ')}
                  trailing={
                    <span data-clarity-mask="true" className="flex flex-col items-end text-sm font-normal tabular-nums">
                      <span className={row.amount < 0 ? 'text-[rgb(var(--state-success-fg))]' : 'text-[rgb(var(--text-primary))]'}>{`${row.amount < 0 ? '−' : '+'}${figure(Math.abs(row.amount))}`}</span>
                      {!truncated && <span className="text-xs text-[rgb(var(--text-secondary))]">{t('studentAccount.ledger.balanceAfter', { amount: figure(row.balance) })}</span>}
                    </span>
                  }
                  onPress={open}
                />
              )
            })}
          </GroupedList>
          {all.length > rows.length && (
            <Button type="button" variant="outline" size="sm" className="mx-4 mt-2 self-start" onClick={() => setShown(shown + STEP)}>
              {t('studentAccount.ledger.showMore', { count: Math.min(STEP, all.length - rows.length) })}
            </Button>
          )}
          {tooLong && (
            <StatementTooLong
              {...tooLong}
              presets={periods.map((p) => p.key).filter((key) => key !== period.key && key !== 'all')}
              onChoose={(key) => {
                setShown(STEP)
                setPeriodKey(key)
              }}
              className="mx-4 mt-2"
            />
          )}
          <PdfAction
            label={t('studentAccount.statementPicker.short')}
            pending={download.isPending}
            pendingLabel={t('studentAccount.statementPicker.preparing')}
            failed={download.isError}
            disabled={!!tooLong}
            onClick={() => download.mutate({ schoolId, accountId, from: period.from, to: period.to, studentName })}
            className="mx-4 mt-2 self-start"
          />
          {forward !== null && rows.length === 0 && <p className="mx-4 mt-2 text-sm text-[rgb(var(--text-secondary))]">{t('studentAccount.ledger.empty')}</p>}
        </section>
      )}
    </>
  )
}
